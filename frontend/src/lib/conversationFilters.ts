import type { Conversation } from '@/types';

export type ConversationFilter = 'all' | 'unread' | 'favorites' | 'pinned';

export function filterConversations(
  conversations: Conversation[],
  filter: ConversationFilter,
  favoriteIds: ReadonlySet<string>,
  pinnedIds: ReadonlySet<string> = new Set(),
): Conversation[] {
  if (filter === 'unread') return conversations.filter((conversation) => conversation.unreadCount > 0);
  if (filter === 'favorites') return conversations.filter((conversation) => favoriteIds.has(conversation._id));
  if (filter === 'pinned') return conversations.filter((conversation) => pinnedIds.has(conversation._id));
  return conversations;
}

export function readFavoriteIds(storage: Pick<Storage, 'getItem'>, key: string): Set<string> {
  try {
    const value: unknown = JSON.parse(storage.getItem(key) ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch {
    return new Set();
  }

  export function readPinnedIds(storage: Pick<Storage, 'getItem'>, key: string): Set<string> {
    try {
      const value: unknown = JSON.parse(storage.getItem(key) ?? '[]');
      return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
    } catch {
      return new Set();
    }

    export function writePinnedIds(storage: Pick<Storage, 'setItem'>, key: string, ids: ReadonlySet<string>): void {
      storage.setItem(key, JSON.stringify([...ids]));
    }

    export function sortPinnedConversations(
      conversations: Conversation[],
      pinnedIds: ReadonlySet<string>,
    ): Conversation[] {
      return [...conversations].sort((a, b) => {
        const aPinned = pinnedIds.has(a._id);
        const bPinned = pinnedIds.has(b._id);
        if (aPinned !== bPinned) return aPinned ? -1 : 1;
        return 0;
      });
    }
  }
}
