import { describe, expect, it } from 'vitest';
import { confirmDue, holidaysFor, outOfDate, tagShown, upcomingHolidays } from './freshness.ts';

describe('holidays', () => {
  it('works out the US holidays that move', () => {
    const h = Object.fromEntries(holidaysFor('us', 2026).map((x) => [x.name, x.date]));
    expect(h).toMatchObject({
      'Memorial Day': '2026-05-25',
      'Labor Day': '2026-09-07',
      Thanksgiving: '2026-11-26',
      'Independence Day': '2026-07-04',
    });
    expect(holidaysFor('US', 2027).find((x) => x.name === 'Thanksgiving')!.date).toBe('2027-11-25');
    expect(holidaysFor('ca', 2026)).toEqual([]);
  });
  it('finds holidays within the next 14 days, across the new year', () => {
    expect(upcomingHolidays('us', '2026-11-12').map((h) => h.key)).toEqual(['us-thanksgiving-2026']);
    expect(upcomingHolidays('us', '2026-12-20').map((h) => h.key)).toEqual(['us-christmas-2026', 'us-new-year-2027']);
    expect(upcomingHolidays('us', '2026-11-26')).toEqual([]); // the day itself is too late
  });
});

describe('confirmation', () => {
  const now = new Date('2026-12-04T12:00:00Z');
  const ago = (days: number) => new Date(now.getTime() - days * 864e5);
  it('asks every 6 months, and says "may be out of date" after 12', () => {
    expect(confirmDue(ago(100), now)).toBe(false);
    expect(confirmDue(ago(190), now)).toBe(true);
    expect(confirmDue(null, now)).toBe(true);
    expect(outOfDate(ago(300), now)).toBe(false);
    expect(outOfDate(ago(400), now)).toBe(true);
    expect(outOfDate(null, now)).toBe(false);
  });
});

describe('tagShown', () => {
  const now = new Date('2026-12-04T12:00:00Z');
  const ago = (days: number) => new Date(now.getTime() - days * 864e5);
  it('expires New, Just back in and Seasonal; keeps the others', () => {
    expect(tagShown('New', ago(10), now)).toBe('New');
    expect(tagShown('New', ago(22), now)).toBeNull();
    expect(tagShown('Just back in', ago(15), now)).toBeNull();
    expect(tagShown('Seasonal', ago(80), now)).toBe('Seasonal');
    expect(tagShown('Staff pick', ago(900), now)).toBe('Staff pick');
    expect(tagShown(null, ago(1), now)).toBeNull();
  });
});
