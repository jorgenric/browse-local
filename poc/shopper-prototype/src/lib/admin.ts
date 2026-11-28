// Admin and accountability prototype (decision 0004, concept: Administration and accountability).
// Everything lives in this browser's localStorage. People are fictional; shops are real.
//
// Every admin action goes through act(), which checks the action's role permission and that the admin
// isn't affiliated with the shop itself; if not, the item is routed to another admin. Otherwise the action
// applies, except drastic actions, which are scheduled: they take effect after WAIT_DAYS unless the owner
// (or, for a closure, any shopper) counters (decision 0011). Soft flags, not blocks, mark acting on a nearby
// same-category shop (decision 0007) or outside your home area (decision 0011). Every outcome is written to
// an append-only log whose entries are chained with SHA-256 hashes.

export interface ShopLite { slug: string; name: string; chip: string; chipLabel: string; hood: string; hoodSlug: string; lat: number; lon: number; url: string }
export type Role = 'Region admin' | 'Moderator' | 'Steward';
export interface Affiliation { kind: 'shop' | 'org'; slug?: string; name: string; relationship: string }
// region: the admin's home area: 'portland' (the whole city), a section slug (e.g. 'east-portland') or a
// neighborhood slug (decisions 0010, 0011). It decides whose queue an item lands in first; it doesn't limit
// what an admin can do. Acting outside it adds a soft flag to the log entry.
export interface Admin { id: string; name: string; role: Role; region: string; regionLabel: string; affiliations: Affiliation[] }

export const ADMINS: Admin[] = [
  { id: 'dana', name: 'Dana Ortiz', role: 'Region admin', region: 'portland', regionLabel: 'Portland', affiliations: [{ kind: 'org', name: 'East Portland business alliance (fictional)', relationship: 'Board member' }] },
  { id: 'sam', name: 'Sam Reyes', role: 'Moderator', region: 'montavilla', regionLabel: 'Montavilla', affiliations: [{ kind: 'shop', slug: 'bonejax', name: 'BoneJax', relationship: 'Co-owner' }] },
  { id: 'priya', name: 'Priya Natarajan', role: 'Steward', region: 'hazelwood', regionLabel: 'Hazelwood', affiliations: [{ kind: 'shop', slug: 'gateway-hardware', name: 'Gateway Hardware', relationship: 'Employee' }] },
  { id: 'lee', name: 'Lee Kim', role: 'Moderator', region: 'portland', regionLabel: 'Portland', affiliations: [{ kind: 'org', name: 'City small-business program (fictional)', relationship: 'Staff' }] },
  { id: 'tomas', name: 'Tomás Vega', role: 'Moderator', region: 'east-portland', regionLabel: 'East Portland (section)', affiliations: [{ kind: 'org', name: 'Gateway-area merchants group (fictional)', relationship: 'Volunteer coordinator' }] },
];

// ---- Actions ----------------------------------------------------------------------
export type ActionId = 'send-to-owner' | 'mark-fixed' | 'dismiss' | 'mark-closed' | 'confirm-open' | 'hide-listing' | 'approve-claim' | 'reject-claim' | 'decide-dispute'
  | 'approve-eligibility' | 'reject-eligibility' | 'approve-content' | 'hide-photo' | 'hide-all-photos';
export const WAIT_DAYS = 7; // drastic actions wait this long for a counter before taking effect

