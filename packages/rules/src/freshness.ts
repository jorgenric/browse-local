// Freshness (decision 0005, C-14): owner nudges, "may be out of date", holiday-hours prompts and featured item tags
// that expire. Pure: the worker sends the nudges and pages decide what to show.

export const CONFIRM_REMINDER_DAYS = 182; // a confirmation reminder every 6 months
export const OUT_OF_DATE_DAYS = 365; // unconfirmed for 12 months: "may be out of date"
export const HOLIDAY_LEAD_DAYS = 14; // holiday-hours prompt 14 days before
export const PENDING_REMINDER_DAYS = 3; // "3 days left" for pending owners and removals (decision 0037)

const DAY = 864e5;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** The nth weekday (0 = Sunday) of a month, or the last one when n is -1. */
function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  if (n > 0) {
    const first = utc(year, month, 1);
    return utc(year, month, 1 + ((weekday - first.getUTCDay() + 7) % 7) + (n - 1) * 7);
  }
  const last = utc(year, month + 1, 0);
  return utc(year, month, last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7));
}

export interface Holiday {
  key: string; // stable per year, e.g. "us-thanksgiving-2026", so each prompt goes out once
  name: string;
  date: string; // YYYY-MM-DD
}

/** Major holidays when many shops change their hours. Only the US list for now; other countries get none. */
export function holidaysFor(country: string, year: number): Holiday[] {
  if (country.toLowerCase() !== 'us') return [];
  const list: Array<[string, string, Date]> = [
    ['new-year', "New Year's Day", utc(year, 0, 1)],
    ['memorial-day', 'Memorial Day', nthWeekday(year, 4, 1, -1)],
    ['independence-day', 'Independence Day', utc(year, 6, 4)],
    ['labor-day', 'Labor Day', nthWeekday(year, 8, 1, 1)],
    ['thanksgiving', 'Thanksgiving', nthWeekday(year, 10, 4, 4)],
    ['christmas', 'Christmas Day', utc(year, 11, 25)],
  ];
  return list.map(([k, name, d]) => ({ key: `us-${k}-${year}`, name, date: iso(d) }));
}

/** Holidays coming up within the lead time (today excluded), so a missed day still sends the prompt. */
export function upcomingHolidays(country: string, today: string, lead = HOLIDAY_LEAD_DAYS): Holiday[] {
  const t = new Date(`${today}T00:00:00Z`).getTime();
  const year = new Date(t).getUTCFullYear();
  return [...holidaysFor(country, year), ...holidaysFor(country, year + 1)].filter((h) => {
    const days = (new Date(`${h.date}T00:00:00Z`).getTime() - t) / DAY;
    return days > 0 && days <= lead;
  });
}

/** Whether an owner page's details need confirming again, and whether it shows "may be out of date". */
export const confirmDue = (confirmedAt: Date | null, now = new Date()): boolean =>
  !confirmedAt || now.getTime() - confirmedAt.getTime() >= CONFIRM_REMINDER_DAYS * DAY;
export const outOfDate = (confirmedAt: Date | null, now = new Date()): boolean =>
  !!confirmedAt && now.getTime() - confirmedAt.getTime() >= OUT_OF_DATE_DAYS * DAY;

/** Featured item tags expire (decision 0005): New after 21 days, Just back in after 14, Seasonal after 90. */
const TAG_DAYS: Record<string, number> = { New: 21, 'Just back in': 14, Seasonal: 90 };
export function tagShown(tag: string | null, addedAt: Date, now = new Date()): string | null {
  if (!tag) return null;
  const days = TAG_DAYS[tag];
  return days && now.getTime() - addedAt.getTime() > days * DAY ? null : tag;
}
