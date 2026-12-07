// Claims (decision 0024, docs/architecture/claim-flow.md). Prototype: saved in this browser, and codes are
// shown on screen instead of being sent. A verified claim goes live right away; an admin confirms the shop's
// independence afterward. Postcards, and a registry check with a video call, are arranged on request.

export type ClaimMethod = 'phone' | 'email' | 'vouch' | 'steward' | 'postcard' | 'registry';
export type ClaimIntent = 'new' | 'transfer' | 'dispute';

export interface Claim {
  slug: string; name: string;
  account?: string;            // the signed-in account making the claim; it becomes the owner
  intent: ClaimIntent;
  method: ClaimMethod;
  to?: string;                 // where the code went: the phone number, or the email address
  code: string; attempts: number; sentAt: number;
  status: 'awaiting' | 'verified' | 'failed' | 'waiting-transfer' | 'disputed';
  failedMethods: ClaimMethod[]; // after five wrong codes, the next try uses a different method
  terms: string;               // the terms of use version agreed to (T-23)
  fitUnsure: boolean;          // "Not sure we fit": an admin rules on eligibility before the page is published
  startedAt: number; verifiedAt?: number;
  transferEndsAt?: number;     // a change of hands: the previous owner has 14 days to object
}

export const TERMS_VERSION = '1.0';
// The terms in force (T-23): the latest governance update in the admin state, or the default version.
export function currentTerms(): { version: string; summary: string; material: boolean; at?: string } {
  try { const t = JSON.parse(localStorage.getItem('ww:admin') || 'null')?.terms; if (t?.version) return t; } catch {}
  return { version: TERMS_VERSION, summary: '', material: false };
}
// Which version each account agreed to (adding or claiming a shop, or agreeing again after a change).
const agreed = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem('ww:terms-agreed') || '{}'); } catch { return {}; } };
export function recordTermsAgreed(email: string, version = currentTerms().version) { const a = agreed(); a[email] = version; try { localStorage.setItem('ww:terms-agreed', JSON.stringify(a)); } catch {} }
// An owner needs to agree again only after a change that matters; owners who never agreed in this browser are
// assumed to have agreed to the default version when they claimed.
export function needsTermsAgreement(email: string | null): boolean {
  if (!email) return false;
  const t = currentTerms();
  if (!t.material) return false;
  return (agreed()[email] ?? TERMS_VERSION) !== t.version;
}
export const MAX_ATTEMPTS = 5;
export const TRANSFER_DAYS = 14;
export const METHOD_LABEL: Record<ClaimMethod, string> = {
  phone: 'a code by phone or text', email: 'a code by email at your website', vouch: 'a vouch from your business association or market organizer',
  steward: 'a neighborhood steward in person', postcard: 'a code by postcard', registry: 'a business registry check and video call',
};

const KEY = 'ww:claims';
const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const loadClaims = (): Record<string, Claim> => read(KEY, {});
export const claimFor = (slug: string): Claim | undefined => loadClaims()[slug];
export function saveClaim(c: Claim) { const all = loadClaims(); all[c.slug] = c; write(KEY, all); }
export const newCode = () => String(Math.floor(100000 + Math.random() * 900000));
const digits = (s: string) => s.replace(/\D/g, '');