export const ACTIONS: Record<ActionId, { label: string; roles: Role[]; drastic: boolean; after: string }> = {
  'send-to-owner':       { label: 'Send to owner',           roles: ['Steward', 'Moderator', 'Region admin'], drastic: false, after: 'Sent to owner' },
  'mark-fixed':          { label: 'Mark fixed',              roles: ['Steward', 'Moderator', 'Region admin'], drastic: false, after: 'Fixed' },
  'dismiss':             { label: 'Dismiss',                 roles: ['Steward', 'Moderator', 'Region admin'], drastic: false, after: 'Dismissed' },
  'mark-closed':         { label: 'Mark permanently closed', roles: ['Moderator', 'Region admin'], drastic: true, after: 'Closed' },
  'hide-listing':        { label: 'Hide from listings',      roles: ['Moderator', 'Region admin'], drastic: true, after: 'Hidden' },
  'confirm-open':        { label: "Confirm it's open",       roles: ['Steward', 'Moderator', 'Region admin'], drastic: false, after: 'Confirmed open' },
  'approve-claim':       { label: 'Approve claim',           roles: ['Moderator', 'Region admin'], drastic: false, after: 'Claimed' },
  'reject-claim':        { label: 'Reject claim',            roles: ['Moderator', 'Region admin'], drastic: true, after: 'Claim rejected' },
  'decide-dispute':      { label: 'Transfer to new claimant', roles: ['Moderator', 'Region admin'], drastic: true, after: 'Transferred' },
  'approve-eligibility': { label: 'Approve as eligible',     roles: ['Moderator', 'Region admin'], drastic: false, after: 'Eligible' },
  'reject-eligibility':  { label: 'Reject eligibility',      roles: ['Moderator', 'Region admin'], drastic: true, after: 'Not eligible' },
  'approve-content':     { label: 'Approve',                 roles: ['Moderator', 'Region admin'], drastic: false, after: 'Approved' },
  'hide-photo':          { label: 'Hide one photo',          roles: ['Moderator', 'Region admin'], drastic: false, after: 'One photo hidden' },
  'hide-all-photos':     { label: 'Hide all photos',         roles: ['Moderator', 'Region admin'], drastic: true, after: 'All photos hidden' },
};

// ---- Queue items -------------------------------------------------------------------
export type ItemKind = 'report' | 'claim' | 'dispute' | 'eligibility' | 'content' | 'countered' | 'fix';
export interface Item {
  id: string; kind: ItemKind; slug: string; title: string; detail: string; ageDays: number;
  actions: ActionId[]; status: 'open' | 'scheduled' | 'done'; outcome?: string; routedTo?: string;
}

const SEED_ITEMS: Item[] = [
  { id: 'r1', kind: 'report', slug: 'eds-house-of-gems', title: 'Permanently closed (3 reports)', detail: 'Three independent shoppers reported it closed in the last 30 days, which starts an admin check. One note: "Windows covered, sign still up."', ageDays: 2, actions: ['mark-closed', 'send-to-owner', 'dismiss'], status: 'open' },
  { id: 'r2', kind: 'report', slug: 'storied-vintage', title: 'Hours wrong (2 reports)', detail: 'Two shoppers said Saturday closes at 4, not 6. The owner hasn\'t responded in 10 days, so it escalated.', ageDays: 10, actions: ['send-to-owner', 'mark-fixed', 'dismiss'], status: 'open' },
  { id: 'r3', kind: 'report', slug: 'truax-builders-supply', title: 'It has moved', detail: 'One shopper says the showroom moved down the street.', ageDays: 4, actions: ['send-to-owner', 'mark-fixed', 'dismiss'], status: 'open' },
  { id: 'r5', kind: 'report', slug: 'bonejax', title: 'Photos out of date', detail: 'A shopper says the storefront photo shows the old sign.', ageDays: 2, actions: ['send-to-owner', 'mark-fixed', 'dismiss'], status: 'open' },
  { id: 'r4', kind: 'report', slug: 'family-pet', title: 'Phone doesn\'t work', detail: 'One report: the listed number rings out.', ageDays: 1, actions: ['send-to-owner', 'mark-fixed', 'dismiss'], status: 'open' },
  { id: 'c1', kind: 'claim', slug: 'board-bard-games', title: 'New claim: business association vouch', detail: 'Claimant verified by a vouch from the district business association. Affirms independence (one location, locally owned).', ageDays: 1, actions: ['approve-claim', 'reject-claim'], status: 'open' },
  { id: 'd1', kind: 'dispute', slug: 'castellano', title: 'Disputed claim', detail: 'A second person says they bought the business in October and should own the page. The page is locked to its current content. Both parties have re-verified with a different method.', ageDays: 6, actions: ['decide-dispute', 'dismiss'], status: 'open' },
  { id: 'e1', kind: 'eligibility', slug: 'kirby', title: 'Eligibility: single-brand dealer', detail: 'Sells one manufacturer\'s vacuums. Is it independent under decision 0002?', ageDays: 5, actions: ['approve-eligibility', 'reject-eligibility'], status: 'open' },
  { id: 'e2', kind: 'eligibility', slug: 'biketiresdirect', title: 'Eligibility: online-first seller', detail: 'Ships nationally but has a local will-call counter. The concept lists online-first brands as lower priority.', ageDays: 3, actions: ['approve-eligibility', 'reject-eligibility'], status: 'open' },
  { id: 'p1', kind: 'content', slug: 'namaste-indian-bazaar', title: 'New featured-item photos', detail: 'Six new shelf photos added by the owner. One may show a customer\'s face.', ageDays: 0, actions: ['approve-content', 'hide-photo', 'hide-all-photos'], status: 'open' },
];

