import { describe, expect, it } from 'vitest';
import { buildTimeline, formatDayLabel, isReadByAllOthers } from './timeline';
import { msg, user } from '@/test/factories';

const ana = user('ana', 'Ana Silva');
const ravi = user('ravi', 'Ravi Kumar');
const local = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi).toISOString();
const NOW = new Date(2024, 4, 20, 12, 0); // Mon 20 May 2024

describe('buildTimeline', () => {
  it('inserts a day separator before the first message of each day', () => {
    const items = buildTimeline(
      [msg(ana, local(2024, 5, 18, 9, 0)), msg(ana, local(2024, 5, 18, 23, 59)), msg(ravi, local(2024, 5, 20, 8, 0))],
      'ana',
      NOW,
    );
    expect(items.map((i) => i.kind)).toEqual(['day', 'message', 'message', 'day', 'message']);
    expect(items.filter((i) => i.kind === 'day').map((i) => (i.kind === 'day' ? i.label : ''))).toEqual([
      'Saturday',
      'Today',
    ]);
  });

  it('groups consecutive messages from the same sender within 5 minutes', () => {
    const items = buildTimeline(
      [
        msg(ana, local(2024, 5, 20, 10, 0)),
        msg(ana, local(2024, 5, 20, 10, 2)),
        msg(ana, local(2024, 5, 20, 10, 4)),
        msg(ana, local(2024, 5, 20, 10, 30)), // gap > 5 min → new group
        msg(ravi, local(2024, 5, 20, 10, 31)), // different sender → new group
      ],
      'ana',
      NOW,
    ).filter((i) => i.kind === 'message');

    expect(items.map((i) => (i.kind === 'message' ? [i.isFirstInGroup, i.isLastInGroup] : null))).toEqual([
      [true, false],
      [false, false],
      [false, true],
      [true, true],
      [true, true],
    ]);
    expect(items.map((i) => i.kind === 'message' && i.isOwn)).toEqual([true, true, true, true, false]);
  });

  it('renders system messages separately and breaks groups around them', () => {
    const items = buildTimeline(
      [
        msg(ana, local(2024, 5, 20, 10, 0)),
        msg(ana, local(2024, 5, 20, 10, 1), { type: 'system', text: 'Ana added Ravi' }),
        msg(ana, local(2024, 5, 20, 10, 2)),
      ],
      'ravi',
      NOW,
    );
    expect(items.map((i) => i.kind)).toEqual(['day', 'message', 'system', 'message']);
    const last = items[3];
    expect(last?.kind === 'message' && last.isFirstInGroup).toBe(true);
  });

  it('returns nothing for an empty list', () => {
    expect(buildTimeline([], 'ana', NOW)).toEqual([]);
  });
});

describe('formatDayLabel', () => {
  it('uses Yesterday and full dates for older days', () => {
    expect(formatDayLabel(new Date(Date.now() - 86_400_000))).toBe('Yesterday');
    expect(formatDayLabel(new Date(2019, 0, 5), new Date(2024, 0, 1))).toBe('5 January 2019');
  });
});

describe('isReadByAllOthers', () => {
  const m = msg(ana, local(2024, 5, 20, 10, 0));
  it('is false until every other participant has read it', () => {
    expect(isReadByAllOthers({ ...m, readBy: ['ana', 'ravi'] }, ['ana', 'ravi', 'li'])).toBe(false);
    expect(isReadByAllOthers({ ...m, readBy: ['ana', 'ravi', 'li'] }, ['ana', 'ravi', 'li'])).toBe(true);
  });
  it('is false when there is nobody else', () => {
    expect(isReadByAllOthers(m, ['ana'])).toBe(false);
  });
});
