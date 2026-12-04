// Admin authorization (decisions 0004, 0007, 0011, 0014, 0024, 0026): who may take which action, whether it applies
// now, waits for a counter or is blocked, which flags it carries, and who a blocked item goes to instead. Pure: the
// admin action service (B-33) applies the decision and writes the log entry in the same transaction.

export type Role = 'Super admin' | 'Region admin' | 'Moderator' | 'Steward';

export interface Affiliation {
  kind: 'shop' | 'org';
  shop?: string; // shop slug, for kind "shop"
  name: string;
  relationship: string;
}

export interface AdminUser {
  id: string;
  name: string;
  role: Role;
  /** Neighborhood slugs in the admin's home area (decision 0011); null for the whole community. */
  homeHoods: string[] | null;
  homeLabel: string;
  affiliations: Affiliation[];
}

/** What the checks need to know about a shop. */
export interface ShopRef {
  slug: string;
  name: string;
  kind: string | null; // map kind, e.g. "hardware": same kind means same category for heads-ups
  kindLabel?: string;
  hood: string;
  hoodSlug: string;
  lat: number;
  lon: number;
}

/** Drastic actions wait this long for the owner (or a shopper) to counter before taking effect (decision 0011). */
export const WAIT_DAYS = 7;
/** "Nearby" for same-category heads-ups (decision 0007). */
export const NEARBY_KM = 1.6;

export type ActionId =
  | 'send-to-owner'
  | 'mark-fixed'
  | 'dismiss'
  | 'mark-closed'
  | 'confirm-open'
  | 'hide-listing'
  | 'hide-update'
  | 'add-stub'
  | 'revoke-claim'
  | 'decide-dispute'
  | 'confirm-independence'
  | 'independence-unconfirmed'
  | 'arrange-postcard'
  | 'arrange-registry'
  | 'arrange-visit'
  | 'verify-claim'
  | 'emergency-hide'
  | 'emergency-hide-photos'
  | 'emergency-freeze'
  | 'uphold-appeal'
  | 'reverse-action'
  | 'approve-eligibility'
  | 'reject-eligibility'
  | 'approve-content'
  | 'hide-photo'
  | 'hide-all-photos';

export const ACTIONS: Record<ActionId, { label: string; roles: Role[]; drastic: boolean; after: string }> = {
  'send-to-owner': {
    label: 'Send to owner',
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Sent to owner',
  },
  'mark-fixed': {
    label: 'Mark fixed',
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Fixed',
  },
  dismiss: { label: 'Dismiss', roles: ['Steward', 'Moderator', 'Region admin'], drastic: false, after: 'Dismissed' },
  'mark-closed': {
    label: 'Mark permanently closed',
    roles: ['Moderator', 'Region admin'],
    drastic: true,
    after: 'Closed',
  },
  'add-stub': {
    label: 'Confirm and list it',
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Listed',
  },
  'hide-update': {
    label: 'Hide update',
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Update hidden',
  },
  'hide-listing': { label: 'Hide from listings', roles: ['Moderator', 'Region admin'], drastic: true, after: 'Hidden' },
  'confirm-open': {
    label: "Confirm it's open",
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Confirmed open',
  },
  // Claims (decision 0024): no claim approval; independence is confirmed afterward, and a claim can be revoked on a report.
  'confirm-independence': {
    label: 'Independence confirmed',
    roles: ['Moderator', 'Region admin'],
    drastic: false,
    after: 'Independence confirmed',
  },
  'independence-unconfirmed': {
    label: 'Not confirmed: hide',
    roles: ['Moderator', 'Region admin'],
    drastic: true,
    after: 'Hidden until independence is established',
  },
  'revoke-claim': {
    label: 'Revoke claim',
    roles: ['Moderator', 'Region admin'],
    drastic: true,
    after: 'Claim revoked',
  },
  'arrange-postcard': {
    label: 'Send a postcard',
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Postcard arranged',
  },
  'arrange-registry': {
    label: 'Registry check and video call',
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Video call arranged',
  },
  'arrange-visit': {
    label: 'Arrange a steward visit',
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Visit arranged',
  },
  // Completing a claim verified another way: the postcard's code came back, the vouch arrived, or the visit happened.
  'verify-claim': {
    label: 'Verified another way',
    roles: ['Steward', 'Moderator', 'Region admin'],
    drastic: false,
    after: 'Claim verified',
  },
  // Emergency actions (T-21): immediate and reversible, for harm that can't wait 7 days. The owner's counter becomes an appeal.
  'emergency-hide': {
    label: 'Emergency: hide listing',
    roles: ['Moderator', 'Region admin'],
    drastic: false,
    after: 'Hidden (emergency)',
  },
  'emergency-hide-photos': {
    label: 'Emergency: hide all photos',
    roles: ['Moderator', 'Region admin'],
    drastic: false,
    after: 'All photos hidden (emergency)',
  },
  'emergency-freeze': {
    label: 'Emergency: freeze page',
    roles: ['Moderator', 'Region admin'],
    drastic: false,
    after: 'Page frozen, owner editing suspended (emergency)',
  },
  // Appeals: decided by someone other than the admin who acted (another super admin, for a super admin's action).
  'uphold-appeal': {
    label: 'Keep the action',
    roles: ['Moderator', 'Region admin'],
    drastic: false,
    after: 'Appeal decided: action kept',
  },
  'reverse-action': {
    label: 'Reverse the action',
    roles: ['Moderator', 'Region admin'],
    drastic: false,
    after: 'Appeal decided: action reversed',
  },
  'decide-dispute': {
    // Side with the claimant: the page goes to them, a disputed newcomer joins, or a disputed removal goes ahead (0037).
    label: 'Decide for the claimant',
    roles: ['Moderator', 'Region admin'],
    drastic: true,
    after: 'Decided for the claimant',
  },
  'approve-eligibility': {
    label: 'Approve as eligible',
    roles: ['Moderator', 'Region admin'],
    drastic: false,
    after: 'Eligible',
  },
  'reject-eligibility': {
    label: 'Reject eligibility',
    roles: ['Moderator', 'Region admin'],
    drastic: true,
    after: 'Not eligible',
  },
  'approve-content': { label: 'Approve', roles: ['Moderator', 'Region admin'], drastic: false, after: 'Approved' },
  'hide-photo': {
    label: 'Hide one photo',
    roles: ['Moderator', 'Region admin'],
    drastic: false,
    after: 'One photo hidden',
  },
  'hide-all-photos': {
    label: 'Hide all photos',
    roles: ['Moderator', 'Region admin'],
    drastic: true,
    after: 'All photos hidden',
  },
};