// ---- Log -----------------------------------------------------------------------------
export interface LogEntry {
  seq: number; at: string; actor: string; actorName: string; role: Role | 'System' | 'Owner'; region: string;
  action: string; target: string; targetName: string; before: string; after: string; reason: string;
  kind: 'action' | 'blocked' | 'routed' | 'recused' | 'scheduled' | 'notice' | 'countered' | 'took-effect' | 'withdrawn';
  flag?: string;            // heads-up shown when acting near an affiliated shop in the same category
  prev: string; hash: string;
}

export interface Scheduled { id: string; itemId: string; slug: string; action: ActionId; by: string; byName: string; reason: string; at: string; effectiveAt: string }
export interface State {
  version: number; actor: string; items: Item[]; log: LogEntry[];
  scheduled: Scheduled[];  // drastic actions waiting out WAIT_DAYS
  reported: string[];      // shops with a scheduled closure: shown as "Reported permanently closed"
  closed: string[];        // closures that took effect
  uncertain: string[];     // closures countered: "Call ahead to confirm hours and availability" until an admin settles it
  hidden: Record<string, 'hidden' | 'not-fit'>; // left out of listings after the wait (hide, or rejected eligibility)
}
const KEY = 'ww:admin';
const VERSION = 6; // bumped when the rules change, so the demo restarts cleanly

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const body = (e: Omit<LogEntry, 'hash'>) => JSON.stringify({ ...e, hash: undefined });

// Append-only: the only way to add to the log. Nothing in the app edits or deletes entries.
async function append(s: State, e: Omit<LogEntry, 'seq' | 'prev' | 'hash'>) {
  const prev = s.log.at(-1)?.hash ?? '0'.repeat(64);
  const entry = { ...e, seq: s.log.length + 1, prev } as Omit<LogEntry, 'hash'>;
  const hash = await sha256(prev + body(entry));
  s.log.push({ ...entry, hash });
}

export async function verifyChain(log: LogEntry[]): Promise<{ ok: boolean; brokenAt?: number }> {
  let prev = '0'.repeat(64);
  for (const e of log) {
    const { hash, ...rest } = e;
    if (e.prev !== prev || (await sha256(prev + body(rest))) !== hash) return { ok: false, brokenAt: e.seq };
    prev = hash;
  }
  return { ok: true };
}

export function load(): State | null {
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return s?.version === VERSION ? s : null; } catch { return null; }
}
export function save(s: State) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }

