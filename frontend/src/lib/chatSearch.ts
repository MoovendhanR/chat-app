import type { ClientMessage } from '@/types';

export function normalizeSearchQuery(searchQuery: string): string {
  return searchQuery.trim().toLocaleLowerCase();
}

export function filterMessagesForSearch(messages: ClientMessage[], searchQuery: string): ClientMessage[] {
  const query = searchQuery.trim().toLocaleLowerCase();
  if (!query) return messages;
  return messages.filter(
    (message) =>
      message.text.toLocaleLowerCase().includes(query) ||
      message.attachments.some((attachment) => attachment.name.toLocaleLowerCase().includes(query)),
  );
}

export function getSearchMatchCount(messages: ClientMessage[], searchQuery: string): number {
  return searchQuery.trim() ? filterMessagesForSearch(messages, searchQuery).length : 0;
}
