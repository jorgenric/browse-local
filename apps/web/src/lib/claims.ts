// Claiming a shop's page (decision 0024, claim-flow.md, B-29). Codes go to the shop's own channels as they were on
// record before the claim: its phone, or an address at its website's own domain. A verified claim on an unclaimed page
// goes live at once; an admin confirms independence afterward. A claim on a claimed page is a change of hands (14 days,
// the current owner told) or a dispute (two admins decide). Every step that changes who can edit is logged.
import { addPendingOwner, appendLog, claims, hasOwnerPlace, shopMembers, shops, users } from '@browse-local/db';
import { and, eq, gt, inArray, sql } from 'drizzle-orm';
import { createHash, randomInt } from 'node:crypto';
import { t } from '../i18n/index.ts';
import { getDb } from './db.ts';
import { sendMail } from './mail.ts';
import { PROVIDER_CODE, checkPhoneCode, maskPhone, sendPhoneCode, type PhoneChannel } from './phone.ts';
import { getSettings } from './settings.ts';

export type CodeMethod = 'phone' | 'domain-email';
export type OtherMethod = 'vouch' | 'steward' | 'postcard' | 'registry';
export type Intent = 'new' | 'transfer' | 'dispute';

const PHONE_MINUTES = 15;
const EMAIL_DAYS = 7;
const MAX_ATTEMPTS = 5;
// Website hosts that aren't the shop's own domain: an address there proves nothing about the shop.
const PLATFORMS =
  /(^|\.)(facebook|instagram|etsy|square\.site|squareup|wixsite|weebly|godaddysites|shopify|myshopify|linktr\.ee|google|yelp|blogspot|wordpress\.com|tiktok|x|twitter)\./i;

const codeHash = (claimId: string, code: string) => createHash('sha256').update(`${claimId}:${code}`).digest('hex');
const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

/** The website's own domain, or null when there's none or it's a platform page. */
export function shopDomain(website: string | null): string | null {
  if (!website) return null;
  try {
    const host = new URL(website).hostname.replace(/^www\./, '');
    return PLATFORMS.test(`${host}.`) ? null : host;
  } catch {
    return null;
  }
}

export interface ClaimShop {
  id: string;
  slug: string;
  name: string;
  phone: string | null;
  website: string | null;
  pageStatus: 'stub' | 'claimed' | 'hidden';
}

export function methodsFor(shop: ClaimShop): { phone: string | null; domain: string | null } {
  return { phone: shop.phone ? maskPhone(shop.phone) : null, domain: shopDomain(shop.website) };
}

/**
 * A listed shop, or a shop its owner just added (still unconfirmed) when this account has a claim on it, so the owner
 * can enter their code.
 */
export async function loadClaimShop(slug: string, userId?: string): Promise<ClaimShop | null> {
  const db = getDb();
  if (!db) return null;
  if (userId) {
    const [added] = await db
      .select({
        id: shops.id,
        slug: shops.slug,
        name: shops.name,
        phone: shops.phone,
        website: shops.website,
        pageStatus: shops.pageStatus,
      })
      .from(shops)
      .innerJoin(claims, and(eq(claims.shopId, shops.id), eq(claims.userId, userId)))
      .where(and(eq(shops.slug, slug), eq(shops.source, 'owner'), eq(shops.reviewStatus, 'unconfirmed')))
      .limit(1);
    if (added) return added;
  }
  const [row] = await db
    .select({
      id: shops.id,
      slug: shops.slug,
      name: shops.name,
      phone: shops.phone,
      website: shops.website,
      pageStatus: shops.pageStatus,
    })
    .from(shops)
    .where(and(eq(shops.slug, slug), eq(shops.reviewStatus, 'listed')))
    .limit(1);
  return row ?? null;
}

export async function ownersOf(shopId: string) {
  const db = getDb()!;
  return db
    .select({ userId: shopMembers.userId, role: shopMembers.role, email: users.email })
    .from(shopMembers)
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.status, 'active')));
}

type StartResult =
  | { ok: true; claimId: string; target: string | null }
  | { ok: false; reason: 'limit' | 'method' | 'local-part' | 'full' };