// A fresh demo state, with a little history so the log isn't empty.
export async function seed(): Promise<State> {
  const s: State = { version: VERSION, actor: 'dana', items: structuredClone(SEED_ITEMS), log: [], scheduled: [], reported: [], closed: [], uncertain: [], hidden: {} };
  const daysAgo = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
  const hist: Array<[number, string, string, string, string, string, string]> = [
    [21, 'dana', 'Approve region', 'se-stark', 'SE Stark Street', 'Proposed', 'Corridor of Montavilla; 13 eligible storefronts'],
    [18, 'lee', 'Approve claim', 'storied-vintage', 'Storied Vintage', 'Unclaimed', 'Phone code to the listed number'],
    [15, 'sam', 'Approve claim', 'eds-house-of-gems', "Ed's House of Gems", 'Unclaimed', 'Postcard code returned'],
    [12, 'dana', 'Approve claim', 'namaste-indian-bazaar', 'Namaste Indian Bazaar', 'Unclaimed', 'Vouch from the district business association'],
    [8, 'priya', 'Approve collection', 'fix-it', 'Collection: Fix it yourself', 'Draft', 'Seasonal theme for Hazelwood'],
  ];
  for (const [d, who, action, target, targetName, before, reason] of hist) {
    const a = ADMINS.find((x) => x.id === who)!;
    await append(s, { at: daysAgo(d), actor: a.id, actorName: a.name, role: a.role, region: a.regionLabel, action, target, targetName, before, after: action.includes('claim') ? 'Claimed' : 'Approved', reason, kind: 'action' });
  }
  save(s);
  return s;
}

// ---- Checks ---------------------------------------------------------------------------
const km = (a: ShopLite, b: ShopLite) => Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * 111;
export const competes = (a: ShopLite, b: ShopLite) => a.slug !== b.slug && a.chip === b.chip && (a.hoodSlug === b.hoodSlug || km(a, b) <= 1.6);
// Regions (decision 0010): Portland, a section or a neighborhood. Pages using these checks pass in which
// neighborhoods each section holds (setSections), since this file doesn't load the place data itself.
let SECTION_HOODS: Record<string, string[]> = {};
let SECTION_NAMES: Record<string, string> = {};
export function setSections(sections: { slug: string; name: string; hoods: string[] }[]) {
  SECTION_HOODS = Object.fromEntries(sections.map((x) => [x.slug, x.hoods]));
  SECTION_NAMES = Object.fromEntries(sections.map((x) => [x.slug, x.name]));
}
// The neighborhoods an admin's region holds; null means all of Portland.
export const regionHoods = (a: Admin): string[] | null => (a.region === 'portland' ? null : SECTION_HOODS[a.region] ?? [a.region]);
export const coversHoods = (a: Admin, hoods: string[]) => { const r = regionHoods(a); return !r || hoods.every((h) => r.includes(h)); };
const covers = (a: Admin, shop: ShopLite) => coversHoods(a, [shop.hoodSlug]);

export interface Check { ok: boolean; reason?: string; rule?: 'role' | 'own-shop' }
export function check(admin: Admin, action: ActionId, shop: ShopLite, shops: ShopLite[]): Check {
  const def = ACTIONS[action];
  if (!def.roles.includes(admin.role)) return { ok: false, rule: 'role', reason: `${admin.role}s can't ${def.label.toLowerCase()}. That needs a ${def.roles.filter((r) => r !== 'Steward').join(' or ').toLowerCase()}.` };
  for (const af of admin.affiliations.filter((f) => f.kind === 'shop')) {
    if (af.slug === shop.slug) return { ok: false, rule: 'own-shop', reason: `${admin.name} is affiliated with ${shop.name} (${af.relationship.toLowerCase()}). Admins manage their own shop through the owner tools, like any other owner.` };
  }
  return { ok: true };
}

// Not a block: a heads-up when the shop is nearby and in the same category as one the admin is affiliated with.
// It's shown before confirming, offers Recuse, and flags the log entry so patterns are easy to spot later.
export function headsUp(admin: Admin, shop: ShopLite, shops: ShopLite[]): string | null {
  for (const af of admin.affiliations.filter((f) => f.kind === 'shop')) {
    const own = shops.find((x) => x.slug === af.slug);
    if (own && competes(own, shop)) return `You're affiliated with ${own.name} (${af.relationship.toLowerCase()}), a ${shop.chipLabel.toLowerCase()} shop ${own.hoodSlug === shop.hoodSlug ? `also in ${shop.hood}` : 'nearby'}. You can go ahead; this entry will be flagged in the log. Or recuse and pass it to another admin.`;
  }
  return null;
}

