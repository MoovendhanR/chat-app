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

export type SearchHighlightSegment = { text: string; matched: boolean };

export function splitSearchHighlight(text: string, searchQuery: string): SearchHighlightSegment[] {
  const query = normalizeSearchQuery(searchQuery);
  if (!query) return [{ text, matched: false }];

  const lowerText = text.toLocaleLowerCase();
  const segments: SearchHighlightSegment[] = [];
  let cursor = 0;
  let matchIndex = lowerText.indexOf(query, cursor);

  while (matchIndex >= 0) {
    if (matchIndex > cursor) segments.push({ text: text.slice(cursor, matchIndex), matched: false });
    segments.push({ text: text.slice(matchIndex, matchIndex + query.length), matched: true });
    cursor = matchIndex + query.length;
    matchIndex = lowerText.indexOf(query, cursor);
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor), matched: false });
  return segments;
}
