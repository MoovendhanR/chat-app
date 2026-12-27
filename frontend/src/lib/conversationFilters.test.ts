import { describe, expect, it } from 'vitest';
import {
  filterConversations,
  readFavoriteIds,
  readPinnedIds,
  sortPinnedConversations,
  writePinnedIds,
} from './conversationFilters';
import type { Conversation } from '@/types';

const conversation = (id: string, unreadCount: number): Conversation => ({
  _id: id,
  type: 'direct',
  participants: [],
  admins: [],
  unreadCount,
  updatedAt: '2024-01-01T00:00:00.000Z',
});

describe('conversation filters', () => {
  const conversations = [conversation('all', 0), conversation('unread', 2), conversation('favorite', 0)];

  it('filters unread conversations', () => {
    expect(filterConversations(conversations, 'unread', new Set()).map((item) => item._id)).toEqual(['unread']);
  });

  it('filters favorite conversations', () => {
    expect(filterConversations(conversations, 'favorites', new Set(['favorite'])).map((item) => item._id)).toEqual([
      'favorite',
    ]);
  });

  it('reads only valid favorite ids from storage', () => {
    const storage = { getItem: () => JSON.stringify(['chat-1', 42, 'chat-2']) };
    expect([...readFavoriteIds(storage, 'favorites')]).toEqual(['chat-1', 'chat-2']);
  });

  it('falls back to an empty set for invalid storage', () => {
    const storage = { getItem: () => '{invalid' };
    expect(readFavoriteIds(storage, 'favorites').size).toBe(0);
  });

  it('filters pinned conversations', () => {
    expect(filterConversations(conversations, 'pinned', new Set(), new Set(['favorite'])).map((item) => item._id)).toEqual([
      'favorite',
    ]);
  });

  it('sorts pinned conversations ahead of other chats', () => {
    expect(sortPinnedConversations(conversations, new Set(['favorite'])).map((item) => item._id)).toEqual([
      'favorite',
      'all',
      'unread',
    ]);
  });

  it('reads and writes pinned ids', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    };
    writePinnedIds(storage, 'pins', new Set(['chat-1', 'chat-2']));
    expect([...readPinnedIds(storage, 'pins')]).toEqual(['chat-1', 'chat-2']);
  });
});