// Soft flag: acting outside your home area is allowed, and noted in the log.
export const outsideHome = (a: Admin, hoods: string[]) => (coversHoods(a, hoods) ? undefined : `Outside home area (${a.regionLabel})`);
const flags = (...f: (string | null | undefined)[]) => f.filter(Boolean).join(' · ') || undefined;

// Who an item goes to: an allowed, unconflicted admin whose home area covers it, smallest area first;
// failing that, anyone allowed.
export function routeTo(action: ActionId, shop: ShopLite, shops: ShopLite[], exclude: string[]): Admin | null {
  const size = (a: Admin) => (coversHoods(a, [shop.hoodSlug]) ? 0 : 1e6) + (regionHoods(a)?.length ?? 1e5);
  return ADMINS.filter((a) => !exclude.includes(a.id) && check(a, action, shop, shops).ok).sort((a, b) => size(a) - size(b))[0] ?? null;
}
export const homeAdmin = (shop: ShopLite, shops: ShopLite[], action: ActionId) => routeTo(action, shop, shops, []);

// ---- Acting ---------------------------------------------------------------------------
export type Outcome =
  | { type: 'done'; message: string }
  | { type: 'pending'; message: string }
  | { type: 'blocked'; message: string; routedTo: Admin | null; rule?: Check['rule'] };

export async function act(s: State, itemId: string, action: ActionId, reason: string, shops: ShopLite[]): Promise<Outcome> {
  const item = s.items.find((i) => i.id === itemId)!;
  const shop = shops.find((x) => x.slug === item.slug)!;
  const admin = ADMINS.find((a) => a.id === s.actor)!;
  const def = ACTIONS[action];
  const base = { at: new Date().toISOString(), actor: admin.id, actorName: admin.name, role: admin.role, region: admin.regionLabel, action: def.label, target: shop.slug, targetName: shop.name, before: item.title, reason };

  const c = check(admin, action, shop, shops);
  if (!c.ok) {
    const to = routeTo(action, shop, shops, [admin.id]);
    await append(s, { ...base, after: 'Blocked', kind: 'blocked', reason: c.reason! });
    if (to) {
      item.routedTo = to.id;
      await append(s, { ...base, actor: 'system', actorName: 'System', role: 'System', region: '', action: 'Route', after: `Routed to ${to.name}`, kind: 'routed', reason: `Check: ${c.rule === 'own-shop' ? 'own shop' : c.rule}` });
    }
    save(s);
    return { type: 'blocked', message: c.reason!, routedTo: to, rule: c.rule };
  }

  const flag = flags(headsUp(admin, shop, shops) ? 'Nearby same-category shop' : null, outsideHome(admin, [shop.hoodSlug]));
  if (def.drastic) {
    const effectiveAt = new Date(Date.now() + WAIT_DAYS * 864e5).toISOString();
    s.scheduled.push({ id: `${itemId}-${Date.now()}`, itemId, slug: shop.slug, action, by: admin.id, byName: admin.name, reason, at: base.at, effectiveAt });
    item.status = 'scheduled';
    if (action === 'mark-closed') { if (!s.reported.includes(shop.slug)) s.reported.push(shop.slug); s.uncertain = s.uncertain.filter((x) => x !== shop.slug); }
    await append(s, { ...base, after: `Scheduled: ${def.after}, ${fmtDate(effectiveAt)} unless countered`, kind: 'scheduled', flag });
    await append(s, { ...base, actor: 'system', actorName: 'System', role: 'System', region: '', action: 'Notify owner', after: 'Notice sent', kind: 'notice',
      reason: `Owner told by email and on their page: "${def.label}" takes effect ${fmtDate(effectiveAt)} unless they respond${action === 'mark-closed' ? '. The shop shows as "Reported permanently closed" meanwhile, and shoppers can say it\'s wrong.' : '.'}` });
    save(s);
    return { type: 'pending', message: `Scheduled. "${def.label}" takes effect ${fmtDate(effectiveAt)} unless the owner${action === 'mark-closed' ? ' or a shopper' : ''} counters. The owner has been notified.` };
  }

  item.status = 'done'; item.outcome = def.after;
  if (action === 'confirm-open') s.uncertain = s.uncertain.filter((x) => x !== shop.slug);
  await append(s, { ...base, after: def.after, kind: 'action', flag });
  save(s);
  return { type: 'done', message: `${def.after}. Logged${flag ? ` (flagged: ${flag})` : ''}.` };
}
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