// ---- Checks ---------------------------------------------------------------------------------------------------------

const km = (a: ShopRef, b: ShopRef) =>
  Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * 111;

/** Two shops compete when they're the same kind and in the same neighborhood or within 1.6 km. */
export const competes = (a: ShopRef, b: ShopRef): boolean =>
  a.slug !== b.slug && !!a.kind && a.kind === b.kind && (a.hoodSlug === b.hoodSlug || km(a, b) <= NEARBY_KM);

export const coversHoods = (a: AdminUser, hoods: string[]): boolean =>
  !a.homeHoods || hoods.every((h) => a.homeHoods!.includes(h));

/** Whether the admin's role allows the action. Super admins can take any action (decision 0026). */
export function checkRole(admin: AdminUser, action: ActionId): { ok: true } | { ok: false; reason: string } {
  const def = ACTIONS[action];
  if (admin.role === 'Super admin' || def.roles.includes(admin.role)) return { ok: true };
  const needs = def.roles
    .filter((r) => r !== 'Steward')
    .join(' or ')
    .toLowerCase();
  return { ok: false, reason: `${admin.role}s can't ${def.label.toLowerCase()}. That needs a ${needs}.` };
}

/** The admin's affiliation with this very shop, if any. */
export const ownShop = (a: AdminUser, slug: string): Affiliation | undefined =>
  a.affiliations.find((x) => x.kind === 'shop' && x.shop === slug);

/**
 * Not a block (decision 0007): a heads-up when the shop competes with one the admin is affiliated with. Shown before
 * confirming, with an offer to recuse.
 */
export function headsUp(admin: AdminUser, shop: ShopRef, shops: ShopRef[]): string | null {
  for (const af of admin.affiliations.filter((f) => f.kind === 'shop')) {
    const own = shops.find((x) => x.slug === af.shop);
    if (own && competes(own, shop)) {
      const what = (shop.kindLabel ?? shop.kind ?? 'similar shop').toLowerCase();
      return `You're affiliated with ${own.name} (${af.relationship.toLowerCase()}), and this is also a ${what} ${own.hoodSlug === shop.hoodSlug ? `in ${shop.hood}` : 'nearby'}.`;
    }
  }
  return null;
}

// Flags (decision 0014): only the most damaging cases, so the review list stays short.
export const FLAG_RIVAL = 'Drastic action on a nearby rival';
export const FLAG_OWN = 'Ruling on own shop';
export const FLAG_SUPER = 'Elevated privileges (super admin)';
export const FLAG_EMERGENCY = 'Emergency action';
const SELF_SERVING: ActionId[] = [
  'confirm-independence',
  'independence-unconfirmed',
  'revoke-claim',
  'decide-dispute',
  'approve-eligibility',
];

