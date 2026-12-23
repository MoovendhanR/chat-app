import type { ClientMessage } from '@/types';

export function normalizeSearchQuery(searchQuery: string): string {
  return searchQuery.trim().toLocaleLowerCase();
}

export function filterMessagesForSearch(messages: ClientMessage[], searchQuery: string): ClientMessage[] {
  const query = normalizeSearchQuery(searchQuery);
  if (!query) return messages;
  return messages.filter(
    (message) =>
      message.text.toLocaleLowerCase().includes(query) ||
      message.attachments.some((attachment) => attachment.name.toLocaleLowerCase().includes(query)),
  );
}

export function getSearchMatchCount(messages: ClientMessage[], searchQuery: string): number {
  return normalizeSearchQuery(searchQuery) ? filterMessagesForSearch(messages, searchQuery).length : 0;
}

export function getSearchMatchLabel(matchCount: number): string {
  return `${matchCount} match${matchCount === 1 ? '' : 'es'}`;
}