/** Limits (claim-flow.md): three claims per account per shop in 30 days, and three open claims at once. */
async function withinLimits(userId: string, shopId: string): Promise<boolean> {
  const db = getDb()!;
  const since = new Date(Date.now() - 30 * 864e5);
  const [perShop] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(claims)
    .where(and(eq(claims.userId, userId), eq(claims.shopId, shopId), gt(claims.createdAt, since)));
  const [open] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(claims)
    .where(and(eq(claims.userId, userId), inArray(claims.status, ['awaiting'])));
  return (perShop?.n ?? 0) < 3 && (open?.n ?? 0) < 3;
}

export async function startClaim(
  user: { id: string; email: string },
  shop: ClaimShop,
  method: CodeMethod | OtherMethod,
  intent: Intent,
  localPart = '',
  channel: PhoneChannel = 'sms',
): Promise<StartResult> {
  const db = getDb()!;
  if (!(await withinLimits(user.id, shop.id))) return { ok: false, reason: 'limit' };
  // Up to three owners, counting pending ones (decision 0037).
  if (intent === 'transfer' && !(await hasOwnerPlace(getDb()!, shop.id))) return { ok: false, reason: 'full' };
  const { domain } = methodsFor(shop);
  let target: string | null = null;
  if (method === 'phone') {
    if (!shop.phone) return { ok: false, reason: 'method' };
    target = maskPhone(shop.phone);
  } else if (method === 'domain-email') {
    if (!domain) return { ok: false, reason: 'method' };
    if (!/^[a-z0-9._%+-]{1,64}$/i.test(localPart)) return { ok: false, reason: 'local-part' };
    target = `${localPart.toLowerCase()}@${domain}`;
  }
  const isCode = method === 'phone' || method === 'domain-email';
  const expires =
    method === 'phone'
      ? new Date(Date.now() + PHONE_MINUTES * 60_000)
      : method === 'domain-email'
        ? new Date(Date.now() + EMAIL_DAYS * 864e5)
        : null;
  const [claim] = await db
    .insert(claims)
    .values({ shopId: shop.id, userId: user.id, method, intent, status: 'awaiting', target, codeExpiresAt: expires })
    .returning();
  if (isCode) {
    const code = newCode();
    await db
      .update(claims)
      .set({ codeHash: codeHash(claim!.id, code) })
      .where(eq(claims.id, claim!.id));
    if (method === 'phone') {
      // With a provider (T-27), it makes and checks the code; ours is only used by the log and test drivers.
      const who = await sendPhoneCode(shop.phone!, {
        channel,
        text: t('claim.textCode', { code, shop: shop.name }),
        country: (await getSettings()).country,
      });
      if (who === 'provider') await db.update(claims).set({ codeHash: PROVIDER_CODE }).where(eq(claims.id, claim!.id));
    } else
      await sendMail({
        to: target!,
        subject: t('claim.mailSubject', { shop: shop.name }),
        text: t('claim.mailText', { code, shop: shop.name, email: user.email }),
      });
  }
  // The current owner always hears about a claim on their page.
  if (shop.pageStatus === 'claimed') {
    for (const o of await ownersOf(shop.id))
      await sendMail({
        to: o.email,
        subject: t('claim.ownerNoticeSubject', { shop: shop.name }),
        text: t('claim.ownerNoticeText', { shop: shop.name }),
      });
  }
  return { ok: true, claimId: claim!.id, target };
}

export type VerifyResult =
  | { ok: true; intent: Intent; pendingUntil?: Date; added?: boolean; listed?: boolean }
  | { ok: false; reason: 'code' | 'expired' | 'attempts' | 'missing' };

