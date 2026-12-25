import { describe, expect, it } from 'vitest';
import {
  filterMessagesForSearch,
  getNextSearchMatchIndex,
  getPreviousSearchMatchIndex,
  getSearchMatchCount,
  getSearchMatchLabel,
  getSearchMatchPosition,
  normalizeSearchQuery,
} from './chatSearch';
import { msg, user } from '@/test/factories';

describe('filterMessagesForSearch', () => {
  const sender = user('sender');
  const messages = [
    msg(sender, '2024-01-01T00:00:00.000Z', { text: 'Hello team' }),
    msg(sender, '2024-01-01T00:01:00.000Z', {
      text: '',
      attachments: [{ url: '/photo.png', name: 'Vacation Photo.png', mimeType: 'image/png', size: 10 }],
    }),
  ];

  it('matches message text case-insensitively', () => {
    expect(filterMessagesForSearch(messages, 'TEAM')).toEqual([messages[0]]);
  });

  it('matches attachment names', () => {
    expect(filterMessagesForSearch(messages, 'vacation')).toEqual([messages[1]]);
  });

  it('returns the original messages for an empty search', () => {
    expect(filterMessagesForSearch(messages, '   ')).toBe(messages);
  });

  it('returns the number of matching messages', () => {
    expect(getSearchMatchCount(messages, 'team')).toBe(1);
    expect(getSearchMatchCount(messages, '   ')).toBe(0);
  });

  it('normalizes whitespace and casing', () => {
    expect(normalizeSearchQuery('  TEAM  ')).toBe('team');
  });

  it('formats singular and plural match labels', () => {
    expect(getSearchMatchLabel(1)).toBe('1 match');
    expect(getSearchMatchLabel(2)).toBe('2 matches');
  });

  it('wraps next and previous search match indexes', () => {
    expect(getNextSearchMatchIndex(1, 3)).toBe(2);
    expect(getNextSearchMatchIndex(2, 3)).toBe(0);
    expect(getPreviousSearchMatchIndex(0, 3)).toBe(2);
    expect(getPreviousSearchMatchIndex(2, 3)).toBe(1);
  });

  it('handles empty search results and position formatting', () => {
    expect(getNextSearchMatchIndex(0, 0)).toBe(0);
    expect(getPreviousSearchMatchIndex(0, 0)).toBe(0);
    expect(getSearchMatchPosition(0, 0)).toBe('0/0');
    expect(getSearchMatchPosition(1, 3)).toBe('2/3');
  });
});
