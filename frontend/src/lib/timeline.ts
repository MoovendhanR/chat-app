import { differenceInCalendarDays, differenceInMinutes, format, isSameDay, isSameYear } from 'date-fns';
import type { ClientMessage } from '@/types';

/** Consecutive messages from one sender within this window are visually grouped. */
export const GROUP_WINDOW_MINUTES = 5;

export type TimelineItem =
  | { kind: 'day'; key: string; label: string }
  | { kind: 'system'; key: string; message: ClientMessage }
  | {
      kind: 'message';
      key: string;
      message: ClientMessage;
      isOwn: boolean;
      /** First message of a sender group: show name / avatar spacing. */
      isFirstInGroup: boolean;
      /** Last message of a sender group: show avatar and tail. */
      isLastInGroup: boolean;
    };

export function formatDayLabel(date: Date, now: Date = new Date()): string {
  const diffDays = differenceInCalendarDays(now, date);
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays > 1 && diffDays < 7) return format(date, 'EEEE');
  return isSameYear(date, now) ? format(date, 'EEEE, d MMMM') : format(date, 'd MMMM yyyy');
}

function continuesGroup(prev: ClientMessage | undefined, next: ClientMessage): boolean {
  if (!prev || prev.type !== 'text' || next.type !== 'text') return false;
  if (prev.sender._id !== next.sender._id) return false;
  const a = new Date(prev.createdAt);
  const b = new Date(next.createdAt);
  return isSameDay(a, b) && Math.abs(differenceInMinutes(b, a)) < GROUP_WINDOW_MINUTES;
}

/**
 * Turns an oldest→newest message list into render items: day separators,
 * centred system messages and grouped chat bubbles.
 */
export function buildTimeline(messages: ClientMessage[], meId: string, now: Date = new Date()): TimelineItem[] {
  const items: TimelineItem[] = [];
  let lastDay: Date | null = null;

  messages.forEach((message, i) => {
    const date = new Date(message.createdAt);
    if (!lastDay || !isSameDay(lastDay, date)) {
      items.push({ kind: 'day', key: `day-${format(date, 'yyyy-MM-dd')}`, label: formatDayLabel(date, now) });
      lastDay = date;
    }

    if (message.type === 'system') {
      items.push({ kind: 'system', key: message._id, message });
      return;
    }

    const prev = messages[i - 1];
    const next = messages[i + 1];
    items.push({
      kind: 'message',
      key: message._id,
      message,
      isOwn: message.sender._id === meId,
      isFirstInGroup: !continuesGroup(prev, message),
      isLastInGroup: !next || !continuesGroup(message, next),
    });
  });

  return items;
}

/** True when every participant other than the sender has read the message. */
export function isReadByAllOthers(message: ClientMessage, participantIds: string[]): boolean {
  const others = participantIds.filter((id) => id !== message.sender._id);
  if (others.length === 0) return false;
  return others.every((id) => message.readBy.includes(id));
}