export async function verifyClaim(
  user: { id: string; email: string },
  claimId: string,
  code: string,
): Promise<VerifyResult> {
  const db = getDb()!;
  const [claim] = await db
    .select()
    .from(claims)
    .where(and(eq(claims.id, claimId), eq(claims.userId, user.id)));
  if (!claim || claim.status !== 'awaiting' || !claim.codeHash) return { ok: false, reason: 'missing' };
  if (claim.attempts >= MAX_ATTEMPTS) return { ok: false, reason: 'attempts' };
  if (claim.codeExpiresAt && claim.codeExpiresAt < new Date()) return { ok: false, reason: 'expired' };
  await db
    .update(claims)
    .set({ attempts: claim.attempts + 1 })
    .where(eq(claims.id, claim.id));
  const [shop] = await db.select().from(shops).where(eq(shops.id, claim.shopId));
  const right =
    claim.codeHash === PROVIDER_CODE
      ? !!shop?.phone && (await checkPhoneCode(shop.phone, code, (await getSettings()).country))
      : codeHash(claim.id, code.trim()) === claim.codeHash;
  if (!right) return { ok: false, reason: claim.attempts + 1 >= MAX_ATTEMPTS ? 'attempts' : 'code' };
  const method = claim.method === 'phone' ? 'phone code' : 'email at the website domain';
  return db.transaction(async (tx) => {
    if (claim.intent === 'new' && shop!.pageStatus !== 'claimed') {
      await tx.update(claims).set({ status: 'verified', verifiedAt: new Date() }).where(eq(claims.id, claim.id));
      await tx
        .insert(shopMembers)
        .values({ shopId: shop!.id, userId: user.id, role: 'owner', claimMethod: claim.method, verifiedBy: method })
        .onConflictDoUpdate({
          target: [shopMembers.shopId, shopMembers.userId],
          set: { role: 'owner', status: 'active', claimMethod: claim.method, verifiedBy: method },
        });
      // A shop its owner just added is listed now, unless they weren't sure it fits (decision 0013).
      const added = shop!.source === 'owner' && shop!.reviewStatus === 'unconfirmed';
      await tx
        .update(shops)
        .set({ pageStatus: 'claimed', ...(added && shop!.fit !== 'review' ? { reviewStatus: 'listed' as const } : {}) })
        .where(eq(shops.id, shop!.id));
      await appendLog(tx, {
        actorId: user.id,
        actorName: user.email,
        role: 'Owner',
        action: 'Claim verified',
        target: shop!.slug,
        targetName: shop!.name,
        before: 'Unclaimed',
        after: 'Claimed: independence to confirm',
        reason: `Verified by ${method}`,
      });
      return { ok: true, intent: 'new' as const, added, listed: added ? shop!.fit !== 'review' : true };
    }
    if (claim.intent === 'dispute') {
      await tx.update(claims).set({ status: 'disputed', verifiedAt: new Date() }).where(eq(claims.id, claim.id));
      await appendLog(tx, {
        actorId: user.id,
        actorName: user.email,
        role: 'Owner',
        action: 'Claim disputed',
        target: shop!.slug,
        targetName: shop!.name,
        before: 'Claimed',
        after: 'Locked: two admins decide',
        reason: `Verified by ${method}`,
      });
      return { ok: true, intent: 'dispute' as const };
    }
    // Decision 0037: someone verifying on a page that has owners joins as a pending owner for 14 days.
    await tx.update(claims).set({ status: 'verified', verifiedAt: new Date() }).where(eq(claims.id, claim.id));
    const pendingUntil = await addPendingOwner(tx, shop!.id, user, { method: claim.method, verifiedBy: method });
    return { ok: true, intent: 'transfer' as const, pendingUntil };
  });
}

/** Asking for another way to confirm (vouch, steward visit, postcard, registry check): goes to the admins' queue. */
export async function requestAnotherWay(
  user: { id: string; email: string },
  shop: ClaimShop,
  method: OtherMethod,
  intent: Intent,
): Promise<StartResult> {
  const r = await startClaim(user, shop, method, intent);
  if (r.ok) {
    const db = getDb()!;
    await db.transaction((tx) =>
      appendLog(tx, {
        actorId: user.id,
        actorName: user.email,
        role: 'Owner',
        action: 'Claim: another way requested',
        target: shop.slug,
        targetName: shop.name,
        after: `Waiting for ${method}`,
        reason: 'Asked on the claim page',
      }),
    );
  }
  return r;
}