export function flagsFor(admin: AdminUser, action: ActionId, shop: ShopRef, shops: ShopRef[]): string[] {
  const flags: string[] = [];
  if (admin.role === 'Super admin') flags.push(FLAG_SUPER);
  if (action.startsWith('emergency-')) flags.push(FLAG_EMERGENCY);
  if (ownShop(admin, shop.slug) && SELF_SERVING.includes(action)) flags.push(FLAG_OWN);
  else if (ACTIONS[action].drastic && headsUp(admin, shop, shops)) flags.push(FLAG_RIVAL);
  return flags;
}

/** A note for the admin's own region, shown but never blocking: they can act anywhere (decision 0011). */
export const outsideHome = (a: AdminUser, hoods: string[]): string | undefined =>
  coversHoods(a, hoods) ? undefined : `Outside home area (${a.homeLabel})`;

/** Who an item goes to: an allowed admin whose home area covers it, smallest area first; failing that, anyone allowed. */
export function routeTo(
  admins: AdminUser[],
  action: ActionId,
  shop: ShopRef,
  exclude: string[] = [],
): AdminUser | null {
  const size = (a: AdminUser) => (coversHoods(a, [shop.hoodSlug]) ? 0 : 1e6) + (a.homeHoods?.length ?? 1e5);
  return (
    admins.filter((a) => !exclude.includes(a.id) && checkRole(a, action).ok).sort((a, b) => size(a) - size(b))[0] ??
    null
  );
}

// ---- Decisions ------------------------------------------------------------------------------------------------------

export type Decision =
  | { type: 'blocked'; reason: string; routeTo: AdminUser | null }
  /** Applies at once and can be reversed in one step: emergency actions, and super admins' drastic actions. */
  | { type: 'immediate'; flags: string[]; reversible: true }
  /** A drastic action: waits WAIT_DAYS for a counter, with the owner notified. */
  | { type: 'scheduled'; flags: string[]; effectiveAt: Date }
  | { type: 'done'; flags: string[]; reversible: boolean };

export interface DecideContext {
  shops: ShopRef[];
  admins: AdminUser[];
  /** Deciding an appeal: who took the appealed action, and whether it was a super admin's. */
  appeal?: { actedBy: string; bySuperAdmin: boolean };
  now?: Date;
}

export function decide(admin: AdminUser, action: ActionId, shop: ShopRef, ctx: DecideContext): Decision {
  const role = checkRole(admin, action);
  if (!role.ok) return { type: 'blocked', reason: role.reason, routeTo: routeTo(ctx.admins, action, shop, [admin.id]) };
  const isSuper = admin.role === 'Super admin';
  // Appeals are decided by someone other than the admin who acted; a super admin's action, only by another super admin.
  if (ctx.appeal) {
    if (ctx.appeal.actedBy === admin.id)
      return {
        type: 'blocked',
        reason: 'You took the action being appealed, so someone else decides it.',
        routeTo: routeTo(ctx.admins, action, shop, [admin.id]),
      };
    if (ctx.appeal.bySuperAdmin && !isSuper) {
      const other = ctx.admins.find((a) => a.role === 'Super admin' && a.id !== ctx.appeal!.actedBy) ?? null;
      return {
        type: 'blocked',
        reason: "Only another super admin can decide an appeal of a super admin's action.",
        routeTo: other,
      };
    }
  }
  const flags = flagsFor(admin, action, shop, ctx.shops);
  const def = ACTIONS[action];
  if (action.startsWith('emergency-') || (isSuper && def.drastic))
    return { type: 'immediate', flags, reversible: true };
  if (def.drastic)
    return { type: 'scheduled', flags, effectiveAt: new Date((ctx.now ?? new Date()).getTime() + WAIT_DAYS * 864e5) };
  return { type: 'done', flags, reversible: isSuper };
}

/** Content edits (blocks, collections, intros, names) can't harm a shop, so they're never flagged; stewards propose. */
export const contentDecision = (admin: AdminUser): { propose: boolean } => ({ propose: admin.role === 'Steward' });

/** A steward's proposal needs approval from a different admin who isn't a steward. */
export function canApprove(approver: AdminUser, proposedBy: string): { ok: true } | { ok: false; reason: string } {
  if (approver.role === 'Steward')
    return { ok: false, reason: 'Stewards can propose but not approve; a moderator or region admin approves.' };
  if (approver.id === proposedBy) return { ok: false, reason: 'A proposal needs approval from a different admin.' };
  return { ok: true };
}
