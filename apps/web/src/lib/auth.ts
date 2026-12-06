// Sign-in by emailed one-time link (decisions 0026 and 0036, B-28). No passwords; shoppers never need an account. Links
// and sessions are random tokens stored only as hashes. Links work once, for 15 minutes; sessions last 30 days. Super
// admins also enter an authenticator-app code before their session counts.
import { adminRoles, sessions, signInLinks, users } from '@browse-local/db';
import { verifyTotp } from '@browse-local/rules';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import type { AstroCookies } from 'astro';
import { getDb } from './db.ts';
import { decryptSecret, encryptSecret } from '@browse-local/db';
import { looksLikeRecoveryCode, useRecoveryCode } from '@browse-local/db';

export const SESSION_COOKIE = 'bl_session';
const LINK_MINUTES = 15;
const SESSION_DAYS = 30;

const newToken = () => randomBytes(32).toString('base64url');
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const validEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200;
/** Only same-site paths are allowed as the page to return to. */
export const safeNext = (next: string | null | undefined) =>
  next && next.startsWith('/') && !next.startsWith('//') ? next : '/';

export async function createSignInLink(email: string, next: string): Promise<string> {
  const db = getDb();
  if (!db) throw new Error('no database');
  const token = newToken();
  await db.insert(signInLinks).values({
    tokenHash: tokenHash(token),
    email: normalizeEmail(email),
    next: safeNext(next),
    expiresAt: new Date(Date.now() + LINK_MINUTES * 60_000),
  });
  return token;
}

/** Uses a sign-in link once: creates the account the first time and starts a session. */
export async function useSignInLink(
  token: string,
): Promise<{ ok: true; sessionToken: string; next: string; needsSecondFactor: boolean } | { ok: false }> {
  const db = getDb();
  if (!db || !token) return { ok: false };
  const [link] = await db
    .update(signInLinks)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(signInLinks.tokenHash, tokenHash(token)),
        isNull(signInLinks.usedAt),
        gt(signInLinks.expiresAt, new Date()),
      ),
    )
    .returning();
  if (!link) return { ok: false };
  const [user] = await db
    .insert(users)
    .values({ email: link.email, lastSignInAt: new Date() })
    .onConflictDoUpdate({ target: users.email, set: { lastSignInAt: new Date() } })
    .returning();
  const sessionToken = newToken();
  await db.insert(sessions).values({
    tokenHash: tokenHash(sessionToken),
    userId: user!.id,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5),
  });
  return { ok: true, sessionToken, next: link.next, needsSecondFactor: await isSuperAdmin(user!.id) };
}

async function isSuperAdmin(userId: string): Promise<boolean> {
  const db = getDb()!;
  const rows = await db
    .select({ id: adminRoles.id })
    .from(adminRoles)
    .where(
      and(
        eq(adminRoles.userId, userId),
        eq(adminRoles.role, 'Super admin'),
        sql`(${adminRoles.endsAt} IS NULL OR ${adminRoles.endsAt} > now())`,
      ),
    );
  return rows.length > 0;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  superAdmin: boolean;
  /** False for a super admin who hasn't entered their code yet: their session doesn't count until they do. */
  complete: boolean;
  hasTotp: boolean;
}

export async function getSessionUser(cookies: AstroCookies): Promise<SessionUser | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  const db = getDb();
  if (!token || !db) return null;
  const [row] = await db
    .select({ user: users, secondFactorAt: sessions.secondFactorAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, tokenHash(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!row) return null;
  const superAdmin = await isSuperAdmin(row.user.id);
  return {
    id: row.user.id,
    email: row.user.email,
    name: row.user.name,
    superAdmin,
    complete: !superAdmin || !!row.secondFactorAt,
    hasTotp: !!row.user.totpSecret,
  };
}

export function setSessionCookie(cookies: AstroCookies, token: string, secure: boolean): void {
  cookies.set(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    secure,
    sameSite: 'lax',
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function signOut(cookies: AstroCookies): Promise<void> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  const db = getDb();
  if (token && db) await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash(token)));
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** A super admin's second factor: sets their secret the first time, then checks the code and marks the session. */
export async function completeSecondFactor(cookies: AstroCookies, code: string, newSecret?: string): Promise<boolean> {
  const db = getDb();
  const token = cookies.get(SESSION_COOKIE)?.value;
  const user = await getSessionUser(cookies);
  if (!db || !token || !user?.superAdmin) return false;
  const [row] = await db.select({ secret: users.totpSecret }).from(users).where(eq(users.id, user.id));
  // Stored encrypted (secrets.ts); one saved before encryption is re-saved encrypted once it's used.
  const stored = row?.secret ? decryptSecret(row.secret) : null;
  const secret = stored?.secret ?? newSecret;
  // A recovery code stands in for the app once (T-25), for an admin who has already set it up.
  const recovered = !!stored && looksLikeRecoveryCode(code) && (await useRecoveryCode(db, user.id, code));
  if (!recovered && (!secret || !(await verifyTotp(secret, code)))) return false;
  if (secret && (!stored || stored.legacy))
    await db
      .update(users)
      .set({ totpSecret: encryptSecret(secret) })
      .where(eq(users.id, user.id));
  await db
    .update(sessions)
    .set({ secondFactorAt: new Date() })
    .where(eq(sessions.tokenHash, tokenHash(token)));
  return true;
}