// A counter stops a scheduled action and puts it back in the queue with the note. Owners can counter any
// scheduled action; shoppers can counter a closure. A countered closure leaves the shop "uncertain".
export async function counter(s: State, scheduledId: string, who: 'owner' | 'shopper', note: string, shops: ShopLite[]) {
  const sc = s.scheduled.find((x) => x.id === scheduledId);
  if (!sc) return;
  const item = s.items.find((i) => i.id === sc.itemId)!;
  const shop = shops.find((x) => x.slug === sc.slug)!;
  s.scheduled = s.scheduled.filter((x) => x !== sc);
  reopen(s, item, sc.action, who, note);
  await append(s, { at: new Date().toISOString(), actor: who, actorName: who === 'owner' ? 'Shop owner' : 'A shopper', role: who === 'owner' ? 'Owner' : 'System', region: '',
    action: `Counter: ${ACTIONS[sc.action].label}`, target: shop.slug, targetName: shop.name, before: 'Scheduled', after: sc.action === 'mark-closed' ? 'Back in queue · shop shows "Call ahead"' : 'Back in queue', reason: note, kind: 'countered' });
  save(s);
}
function reopen(s: State, item: Item, action: ActionId, who: 'owner' | 'shopper', note: string) {
  item.status = 'open'; item.outcome = undefined; item.ageDays = 0; item.kind = 'countered';
  item.title = `Countered by ${who === 'owner' ? 'the owner' : 'a shopper'}: ${ACTIONS[action].label.toLowerCase()}`;
  item.detail = `"${note}" ${item.detail}`;
  if (action === 'mark-closed') {
    s.reported = s.reported.filter((x) => x !== item.slug); s.closed = s.closed.filter((x) => x !== item.slug);
    if (!s.uncertain.includes(item.slug)) s.uncertain.push(item.slug);
    item.actions = ['confirm-open', 'mark-closed', 'send-to-owner'];
  }
}

// A shopper says a closure is wrong, from the shop page: counters a scheduled closure, or reopens one
// that already took effect.
export async function shopperCounter(slug: string, note: string, shops: ShopLite[]) {
  const s = load() ?? (await seed());
  const sc = s.scheduled.find((x) => x.slug === slug && x.action === 'mark-closed');
  if (sc) return counter(s, sc.id, 'shopper', note, shops);
  if (!s.closed.includes(slug)) return;
  const shop = shops.find((x) => x.slug === slug)!;
  const item: Item = { id: `reopen-${slug}-${Date.now()}`, kind: 'countered', slug, title: '', detail: 'It had been marked permanently closed.', ageDays: 0, actions: [], status: 'open' };
  s.items.unshift(item);
  reopen(s, item, 'mark-closed', 'shopper', note);
  await append(s, { at: new Date().toISOString(), actor: 'shopper', actorName: 'A shopper', role: 'System', region: '', action: 'Counter: closed', target: slug, targetName: shop.name, before: 'Closed', after: 'Back in queue · shop shows "Call ahead"', reason: note, kind: 'countered' });
  save(s);
}

