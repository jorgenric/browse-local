// A shop's status on a given day (decision 0012). "Closed for a while" switches back to open after its reopening date;
// "closing for good" shows as closing until the last day open, and closed after it.
export type StoredStatus = 'open' | 'temporarily-closed' | 'closing' | 'moved';
export type EffectiveStatus = 'open' | 'temporarily-closed' | 'closing' | 'closed' | 'moved';

/** `until` and `today` are calendar dates, "YYYY-MM-DD", in the instance's time zone. */
export function effectiveStatus(status: StoredStatus, until: string | null, today: string): EffectiveStatus {
  if (status === 'temporarily-closed') return until && until < today ? 'open' : 'temporarily-closed';
  if (status === 'closing') return until && until < today ? 'closed' : 'closing';
  return status;
}

/** Closed shops leave the street view and lists (their pages stay); closed or closing-today shops hide "open now". */
export const leavesListings = (s: EffectiveStatus): boolean => s === 'closed';
export const closedNow = (s: EffectiveStatus): boolean => s === 'closed' || s === 'temporarily-closed';

/** Today's date in a time zone, as "YYYY-MM-DD". */
export const todayIn = (timeZone: string, now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
