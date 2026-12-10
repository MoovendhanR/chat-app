import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/queryKeys';
import { sortConversations } from '@/lib/format';
import type { ClientMessage, Conversation, Message, MessagesPage } from '@/types';

type MessagesCache = InfiniteData<MessagesPage, string | null>;

// ---------- Conversation list ----------

export function upsertConversation(qc: QueryClient, conversation: Conversation) {
  qc.setQueryData<Conversation[]>(qk.conversations, (list) => {
    if (!list) return list;
    const rest = list.filter((c) => c._id !== conversation._id);
    return sortConversations([conversation, ...rest]);
  });
}

export function removeConversation(qc: QueryClient, conversationId: string) {
  qc.setQueryData<Conversation[]>(qk.conversations, (list) => list?.filter((c) => c._id !== conversationId));
  qc.removeQueries({ queryKey: qk.messages(conversationId) });
}

export function patchConversation(qc: QueryClient, conversationId: string, patch: (c: Conversation) => Conversation) {
  qc.setQueryData<Conversation[]>(qk.conversations, (list) =>
    list?.map((c) => (c._id === conversationId ? patch(c) : c)),
  );
}

/**
 * Updates the list after a new message: preview, ordering and unread count.
 * Returns false when the conversation is not in the cache (caller should refetch).
 */
export function bumpConversation(qc: QueryClient, message: Message, opts: { incrementUnread: boolean }): boolean {
  let found = false;
  qc.setQueryData<Conversation[]>(qk.conversations, (list) => {
    if (!list) return list;
    const next = list.map((c) => {
      if (c._id !== message.conversationId) return c;
      found = true;
      const isNewer = !c.lastMessage || new Date(message.createdAt) >= new Date(c.lastMessage.createdAt);
      return {
        ...c,
        lastMessage: isNewer ? message : c.lastMessage,
        updatedAt: isNewer ? message.createdAt : c.updatedAt,
        unreadCount: opts.incrementUnread ? c.unreadCount + 1 : c.unreadCount,
      };
    });
    return sortConversations(next);
  });
  return found;
}

// ---------- Messages (infinite query; pages[0] is the newest page) ----------

const allMessages = (data: MessagesCache) => data.pages.flatMap((p) => p.messages);

export function hasMessage(qc: QueryClient, conversationId: string, messageId: string): boolean {
  const data = qc.getQueryData<MessagesCache>(qk.messages(conversationId));
  return !!data && allMessages(data).some((m) => m._id === messageId);
}

function sameContent(a: ClientMessage, b: Message) {
  return (
    a.text === b.text &&
    a.attachments.length === b.attachments.length &&
    a.attachments.every((att, i) => att.url === b.attachments[i]?.url)
  );
}

/**
 * Inserts a server message into the newest page. Skips duplicates by id and, for our own
 * messages, replaces a matching optimistic placeholder instead of adding a second copy.
 */
export function appendMessage(qc: QueryClient, message: Message, meId: string) {
  qc.setQueryData<MessagesCache>(qk.messages(message.conversationId), (data) => {
    if (!data || data.pages.length === 0) return data;
    if (allMessages(data).some((m) => m._id === message._id)) return data;

    const [newest, ...older] = data.pages as [MessagesPage, ...MessagesPage[]];
    let messages = newest.messages;
    const placeholderIdx =
      message.sender._id === meId ? messages.findIndex((m) => m.pending && sameContent(m, message)) : -1;

    if (placeholderIdx >= 0) {
      messages = messages.map((m, i) => (i === placeholderIdx ? message : m));
    } else {
      messages = [...messages, message];
    }
    return { ...data, pages: [{ ...newest, messages }, ...older] };
  });
}

export function addOptimisticMessage(qc: QueryClient, message: ClientMessage) {
  qc.setQueryData<MessagesCache>(qk.messages(message.conversationId), (data) => {
    if (!data || data.pages.length === 0) return data;
    const [newest, ...older] = data.pages as [MessagesPage, ...MessagesPage[]];
    return { ...data, pages: [{ ...newest, messages: [...newest.messages, message] }, ...older] };
  });
}

/** Swap the optimistic placeholder for the server copy (or drop it if the socket already added it). */
export function resolveOptimisticMessage(qc: QueryClient, tempId: string, message: Message) {
  qc.setQueryData<MessagesCache>(qk.messages(message.conversationId), (data) => {
    if (!data) return data;
    const exists = allMessages(data).some((m) => m._id === message._id);
    return {
      ...data,
      pages: data.pages.map((p) => ({
        ...p,
        messages: exists
          ? p.messages.filter((m) => m._id !== tempId)
          : p.messages.map((m) => (m._id === tempId ? message : m)),
      })),
    };
  });
}

export function markOptimisticFailed(qc: QueryClient, conversationId: string, tempId: string) {
  qc.setQueryData<MessagesCache>(qk.messages(conversationId), (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((p) => ({
            ...p,
            messages: p.messages.map((m) => (m._id === tempId ? { ...m, pending: false, failed: true } : m)),
          })),
        }
      : data,
  );
}

export function removeMessage(qc: QueryClient, conversationId: string, messageId: string) {
  qc.setQueryData<MessagesCache>(qk.messages(conversationId), (data) =>
    data
      ? { ...data, pages: data.pages.map((p) => ({ ...p, messages: p.messages.filter((m) => m._id !== messageId) })) }
      : data,
  );
}

/** Applies a message:read event: every message up to readAt is now read by userId. */
export function applyReadReceipt(qc: QueryClient, conversationId: string, userId: string, readAt: string) {
  const cutoff = new Date(readAt).getTime();
  qc.setQueryData<MessagesCache>(qk.messages(conversationId), (data) => {
    if (!data) return data;
    let changed = false;
    const pages = data.pages.map((p) => ({
      ...p,
      messages: p.messages.map((m) => {
        if (m.pending || m.readBy.includes(userId) || new Date(m.createdAt).getTime() > cutoff) return m;
        changed = true;
        return { ...m, readBy: [...m.readBy, userId] };
      }),
    }));
    return changed ? { ...data, pages } : data;
  });
}
