import { format, formatDistanceToNowStrict, isThisWeek, isThisYear, isToday, isYesterday } from 'date-fns';
import type { Conversation, Message, PublicUser } from '@/types';

/** Up to two initials from a display name ("Ana María López" → "AL"). */
export function getInitials(name: string | undefined | null): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]!;
  if (parts.length === 1) return Array.from(first).slice(0, 2).join('').toUpperCase();
  const last = parts[parts.length - 1]!;
  return (Array.from(first)[0]! + Array.from(last)[0]!).toUpperCase();
}

/** Compact time for the conversation list: 14:05, Yesterday, Mon, 12 Mar, 12/03/24. */
export function formatListTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return 'Yesterday';
  if (isThisWeek(d, { weekStartsOn: 1 })) return format(d, 'EEE');
  if (isThisYear(d)) return format(d, 'd MMM');
  return format(d, 'dd/MM/yy');
}

export const formatMessageTime = (iso: string) => format(new Date(iso), 'HH:mm');

export function formatLastSeen(iso: string | undefined): string {
  if (!iso) return 'Offline';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Offline';
  if (Date.now() - d.getTime() < 60_000) return 'Last seen just now';
  return `Last seen ${formatDistanceToNowStrict(d, { addSuffix: true })}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const isImage = (mimeType: string) => mimeType.startsWith('image/');

/** The other participant of a direct conversation (falls back to the first participant). */
export function getOtherParticipant(conversation: Conversation, meId: string): PublicUser | undefined {
  return conversation.participants.find((p) => p._id !== meId) ?? conversation.participants[0];
}

export function getConversationTitle(conversation: Conversation, meId: string): string {
  if (conversation.type === 'group') return conversation.name?.trim() || 'Untitled group';
  return getOtherParticipant(conversation, meId)?.fullName ?? 'Unknown user';
}

/** One-line preview of a message for the conversation list. */
export function getMessagePreview(message: Message | undefined, meId: string, isGroup: boolean): string {
  if (!message) return 'No messages yet';
  if (message.type === 'system') return message.text;
  const body = message.text.trim() || (message.attachments.length > 0 ? '📎 Attachment' : '');
  if (message.sender._id === meId) return `You: ${body}`;
  if (isGroup) return `${message.sender.fullName.split(' ')[0]}: ${body}`;
  return body;
}

export function sortConversations(list: Conversation[]): Conversation[] {
  return [...list].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

/** "typing…" for direct chats, "Ana is typing…" / "Ana and Ravi are typing…" for groups. */
export function typingLabel(conversation: Conversation, typingIds: string[]): string | null {
  if (typingIds.length === 0) return null;
  if (conversation.type === 'direct') return 'typing…';
  const names = typingIds
    .map((id) => conversation.participants.find((p) => p._id === id)?.fullName.split(' ')[0])
    .filter(Boolean) as string[];
  if (names.length === 0) return 'Someone is typing…';
  if (names.length === 1) return `${names[0]} is typing…`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  return `${names.length} people are typing…`;
}
