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

export function getNextSearchMatchIndex(currentIndex: number, matchCount: number): number {
  if (matchCount <= 0) return 0;
  return (currentIndex + 1) % matchCount;
}

export function getPreviousSearchMatchIndex(currentIndex: number, matchCount: number): number {
  if (matchCount <= 0) return 0;
  return currentIndex <= 0 ? matchCount - 1 : currentIndex - 1;
}

export function getSearchMatchPosition(currentIndex: number, matchCount: number): string {
  if (matchCount <= 0) return '0/0';
  return `${Math.min(currentIndex, matchCount - 1) + 1}/${matchCount}`;
}
