import { describe, expect, it } from 'vitest';
import { QueryClient, type InfiniteData } from '@tanstack/react-query';
import { addOptimisticMessage, appendMessage, applyReadReceipt, bumpConversation, resolveOptimisticMessage } from './cache';
import { qk } from './queryKeys';
import { msg, user } from '@/test/factories';
import type { Conversation, MessagesPage } from '@/types';

const me = user('me', 'Me Myself');
const ana = user('ana', 'Ana Silva');

function setup() {
  const qc = new QueryClient();
  const older = msg(ana, '2024-05-20T09:00:00.000Z');
  qc.setQueryData<InfiniteData<MessagesPage, string | null>>(qk.messages('c1'), {
    pages: [
      { messages: [msg(ana, '2024-05-20T10:00:00.000Z')], nextCursor: '2024-05-20T10:00:00.000Z' },
      { messages: [older], nextCursor: null },
    ],
    pageParams: [null, '2024-05-20T10:00:00.000Z'],
  });
  const ids = () =>
    qc
      .getQueryData<InfiniteData<MessagesPage>>(qk.messages('c1'))!
      .pages.flatMap((p) => p.messages)
      .map((m) => m._id);
  return { qc, ids };
}

describe('message cache', () => {
  it('appends new messages to the newest page and ignores duplicates', () => {
    const { qc, ids } = setup();
    const incoming = msg(ana, '2024-05-20T11:00:00.000Z');
    appendMessage(qc, incoming, me._id);
    appendMessage(qc, incoming, me._id);
    expect(ids().filter((id) => id === incoming._id)).toHaveLength(1);
    expect(ids()[1]).toBe(incoming._id); // end of pages[0]
  });

  it('replaces my optimistic placeholder when the socket echo arrives first', () => {
    const { qc, ids } = setup();
    addOptimisticMessage(qc, { ...msg(me, '2024-05-20T11:00:00.000Z', { text: 'hi!' }), _id: 'temp-1', pending: true });
    const server = msg(me, '2024-05-20T11:00:01.000Z', { text: 'hi!' });

    appendMessage(qc, server, me._id); // socket
    resolveOptimisticMessage(qc, 'temp-1', server); // HTTP response

    expect(ids()).not.toContain('temp-1');
    expect(ids().filter((id) => id === server._id)).toHaveLength(1);
  });

  it('applies read receipts up to readAt only', () => {
    const { qc } = setup();
    applyReadReceipt(qc, 'c1', 'me', '2024-05-20T09:30:00.000Z');
    const all = qc.getQueryData<InfiniteData<MessagesPage>>(qk.messages('c1'))!.pages.flatMap((p) => p.messages);
    const readFlags = all.map((m) => m.readBy.includes('me'));
    expect(readFlags).toEqual([false, true]); // newer page first, older page second
  });
});

describe('bumpConversation', () => {
  it('updates the preview, unread count and moves the conversation to the top', () => {
    const qc = new QueryClient();
    const base = { type: 'direct' as const, participants: [me, ana], admins: [], unreadCount: 0 };
    qc.setQueryData<Conversation[]>(qk.conversations, [
      { ...base, _id: 'c2', updatedAt: '2024-05-20T12:00:00.000Z' },
      { ...base, _id: 'c1', updatedAt: '2024-05-19T12:00:00.000Z' },
    ]);
    const m = msg(ana, '2024-05-20T13:00:00.000Z');
    expect(bumpConversation(qc, m, { incrementUnread: true })).toBe(true);
    const list = qc.getQueryData<Conversation[]>(qk.conversations)!;
    expect(list.map((c) => c._id)).toEqual(['c1', 'c2']);
    expect(list[0]).toMatchObject({ unreadCount: 1, lastMessage: m, updatedAt: m.createdAt });
    expect(bumpConversation(qc, { ...m, conversationId: 'nope' }, { incrementUnread: true })).toBe(false);
  });
});
