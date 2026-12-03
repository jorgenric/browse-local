// Simulated accounts and sign-in (prototype only). The architecture's login is an emailed magic link, with no
// passwords, and one account can be a shopper, an owner and an admin at once. Here the "email" is shown on
// screen and everything is saved in this browser; the real service builds this on the server (TODO: T-25).
// Shoppers never need an account to browse.

import { claimFor, loadTeam } from './claims';
import { loadAdded } from './added-shops';

export interface Account { email: string; name: string; createdAt: number }
export interface Session { email: string; signedInAt: number }

// Sample accounts to sign in as quickly in demos: a shopper, the owners of the three sample shops, and the sample
// admins (whose emails match the admin roster in admin.ts). Sam is both a moderator and BoneJax's owner.
export const SAMPLE_ACCOUNTS: { email: string; name: string; note: string }[] = [
  { email: 'pat@example.com', name: 'Pat Lin', note: 'Shopper, no shop' },
  { email: 'maria@storiedvintage.example', name: 'Maria Okafor', note: 'Owner of Storied Vintage' },
  { email: 'ed@edshouseofgems.example', name: 'Ed Brandt', note: "Owner of Ed's House of Gems" },
  { email: 'kavya@namastebazaar.example', name: 'Kavya Rao', note: 'Owner of Namaste Indian Bazaar' },
  { email: 'glen@parkrosehardware.example', name: 'Glen Moreau', note: 'Owner of Parkrose Hardware' },
  { email: 'sam@admins.example', name: 'Sam Reyes', note: 'Moderator, and co-owner of BoneJax' },
  { email: 'dana@admins.example', name: 'Dana Ortiz', note: 'Region admin' },
  { email: 'priya@admins.example', name: 'Priya Natarajan', note: 'Steward' },
  { email: 'lee@admins.example', name: 'Lee Kim', note: 'Moderator' },
  { email: 'tomas@admins.example', name: 'Tomás Vega', note: 'Moderator, East Portland' },
  { email: 'alex@admins.example', name: 'Alex Moreno', note: 'Super admin (second factor at sign-in)' },
  { email: 'jo@admins.example', name: 'Jo Park', note: 'Super admin (second factor at sign-in)' },
];
// Owners of the sample "claimed" shops, which were claimed before this prototype's claim flow existed.
export const SAMPLE_OWNERS: Record<string, string> = {
  'storied-vintage': 'maria@storiedvintage.example',
  'eds-house-of-gems': 'ed@edshouseofgems.example',
  'namaste-indian-bazaar': 'kavya@namastebazaar.example',
  'parkrose-hardware': 'glen@parkrosehardware.example',
  bonejax: 'sam@admins.example',
};

const read = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const norm = (e: string) => e.trim().toLowerCase();
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export const loadAccounts = (): Account[] => read('ww:accounts', []);
export const currentSession = (): Session | null => read('ww:session', null);
export const currentEmail = (): string | null => currentSession()?.email ?? null;
export function currentAccount(): Account | null {
  const e = currentEmail(); if (!e) return null;
  return loadAccounts().find((a) => a.email === e) ?? { email: e, name: SAMPLE_ACCOUNTS.find((x) => x.email === e)?.name ?? e.split('@')[0], createdAt: Date.now() };
}

// Step 1: "send" a magic link. It's good for 15 minutes and works once. Prototype: returned so the page can show it.
export interface PendingLink { email: string; token: string; expiresAt: number; next: string }
export function sendLink(email: string, next = '/'): PendingLink {
  const link: PendingLink = { email: norm(email), token: Math.random().toString(36).slice(2, 10), expiresAt: Date.now() + 15 * 60_000, next };
  write('ww:pending-link', link);
  return link;
}
// Step 2: open the link. Creates the account the first time; no passwords.
export function useLink(token: string): { ok: true; next: string } | { ok: false; message: string } {
  const p = read<PendingLink | null>('ww:pending-link', null);
  if (!p || p.token !== token) return { ok: false, message: 'That sign-in link has already been used or replaced by a newer one.' };
  if (Date.now() > p.expiresAt) return { ok: false, message: 'That sign-in link has expired. Send yourself a new one.' };
  write('ww:pending-link', null);
  const accounts = loadAccounts();
  if (!accounts.some((a) => a.email === p.email)) accounts.push({ email: p.email, name: SAMPLE_ACCOUNTS.find((x) => x.email === p.email)?.name ?? p.email.split('@')[0], createdAt: Date.now() });
  write('ww:accounts', accounts);
  write('ww:session', { email: p.email, signedInAt: Date.now() });
  return { ok: true, next: p.next };
}
export function signOut() { write('ww:session', null); }
export const signInUrl = (next: string) => `/signin/?next=${encodeURIComponent(next)}`;

// Which shops an account runs: sample owners, claims it verified, shops it added, and shops it edits.
export type ShopRole = 'owner' | 'editor' | null;
export function roleFor(slug: string, email = currentEmail()): ShopRole {
  if (!email) return null;
  // A verified claim decides ownership, including after a change of hands; otherwise the sample owner.
  const c = claimFor(slug);
  if (c?.status === 'verified' && c.account) { if (c.account === email) return 'owner'; }
  else if (SAMPLE_OWNERS[slug] === email) return 'owner';
  if (loadAdded().some((x) => x.slug === slug && x.owner === email)) return 'owner';
  if (loadTeam(slug).editors.some((x) => x.email === email)) return 'editor';
  return null;
}
export function shopsFor(email = currentEmail()): { slug: string; name: string; role: ShopRole }[] {
  if (!email) return [];
  const out = new Map<string, { slug: string; name: string; role: ShopRole }>();
  for (const [slug, e] of Object.entries(SAMPLE_OWNERS)) if (e === email && roleFor(slug, email) === 'owner') out.set(slug, { slug, name: slug.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()), role: 'owner' });
  try { for (const c of Object.values(JSON.parse(localStorage.getItem('ww:claims') || '{}')) as any[]) if (c.account === email && c.status === 'verified') out.set(c.slug, { slug: c.slug, name: c.name, role: 'owner' }); } catch {}
  for (const a of loadAdded()) if (a.owner === email) out.set(a.slug, { slug: a.slug, name: a.name, role: 'owner' });
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (!k.startsWith('ww:team:')) continue; const slug = k.slice(8); if (loadTeam(slug).editors.some((x) => x.email === email) && !out.has(slug)) out.set(slug, { slug, name: slug.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()), role: 'editor' }); } } catch {}
  return [...out.values()];
}
