import { describe, expect, it } from 'vitest';
import { closedNow, effectiveStatus, leavesListings, todayIn } from './status.ts';

describe('effectiveStatus', () => {
  it('reopens after the reopening date, and stays closed without one', () => {
    expect(effectiveStatus('temporarily-closed', '2026-12-05', '2026-12-05')).toBe('temporarily-closed');
    expect(effectiveStatus('temporarily-closed', '2026-12-05', '2026-12-06')).toBe('open');
    expect(effectiveStatus('temporarily-closed', null, '2027-06-01')).toBe('temporarily-closed');
  });
  it('closes for good after the last day open', () => {
    expect(effectiveStatus('closing', '2026-12-31', '2026-12-31')).toBe('closing');
    expect(effectiveStatus('closing', '2026-12-31', '2027-01-01')).toBe('closed');
  });
  it('leaves listings only when closed for good', () => {
    expect(leavesListings('closed')).toBe(true);
    expect(leavesListings('temporarily-closed')).toBe(false);
    expect(closedNow('temporarily-closed')).toBe(true);
    expect(closedNow('moved')).toBe(false);
  });
  it('dates days in the instance’s time zone', () => {
    // 05:00 UTC on Dec 6 is still Dec 5 in Portland.
    expect(todayIn('America/Los_Angeles', new Date('2026-12-06T05:00:00Z'))).toBe('2026-12-05');
  });
});
