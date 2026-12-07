import { describe, expect, it } from 'vitest';
import { formatDay, fromOsmHours, openStatus, parseHours, toOsmHours, type DayHours } from './hours.ts';

const PT = 'America/Los_Angeles';
// 2026-12-02 is a Wednesday. Pacific time is UTC-8 in December.
const at = (isoLocal: string) => new Date(`${isoLocal}-08:00`);

describe('parseHours', () => {
  it('reads day ranges, lists and closed days', () => {
    const w = parseHours('Mo-Fr 09:00-17:30; Sa 10:00-16:00; Su off')!;
    expect(w[0]).toEqual([[540, 1050]]);
    expect(w[4]).toEqual([[540, 1050]]);
    expect(w[5]).toEqual([[600, 960]]);
    expect(w[6]).toEqual([]);
  });
  it('reads split days and day lists', () => {
    const w = parseHours('Mo,We 10:00-14:00,15:00-18:00')!;
    expect(w[0]).toEqual([
      [600, 840],
      [900, 1080],
    ]);
    expect(w[1]).toEqual([]);
    expect(w[2]).toHaveLength(2);
  });
  it('wraps day ranges across the weekend', () => {
    const w = parseHours('Fr-Mo 12:00-18:00')!;
    expect([0, 4, 5, 6].every((d) => w[d]!.length === 1)).toBe(true);
    expect(w[2]).toEqual([]);
  });
  it('handles past-midnight closing and 24:00', () => {
    expect(parseHours('Fr 18:00-02:00')![4]).toEqual([[1080, 1560]]);
    expect(parseHours('Mo 09:00-24:00')![0]).toEqual([[540, 1440]]);
  });
  it('reads 24/7', () => {
    expect(parseHours('24/7')!.every((d) => d[0]![1] === 1440)).toBe(true);
  });
  it('gives null for anything it cannot read', () => {
    expect(parseHours('')).toBeNull();
    expect(parseHours(null)).toBeNull();
    expect(parseHours('By appointment')).toBeNull();
    expect(parseHours('Mo 9am-5pm')).toBeNull();
    expect(parseHours('Mo 09:00-25:00')).toBeNull();
    expect(parseHours('PH off; Mo 09:00-17:00')).toBeNull();
  });
});

describe('formatDay', () => {
  it('formats ranges plainly', () => {
    expect(formatDay([[540, 1050]])).toBe('9am–5:30pm');
    expect(formatDay([[720, 1440]])).toBe('12pm–midnight');
    expect(formatDay([])).toBe('Closed');
  });
});

describe('openStatus', () => {
  const week = parseHours('Mo-Fr 09:00-17:30; Sa 10:00-16:00; Su off')!;
  it('is open during hours, in the instance time zone', () => {
    expect(openStatus(week, PT, at('2026-12-02T12:00'))).toEqual({ open: true, label: 'Open until 5:30pm' });
  });
  it('says when it opens later today', () => {
    expect(openStatus(week, PT, at('2026-12-02T08:15'))).toEqual({ open: false, label: 'Opens 9am' });
  });
  it('says tomorrow, or names the day', () => {
    expect(openStatus(week, PT, at('2026-12-02T18:00')).label).toBe('Opens tomorrow 9am');
    expect(openStatus(week, PT, at('2026-12-05T17:00')).label).toBe('Opens Monday 9am'); // Saturday evening
  });
  it('stays open past midnight from the day before', () => {
    const late = parseHours('Fr 18:00-02:00')!;
    expect(openStatus(late, PT, at('2026-12-05T01:00'))).toEqual({ open: true, label: 'Open until 2am' }); // Sat 1am
  });
  it('uses the given time zone, not the machine’s', () => {
    // 20:00 UTC on a Wednesday is noon in Portland and 3pm in New York.
    const noonUtc = new Date('2026-12-02T20:00:00Z');
    expect(openStatus(week, PT, noonUtc).open).toBe(true);
    expect(openStatus(parseHours('Mo-Su 09:00-14:00')!, 'America/New_York', noonUtc).open).toBe(false);
  });
  it('is closed when there are no hours at all', () => {
    expect(openStatus(parseHours('Mo-Su off')!, PT, at('2026-12-02T12:00'))).toEqual({ open: false, label: 'Closed' });
  });
});

describe('builder week', () => {
  const rows: DayHours[] = [
    ...Array.from({ length: 5 }, () => ({ open: '09:00', close: '17:30', closed: false })),
    { open: '10:00', close: '16:00', closed: false },
    { open: '', close: '', closed: true },
  ];
  it('groups neighboring days with the same hours', () => {
    expect(toOsmHours(rows)).toBe('Mo-Fr 09:00-17:30; Sa 10:00-16:00; Su off');
  });
  it('round-trips through the stored form', () => {
    expect(fromOsmHours(toOsmHours(rows))).toEqual(rows);
  });
  it('keeps a midnight close', () => {
    expect(fromOsmHours('Mo-Su 09:00-24:00')![0]).toEqual({ open: '09:00', close: '24:00', closed: false });
  });
});
