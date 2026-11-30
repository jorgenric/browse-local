import instance from '../data/instance.json';
const TIME_ZONE: string = (instance as any).timeZone ?? 'America/Los_Angeles';
// A small parser for the common subset of OSM opening_hours used by the seed data:
//   "Mo-Fr 09:00-17:00; Sa 10:00-16:00; Su off", "Mo,We 10:00-14:00,15:00-18:00", "24/7".
// Anything it can't read returns null, and the page falls back to showing the raw text.
// Runs at build time and in the browser (for "open now").

export const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export type Week = Array<Array<[number, number]>>; // per day (Mo..Su): list of [openMinute, closeMinute]

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

export function parseHours(spec: string | null | undefined): Week | null {
  if (!spec) return null;
  const week: Week = DAYS.map(() => []);
  if (spec.trim() === '24/7') return DAYS.map(() => [[0, 1440]]);
  for (const rule of spec.split(';').map((r) => r.trim()).filter(Boolean)) {
    const m = rule.match(/^([A-Za-z,\- ]+?)\s+(off|closed|[\d:,\- ]+)$/);
    if (!m) return null;
    const days = new Set<number>();
    for (const part of m[1].replace(/\s/g, '').split(',')) {
      const [a, b] = part.split('-');
      const ia = DAYS.indexOf(a as any), ib = b ? DAYS.indexOf(b as any) : ia;
      if (ia < 0 || ib < 0) return null;
      for (let i = ia; ; i = (i + 1) % 7) { days.add(i); if (i === ib) break; }
    }
    const ranges: Array<[number, number]> = [];
    if (!/off|closed/.test(m[2])) {
      for (const r of m[2].split(',').map((x) => x.trim())) {
        const t = r.match(/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/);
        if (!t) return null;
        const open = toMin(t[1]); let close = toMin(t[2]);
        if (close <= open) close += 1440;
        ranges.push([open, close]);
      }
    }
    for (const d of days) week[d] = ranges;
  }
  return week;
}

const fmt = (min: number) => {
  const m = min % 1440, h = Math.floor(m / 60), mm = m % 60;
  const ampm = h < 12 ? 'am' : 'pm', h12 = h % 12 === 0 ? 12 : h % 12;
  return mm ? `${h12}:${String(mm).padStart(2, '0')}${ampm}` : `${h12}${ampm}`;
};

export const formatDay = (ranges: Array<[number, number]>) =>
  ranges.length ? ranges.map(([a, b]) => `${fmt(a)}–${fmt(b)}`).join(', ') : 'Closed';

// Status for a moment in the instance's local time (src/data/instance.json).
export function openStatus(week: Week, now = new Date()): { open: boolean; label: string } {
  const pt = new Date(now.toLocaleString('en-US', { timeZone: TIME_ZONE }));
  const day = (pt.getDay() + 6) % 7; // Monday = 0
  const minute = pt.getHours() * 60 + pt.getMinutes();
  const prev = (day + 6) % 7;
  for (const [a, b] of week[prev]) if (b > 1440 && minute < b - 1440) return { open: true, label: `Open until ${fmt(b)}` };
  for (const [a, b] of week[day]) {
    if (minute >= a && minute < b) return { open: true, label: `Open until ${fmt(b)}` };
    if (minute < a) return { open: false, label: `Opens ${fmt(a)}` };
  }
  for (let i = 1; i <= 7; i++) {
    const d = (day + i) % 7;
    if (week[d].length) return { open: false, label: `Opens ${i === 1 ? 'tomorrow' : DAY_NAMES[d]} ${fmt(week[d][0][0])}` };
  }
  return { open: false, label: 'Closed' };
}