// The admin who scheduled it (or any admin) can withdraw a scheduled action.
export async function withdraw(s: State, scheduledId: string, reason: string, shops: ShopLite[]) {
  const sc = s.scheduled.find((x) => x.id === scheduledId)!;
  const item = s.items.find((i) => i.id === sc.itemId)!;
  const admin = ADMINS.find((a) => a.id === s.actor)!;
  const shop = shops.find((x) => x.slug === sc.slug)!;
  s.scheduled = s.scheduled.filter((x) => x !== sc);
  item.status = 'open';
  if (sc.action === 'mark-closed') s.reported = s.reported.filter((x) => x !== sc.slug);
  await append(s, { at: new Date().toISOString(), actor: admin.id, actorName: admin.name, role: admin.role, region: admin.regionLabel, action: `Withdraw: ${ACTIONS[sc.action].label}`, target: shop.slug, targetName: shop.name, before: 'Scheduled', after: 'Back in queue', reason, kind: 'withdrawn' });
  save(s);
}

// Prototype only: let the waiting period pass with no counter, so the action takes effect.
export async function takeEffect(s: State, scheduledId: string, shops: ShopLite[]) {
  const sc = s.scheduled.find((x) => x.id === scheduledId)!;
  const item = s.items.find((i) => i.id === sc.itemId)!;
  const shop = shops.find((x) => x.slug === sc.slug)!;
  s.scheduled = s.scheduled.filter((x) => x !== sc);
  item.status = 'done'; item.outcome = ACTIONS[sc.action].after;
  if (sc.action === 'mark-closed') { s.reported = s.reported.filter((x) => x !== sc.slug); if (!s.closed.includes(sc.slug)) s.closed.push(sc.slug); }
  if (sc.action === 'hide-listing') s.hidden[sc.slug] = 'hidden';
  if (sc.action === 'reject-eligibility') s.hidden[sc.slug] = 'not-fit';
  await append(s, { at: new Date().toISOString(), actor: 'system', actorName: 'System', role: 'System', region: '', action: `Took effect: ${ACTIONS[sc.action].label}`, target: shop.slug, targetName: shop.name, before: 'Scheduled', after: ACTIONS[sc.action].after, reason: `No counter in ${WAIT_DAYS} days (requested by ${sc.byName}: "${sc.reason}")`, kind: 'took-effect' });
  save(s);
}

export async function recuse(s: State, itemId: string, shops: ShopLite[]) {
  const item = s.items.find((i) => i.id === itemId)!;
  const shop = shops.find((x) => x.slug === item.slug)!;
  const admin = ADMINS.find((a) => a.id === s.actor)!;
  const to = routeTo(item.actions[0], shop, shops, [admin.id]);
  item.routedTo = to?.id;
  await append(s, { at: new Date().toISOString(), actor: admin.id, actorName: admin.name, role: admin.role, region: admin.regionLabel, action: 'Recuse', target: shop.slug, targetName: shop.name, before: item.title, after: to ? `Routed to ${to.name}` : 'Unassigned', reason: 'Recused by choice', kind: 'recused' });
  save(s);
  return to;
}

// Prototype only: edit an old entry directly, the way someone with database access might,
// to show that the hash chain catches it.
export function tamper(s: State) {
  const e = s.log[1] ?? s.log[0];
  if (e) { e.reason = `${e.reason} (quietly edited)`; save(s); }
}

export function publicSummary(log: LogEntry[]) {
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = log.filter((e) => e.at.startsWith(month));
  const counts = new Map<string, number>();
  for (const e of thisMonth) if (e.kind === 'action' || e.kind === 'took-effect') counts.set(e.action.replace('Took effect: ', ''), (counts.get(e.action.replace('Took effect: ', '')) ?? 0) + 1);
  return {
    month,
    counts: [...counts].sort((a, b) => b[1] - a[1]),
    blocked: thisMonth.filter((e) => e.kind === 'blocked').length,
    flagged: thisMonth.filter((e) => e.flag).length,
    routed: thisMonth.filter((e) => e.kind === 'routed' || e.kind === 'recused').length,
    scheduled: thisMonth.filter((e) => e.kind === 'scheduled').length,
    countered: thisMonth.filter((e) => e.kind === 'countered').length,
    tookEffect: thisMonth.filter((e) => e.kind === 'took-effect').length,
  };
}