// Methods a shop can use right away: phone and email only when the shop's own number or domain is on record.
const PLATFORM = /(facebook|instagram|linktr\.ee|square\.site|etsy|wixsite|godaddysites|business\.site|yelp|weebly|myshopify|blogspot|wordpress\.com|sites\.google|tiktok|carrd\.co|bigcartel)/i;
export const ownDomain = (website?: string | null) => {
  if (!website) return null;
  try { const h = new URL(/^https?:\/\//.test(website) ? website : `https://${website}`).hostname.replace(/^www\./, ''); return PLATFORM.test(h) ? null : h; } catch { return null; }
};
export function methodsFor(shop: { phone?: string | null; website?: string | null }): ClaimMethod[] {
  return [shop.phone ? 'phone' : null, ownDomain(shop.website) ? 'email' : null, 'vouch', 'steward'].filter(Boolean) as ClaimMethod[];
}

export function startClaim(c: Omit<Claim, 'code' | 'attempts' | 'sentAt' | 'status' | 'failedMethods' | 'startedAt'> & { failedMethods?: ClaimMethod[] }): Claim {
  const claim: Claim = { ...c, code: newCode(), attempts: 0, sentAt: Date.now(), status: 'awaiting', failedMethods: c.failedMethods ?? [], startedAt: Date.now() };
  saveClaim(claim);
  return claim;
}
// Checks a code. On success a new claim is verified; a transfer starts its 14-day wait; a dispute goes to admins.
export function checkCode(slug: string, typed: string): { ok: true; claim: Claim } | { ok: false; left: number; claim?: Claim } {
  const c = claimFor(slug);
  if (!c || c.status !== 'awaiting') return { ok: false, left: 0, claim: c };
  if (digits(typed) !== c.code) {
    c.attempts++;
    if (c.attempts >= MAX_ATTEMPTS) { c.status = 'failed'; c.failedMethods = [...new Set([...c.failedMethods, c.method])]; }
    saveClaim(c);
    return { ok: false, left: Math.max(0, MAX_ATTEMPTS - c.attempts), claim: c };
  }
  c.verifiedAt = Date.now();
  if (c.intent === 'transfer') { c.status = 'waiting-transfer'; c.transferEndsAt = Date.now() + TRANSFER_DAYS * 864e5; }
  else if (c.intent === 'dispute') c.status = 'disputed';
  else c.status = 'verified';
  saveClaim(c);
  return { ok: true, claim: c };
}
// An admin ruled that a shop whose owner was unsure it fits does fit: the owner can publish.
export function markEligible(slug: string) { const c = claimFor(slug); if (c) { c.fitUnsure = false; saveClaim(c); } }
// Prototype: let the 14 days pass with no objection, so the transfer completes.
export function completeTransfer(slug: string) { const c = claimFor(slug); if (c?.status === 'waiting-transfer') { c.status = 'verified'; c.transferEndsAt = Date.now(); saveClaim(c); } return c; }

// ---- Alternate verification ("Request another way") ------------------------------------------
export interface AltRequest { id: string; slug: string; name: string; reason: string; contact: string; at: number; status: 'open' | 'arranged' | 'dismissed'; arranged?: 'postcard' | 'registry' | 'visit'; by?: string }
const ALT = 'ww:alt-requests';
export const loadAltRequests = (): AltRequest[] => read(ALT, []);
export function addAltRequest(r: Omit<AltRequest, 'id' | 'at' | 'status'>) { const x: AltRequest = { ...r, id: `${r.slug}-${Date.now()}`, at: Date.now(), status: 'open' }; write(ALT, [...loadAltRequests(), x]); return x; }
export function arrangeAlt(id: string, how: AltRequest['arranged'] | 'dismiss', by: string) {
  const list = loadAltRequests(); const r = list.find((x) => x.id === id); if (!r) return;
  if (how === 'dismiss') r.status = 'dismissed'; else { r.status = 'arranged'; r.arranged = how; r.by = by; }
  write(ALT, list);
  // The owner's claim switches to the arranged method, with a fresh code (it arrives by postcard or from the steward).
  const c = claimFor(r.slug);
  if (c && how !== 'dismiss') { c.method = how === 'visit' ? 'steward' : how; c.code = newCode(); c.attempts = 0; c.status = 'awaiting'; c.sentAt = Date.now(); c.to = undefined; saveClaim(c); }
}

// ---- Owners and editors (claim-flow.md) ----------------------------------------------------------
export interface Team { primary: string; editors: { email: string; invitedAt: number }[] }
export const MAX_EDITORS = 5;
const teamKey = (slug: string) => `ww:team:${slug}`;
export const loadTeam = (slug: string): Team => read(teamKey(slug), { primary: 'you', editors: [] });
export const saveTeam = (slug: string, t: Team) => write(teamKey(slug), t);
