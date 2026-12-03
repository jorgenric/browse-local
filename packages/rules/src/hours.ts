// Opening hours in the common subset of OpenStreetMap's opening_hours syntax, which is how shops' hours are stored:
//   "Mo-Fr 09:00-17:30; Sa 10:00-16:00; Su off", "Mo,We 10:00-14:00,15:00-18:00", "24/7".
// Anything outside that subset parses to null, and pages show the raw text instead. Times past midnight are allowed
// ("Fr 18:00-02:00"), and "24:00" means midnight at the end of the day.

export const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

/** Per day, Monday first: a list of [opening minute, closing minute]. A closing minute over 1440 runs past midnight. */
export type Week = Array<Array<[number, number]>>;

/** One day as the storefront builder edits it: "09:00" and "17:30", or closed. */
export interface DayHours {
  open: string;
  close: string;
  closed: boolean;
}

const toMinute = (t: string): number => {
  const [h = 0, m = 0] = t.split(':').map(Number);
  return h * 60 + m;
};

export function parseHours(spec: string | null | undefined): Week | null {
  if (!spec?.trim()) return null;
  if (spec.trim() === '24/7') return DAYS.map(() => [[0, 1440]]);
  const week: Week = DAYS.map(() => []);
  for (const rule of spec
    .split(';')
    .map((r) => r.trim())
    .filter(Boolean)) {
    const m = rule.match(/^([A-Za-z,\- ]+?)\s+(off|closed|[\d:,\- ]+)$/);
    if (!m) return null;
    const days = new Set<number>();
    for (const part of m[1]!.replace(/\s/g, '').split(',')) {
      const [a, b] = part.split('-');
      const ia = DAYS.indexOf(a as (typeof DAYS)[number]);
      const ib = b ? DAYS.indexOf(b as (typeof DAYS)[number]) : ia;
      if (ia < 0 || ib < 0) return null;
      for (let i = ia; ; i = (i + 1) % 7) {
        days.add(i);
        if (i === ib) break;
      }
    }
    const ranges: Array<[number, number]> = [];
    if (!/off|closed/.test(m[2]!)) {
      for (const r of m[2]!.split(',').map((x) => x.trim())) {
        const t = r.match(/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/);
        if (!t) return null;
        const open = toMinute(t[1]!);
        let close = toMinute(t[2]!);
        if (open >= 1440 || close > 1440) return null;
        if (close <= open) close += 1440;
        ranges.push([open, close]);
      }
    }
    for (const d of days) week[d] = ranges;
  }
  return week;
}

/** "9am", "5:30pm", "midnight". */
export function formatTime(minute: number): string {
  const m = minute % 1440;
  if (m === 0 && minute > 0) return 'midnight';
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm ? `:${String(mm).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`;
}

export const formatDay = (ranges: Array<[number, number]>): string =>
  ranges.length ? ranges.map(([a, b]) => `${formatTime(a)}–${formatTime(b)}`).join(', ') : 'Closed';

/** The weekday (Monday = 0) and minute of the day at a moment, in a time zone such as "America/Los_Angeles". */
export function localMoment(now: Date, timeZone: string): { day: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday'));
  return { day, minute: Number(get('hour')) * 60 + Number(get('minute')) };
}

/** Whether a shop is open at a moment in the instance's time zone, with a short label for badges. */
export function openStatus(week: Week, timeZone: string, now = new Date()): { open: boolean; label: string } {
  const { day, minute } = localMoment(now, timeZone);
  const prev = (day + 6) % 7;
  for (const [, close] of week[prev] ?? []) {
    if (close > 1440 && minute < close - 1440) return { open: true, label: `Open until ${formatTime(close)}` };
  }
  for (const [open, close] of week[day] ?? []) {
    if (minute >= open && minute < close) return { open: true, label: `Open until ${formatTime(close)}` };
    if (minute < open) return { open: false, label: `Opens ${formatTime(open)}` };
  }
  for (let i = 1; i <= 7; i++) {
    const d = (day + i) % 7;
    const first = week[d]?.[0];
    if (first) return { open: false, label: `Opens ${i === 1 ? 'tomorrow' : DAY_NAMES[d]} ${formatTime(first[0])}` };
  }
  return { open: false, label: 'Closed' };
}

/** The builder's week (Monday first) as stored hours, grouping neighboring days with the same hours. */
export function toOsmHours(rows: DayHours[]): string {
  const label = (r: DayHours | undefined) => (!r || r.closed || !r.open || !r.close ? 'off' : `${r.open}-${r.close}`);
  const parts: string[] = [];
  for (let i = 0; i < 7;) {
    let j = i;
    while (j + 1 < 7 && label(rows[j + 1]) === label(rows[i])) j++;
    parts.push(`${i === j ? DAYS[i] : `${DAYS[i]}-${DAYS[j]}`} ${label(rows[i])}`);
    i = j + 1;
  }
  return parts.join('; ');
}

/** Stored hours as the builder's week. Days with more than one range keep the first; unreadable hours give null. */
export function fromOsmHours(spec: string | null | undefined): DayHours[] | null {
  const week = parseHours(spec);
  if (!week) return null;
  const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return week.map((ranges) => {
    const first = ranges[0];
    return first
      ? { open: hhmm(first[0]), close: hhmm(Math.min(first[1], 1440)), closed: false }
      : { open: '', close: '', closed: true };
  });
}