// An owner changed their shop's primary category in the storefront builder. It changes which shops
// count as competitors in conflict checks, so it's written to the log where admins (and the owner) can see it.
export async function logOwnerCategoryChange(slug: string, shopName: string, before: string, after: string) {
  const s = load() ?? (await seed());
  await append(s, {
    at: new Date().toISOString(), actor: 'owner', actorName: 'Shop owner', role: 'Owner', region: '',
    action: 'Change primary category', target: slug, targetName: shopName, before, after,
    reason: 'Updated in the storefront builder; used for awnings, collections, "shops like this" and admin heads-ups', kind: 'action',
  });
  save(s);
}

// ---- Content edits (featured streets, collections, shop fixes, intro text) -------------------
// Content that can't be generated is edited on the admin page's Content tab. Each edit goes through
// contentCheck(), then into the same append-only log as queue actions.
export interface ContentCheck { ok: boolean; propose?: boolean; reason?: string; flag?: string }

// hoods: the neighborhoods the content touches. ownShops: shops it would feature or change.
export function contentCheck(admin: Admin, hoods: string[], ownShops: string[] = []): ContentCheck {
  const mine = admin.affiliations.filter((f) => f.kind === 'shop' && ownShops.includes(f.slug!)).map((f) => f.name);
  const flag = flags(mine.length ? `Includes own shop (${mine.join(', ')})` : null, outsideHome(admin, [...new Set(hoods)]));
  if (admin.role === 'Steward') return { ok: true, propose: true, flag, reason: 'Stewards propose; a moderator or region admin approves.' };
  return { ok: true, flag };
}

export async function logContent(s: State, e: { action: string; target: string; targetName: string; before: string; after: string; reason: string; kind?: LogEntry['kind']; flag?: string }) {
  const a = ADMINS.find((x) => x.id === s.actor)!;
  await append(s, { at: new Date().toISOString(), actor: a.id, actorName: a.name, role: a.role, region: a.regionLabel, kind: 'action', ...e });
  save(s);
}

// An owner changed their shop's status on the Shop status page (closing, temporarily closed, moved, or
// open again). It applies right away; the log lets admins and the public summary see it.
export async function logOwnerStatus(slug: string, shopName: string, before: string, after: string, note: string) {
  const s = load() ?? (await seed());
  await append(s, { at: new Date().toISOString(), actor: 'owner', actorName: 'Shop owner', role: 'Owner', region: '', action: 'Change shop status', target: slug, targetName: shopName, before, after, reason: note || 'Set by the owner', kind: 'action' });
  save(s);
}

// Shop fixes that remove a listing (hide it, or "not a fit") are drastic: they go through act() as a new
// queue item, so they're scheduled, the owner is notified, and they can be countered (decision 0011).
export async function scheduleShopFix(s: State, slug: string, action: 'hide-listing' | 'reject-eligibility', reason: string, shops: ShopLite[]) {
  const item: Item = { id: `fix-${action}-${slug}-${Date.now()}`, kind: 'fix', slug, title: action === 'hide-listing' ? 'Hide from listings (from Shop fixes)' : 'Not a fit (from Shop fixes)', detail: `Requested from the Content tab: "${reason}"`, ageDays: 0, actions: [action], status: 'open' };
  s.items.unshift(item);
  return act(s, item.id, action, reason, shops);
}
// Prototype: restore a hidden listing (an admin's own undo; logged).
export async function unhideShop(s: State, slug: string, shopName: string, reason: string) {
  const was = s.hidden[slug];
  delete s.hidden[slug];
  await logContent(s, { action: 'Restore listing', target: slug, targetName: shopName, before: was === 'not-fit' ? 'Not a fit' : 'Hidden', after: 'Listed', reason });
}

