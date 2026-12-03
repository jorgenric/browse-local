import { describe, expect, it } from 'vitest';
import {
  canApprove,
  checkRole,
  contentDecision,
  decide,
  FLAG_EMERGENCY,
  FLAG_OWN,
  FLAG_RIVAL,
  FLAG_SUPER,
  headsUp,
  outsideHome,
  routeTo,
  type AdminUser,
  type ShopRef,
} from './admin.ts';

const shop = (slug: string, over: Partial<ShopRef> = {}): ShopRef => ({
  slug,
  name: slug,
  kind: 'hardware',
  kindLabel: 'Hardware store',
  hood: 'Parkrose',
  hoodSlug: 'parkrose',
  lat: 45.5595,
  lon: -122.5536,
  ...over,
});
const admin = (id: string, role: AdminUser['role'], over: Partial<AdminUser> = {}): AdminUser => ({
  id,
  name: id,
  role,
  homeHoods: null,
  homeLabel: 'Portland',
  affiliations: [],
  ...over,
});

const rival = shop('corner-hardware', { name: 'Corner Hardware', lat: 45.56, lon: -122.556 });
const target = shop('parkrose-hardware');
const bakery = shop('posies', { kind: 'bakery', hoodSlug: 'kenton', hood: 'Kenton', lat: 45.58, lon: -122.68 });
const shops = [rival, target, bakery];
const sam = admin('sam', 'Moderator', {
  affiliations: [{ kind: 'shop', shop: 'corner-hardware', name: 'Corner Hardware', relationship: 'Co-owner' }],
});
const priya = admin('priya', 'Steward', { homeHoods: ['parkrose'], homeLabel: 'Parkrose' });
const dana = admin('dana', 'Region admin');
const alex = admin('alex', 'Super admin');
const jo = admin('jo', 'Super admin');
const admins = [sam, priya, dana, alex, jo];
const now = new Date('2026-12-03T12:00:00Z');

describe('roles', () => {
  it('lets each role take its actions, and super admins any', () => {
    expect(checkRole(priya, 'dismiss').ok).toBe(true);
    expect(checkRole(priya, 'mark-closed')).toEqual({
      ok: false,
      reason: "Stewards can't mark permanently closed. That needs a moderator or region admin.",
    });
    expect(checkRole(alex, 'mark-closed').ok).toBe(true);
  });
});

describe('decide', () => {
  it('routes a blocked action to an allowed admin, nearest home area first', () => {
    const d = decide(priya, 'mark-closed', target, { shops, admins, now });
    expect(d.type).toBe('blocked');
    expect(d.type === 'blocked' && d.routeTo?.id).toBe('sam'); // every allowed admin covers the whole community, so the first in the roster
  });
  it('schedules drastic actions for seven days', () => {
    const d = decide(dana, 'hide-listing', target, { shops, admins, now });
    expect(d).toEqual({ type: 'scheduled', flags: [], effectiveAt: new Date('2026-12-10T12:00:00Z') });
  });
  it('applies everyday actions at once', () => {
    expect(decide(priya, 'confirm-open', target, { shops, admins, now })).toEqual({
      type: 'done',
      flags: [],
      reversible: false,
    });
  });
  it('flags a drastic action on a nearby rival, without blocking it', () => {
    const d = decide(sam, 'mark-closed', target, { shops, admins, now });
    expect(d).toMatchObject({ type: 'scheduled', flags: [FLAG_RIVAL] });
    expect(decide(sam, 'confirm-open', target, { shops, admins, now })).toMatchObject({ flags: [] }); // not drastic
  });
  it('flags ruling on your own shop', () => {
    expect(decide(sam, 'confirm-independence', rival, { shops, admins, now })).toMatchObject({
      type: 'done',
      flags: [FLAG_OWN],
    });
  });
  it('applies super admins’ drastic actions and emergencies at once, reversible and flagged', () => {
    expect(decide(alex, 'hide-listing', target, { shops, admins, now })).toEqual({
      type: 'immediate',
      flags: [FLAG_SUPER],
      reversible: true,
    });
    expect(decide(dana, 'emergency-hide', target, { shops, admins, now })).toEqual({
      type: 'immediate',
      flags: [FLAG_EMERGENCY],
      reversible: true,
    });
    expect(decide(alex, 'confirm-open', target, { shops, admins, now })).toEqual({
      type: 'done',
      flags: [FLAG_SUPER],
      reversible: true,
    });
  });
  it('has someone else decide an appeal, and another super admin for a super admin’s action', () => {
    expect(
      decide(dana, 'reverse-action', target, { shops, admins, now, appeal: { actedBy: 'dana', bySuperAdmin: false } })
        .type,
    ).toBe('blocked');
    const d = decide(dana, 'reverse-action', target, {
      shops,
      admins,
      now,
      appeal: { actedBy: 'alex', bySuperAdmin: true },
    });
    expect(d.type === 'blocked' && d.routeTo?.id).toBe('jo');
    expect(
      decide(jo, 'reverse-action', target, { shops, admins, now, appeal: { actedBy: 'alex', bySuperAdmin: true } })
        .type,
    ).toBe('done');
  });
});

describe('heads-ups and home areas', () => {
  it('names the competing shop', () => {
    expect(headsUp(sam, target, shops)).toBe(
      "You're affiliated with Corner Hardware (co-owner), and this is also a hardware store in Parkrose.",
    );
    expect(headsUp(sam, bakery, shops)).toBeNull();
  });
  it('notes when an action is outside the admin’s home area', () => {
    expect(outsideHome(priya, ['kenton'])).toBe('Outside home area (Parkrose)');
    expect(outsideHome(priya, ['parkrose'])).toBeUndefined();
  });
  it('prefers the admin whose home area covers the shop', () => {
    expect(routeTo(admins, 'dismiss', target)?.id).toBe('priya');
  });
});

describe('content and proposals', () => {
  it('has stewards propose, and a different non-steward approve', () => {
    expect(contentDecision(priya)).toEqual({ propose: true });
    expect(contentDecision(dana)).toEqual({ propose: false });
    expect(canApprove(priya, 'sam').ok).toBe(false);
    expect(canApprove(dana, 'dana').ok).toBe(false);
    expect(canApprove(dana, 'priya').ok).toBe(true);
  });
});
