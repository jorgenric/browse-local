// Owner tools (B-31; decision 0012, claim-flow.md): store updates, shop status, and editors. The primary owner and up to
// five editors can post updates and set status; only the primary invites or removes editors. Status changes apply at
// once, except that closing for good waits for a code through a second channel. Changes to who can edit, and status
// changes, go in the admin log; affected pages are cleared from the CDN.
import { appendLog, claims, ownerUpdates, shopInvites, shopMembers, shops, users } from '@browse-local/db';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { t } from '../i18n/index.ts';
import { pagesFor, purge } from './cache.ts';
import { getDb } from './db.ts';
import { sendMail } from './mail.ts';
import { PROVIDER_CODE, checkPhoneCode, maskPhone, sendPhoneCode, type PhoneChannel } from './phone.ts';
import { getSettings } from './settings.ts';
import { clearPlacesCache, getPlaces } from './places.ts';
import { clearSearchIndex } from './search-index.ts';

export const MAX_EDITORS = 5;
export const UPDATE_TAGS = ['New stock', 'Event', 'Hours', 'Sale', 'Seasonal'] as const;
const INVITE_DAYS = 7;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export interface Member {
  userId: string;
  email: string;
  role: 'owner' | 'editor';
  shop: typeof shops.$inferSelect;
  /** A pending owner (decision 0037): they can draft in the builder, nothing more, until they join. */
  pending: boolean;
  /** Another owner has started removing them; they keep access meanwhile and can object. */
  removal: { until: Date | null; disputed: boolean } | null;
}

export async function memberOf(user: { id: string; email: string }, slug: string): Promise<Member | null> {
  const db = getDb();
  if (!db) return null;
  const [row] = await db
    .select({
      shop: shops,
      role: shopMembers.role,
      status: shopMembers.status,
      until: shopMembers.pendingUntil,
      kind: shopMembers.disputeKind,
    })
    .from(shopMembers)
    .innerJoin(shops, eq(shops.id, shopMembers.shopId))
    .where(and(eq(shops.slug, slug), eq(shopMembers.userId, user.id)))
    .limit(1);
  if (!row) return null;
  // Access by status (decision 0037): active owners and editors; owners being removed until it takes effect (or while
  // admins decide their objection); pending owners for drafting only. A newcomer someone objected to has no access.
  const removalDisputed = row.status === 'disputed' && row.kind === 'removal';
  const ok = row.status === 'active' || row.status === 'removal-pending' || row.status === 'pending' || removalDisputed;
  if (!ok) return null;
  return {
    userId: user.id,
    email: user.email,
    role: row.role,
    shop: row.shop,
    pending: row.status === 'pending',
    removal:
      row.status === 'removal-pending' || removalDisputed ? { until: row.until, disputed: removalDisputed } : null,
  };
}

/** Clear a shop's pages, and any other paths (such as a removed photo's), from the CDN and the local cache. */
export async function refresh(slug: string, extra: string[] = []) {
  const places = await getPlaces();
  await purge(
    [...(places ? pagesFor({ kind: 'shop', slug }, places) : []), ...extra],
    [clearPlacesCache, clearSearchIndex],
  );
}

// ---- Store updates ------------------------------------------------------------------------------------------------

export async function postUpdate(m: Member, text: string, tag: string): Promise<boolean> {
  const clean = text.trim();
  if (!clean || clean.length > 200) return false;
  const db = getDb()!;
  await db.insert(ownerUpdates).values({
    shopId: m.shop.id,
    text: clean,
    tag: (UPDATE_TAGS as readonly string[]).includes(tag) ? (tag as (typeof UPDATE_TAGS)[number]) : null,
  });
  await refresh(m.shop.slug);
  return true;
}

export async function removeUpdate(m: Member, id: string): Promise<void> {
  const db = getDb()!;
  await db
    .update(ownerUpdates)
    .set({ hidden: true })
    .where(and(eq(ownerUpdates.id, id), eq(ownerUpdates.shopId, m.shop.id)));
  await refresh(m.shop.slug);
}

export async function updatesFor(shopId: string) {
  return getDb()!
    .select()
    .from(ownerUpdates)
    .where(and(eq(ownerUpdates.shopId, shopId), eq(ownerUpdates.hidden, false)))
    .orderBy(desc(ownerUpdates.createdAt))
    .limit(10);
}

// ---- Editors ------------------------------------------------------------------------------------------------------

export async function teamOf(shopId: string) {
  const db = getDb()!;
  const members = await db
    .select({ userId: shopMembers.userId, role: shopMembers.role, email: users.email })
    .from(shopMembers)
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .where(and(eq(shopMembers.shopId, shopId), eq(shopMembers.status, 'active')));
  const invites = await db
    .select({ email: shopInvites.email, expiresAt: shopInvites.expiresAt })
    .from(shopInvites)
    .where(and(eq(shopInvites.shopId, shopId), isNull(shopInvites.acceptedAt), gt(shopInvites.expiresAt, new Date())));
  return { members, invites };
}

export async function inviteEditor(
  m: Member,
  email: string,
  origin: string,
): Promise<'ok' | 'not-owner' | 'full' | 'already'> {
  if (m.role !== 'owner') return 'not-owner';
  const db = getDb()!;
  const team = await teamOf(m.shop.id);
  if (team.members.some((x) => x.email === email) || team.invites.some((x) => x.email === email)) return 'already';
  if (team.members.filter((x) => x.role === 'editor').length + team.invites.length >= MAX_EDITORS) return 'full';
  const token = randomBytes(32).toString('base64url');
  await db.insert(shopInvites).values({
    tokenHash: sha(token),
    shopId: m.shop.id,
    email,
    invitedBy: m.userId,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 864e5),
  });
  await sendMail({
    to: email,
    subject: t('owner.inviteSubject', { shop: m.shop.name }),
    text: t('owner.inviteText', {
      shop: m.shop.name,
      link: `${origin}/shop/${m.shop.slug}/owner/accept/?token=${token}`,
    }),
  });
  await db.transaction((tx) =>
    appendLog(tx, {
      actorId: m.userId,
      actorName: m.email,
      role: 'Owner',
      action: 'Editor invited',
      target: m.shop.slug,
      targetName: m.shop.name,
      after: email,
      reason: 'Invited by the primary owner',
    }),
  );
  return 'ok';
}

export async function acceptInvite(
  user: { id: string; email: string },
  slug: string,
  token: string,
): Promise<'ok' | 'invalid' | 'wrong-email'> {
  const db = getDb()!;
  const [invite] = await db
    .select({ invite: shopInvites, shop: shops })
    .from(shopInvites)
    .innerJoin(shops, eq(shops.id, shopInvites.shopId))
    .where(
      and(
        eq(shopInvites.tokenHash, sha(token)),
        eq(shops.slug, slug),
        isNull(shopInvites.acceptedAt),
        gt(shopInvites.expiresAt, new Date()),
      ),
    );
  if (!invite) return 'invalid';
  if (invite.invite.email !== user.email) return 'wrong-email';
  await db.transaction(async (tx) => {
    await tx
      .update(shopInvites)
      .set({ acceptedAt: new Date() })
      .where(eq(shopInvites.tokenHash, invite.invite.tokenHash));
    await tx
      .insert(shopMembers)
      .values({ shopId: invite.shop.id, userId: user.id, role: 'editor', verifiedBy: 'invited by the primary owner' })
      .onConflictDoUpdate({
        target: [shopMembers.shopId, shopMembers.userId],
        set: { role: 'editor', status: 'active' },
      });
    await appendLog(tx, {
      actorId: user.id,
      actorName: user.email,
      role: 'Owner',
      action: 'Editor joined',
      target: invite.shop.slug,
      targetName: invite.shop.name,
      after: user.email,
      reason: 'Accepted an invite',
    });
  });
  return 'ok';
}

/** The primary removes an editor, or an editor leaves. */
export async function removeEditor(m: Member, userId: string): Promise<boolean> {
  if (m.role !== 'owner' && userId !== m.userId) return false;
  const db = getDb()!;
  const [target] = await db
    .select({ email: users.email, role: shopMembers.role })
    .from(shopMembers)
    .innerJoin(users, eq(users.id, shopMembers.userId))
    .where(and(eq(shopMembers.shopId, m.shop.id), eq(shopMembers.userId, userId), eq(shopMembers.status, 'active')));
  if (!target || target.role !== 'editor') return false;
  await db.transaction(async (tx) => {
    await tx
      .update(shopMembers)
      .set({ status: 'revoked' })
      .where(and(eq(shopMembers.shopId, m.shop.id), eq(shopMembers.userId, userId)));
    await appendLog(tx, {
      actorId: m.userId,
      actorName: m.email,
      role: 'Owner',
      action: userId === m.userId ? 'Editor left' : 'Editor removed',
      target: m.shop.slug,
      targetName: m.shop.name,
      before: target.email,
      after: 'No access',
      reason: userId === m.userId ? 'Left the team' : 'Removed by the primary owner',
    });
  });
  await sendMail({
    to: target.email,
    subject: t('owner.removedSubject', { shop: m.shop.name }),
    text: t('owner.removedText', { shop: m.shop.name }),
  });
  return true;
}

// ---- Shop status (decision 0012) ------------------------------------------------------------------------------------

export type StatusChoice = 'open' | 'temporarily-closed' | 'closing' | 'moved';
export type StatusResult = 'applied' | 'code-sent' | 'needs-date' | 'needs-address' | 'no-channel' | 'bad-code';

/** Where a closing code can go: the shop's phone on record, or the address at its own domain that verified the claim. */
async function secondChannel(m: Member): Promise<{ kind: 'phone' | 'email'; to: string; shown: string } | null> {
  if (m.shop.phone) return { kind: 'phone', to: m.shop.phone, shown: maskPhone(m.shop.phone) };
  const [claim] = await getDb()!
    .select({ target: claims.target })
    .from(claims)
    .where(and(eq(claims.shopId, m.shop.id), eq(claims.method, 'domain-email'), sql`${claims.status} = 'verified'`))
    .orderBy(desc(claims.verifiedAt))
    .limit(1);
  return claim?.target ? { kind: 'email', to: claim.target, shown: claim.target } : null;
}

export async function setStatus(
  m: Member,
  choice: StatusChoice,
  f: { until?: string; note?: string; next?: string; channel?: PhoneChannel },
): Promise<{ result: StatusResult; shown?: string }> {
  const db = getDb()!;
  const until = f.until && /^\d{4}-\d{2}-\d{2}$/.test(f.until) ? f.until : null;
  const note = f.note?.trim().slice(0, 300) || null;
  const next = f.next?.trim().slice(0, 200) || null;
  if (choice === 'closing' && !until) return { result: 'needs-date' };
  if (choice === 'moved' && !next) return { result: 'needs-address' };
  if (choice === 'closing') {
    const channel = await secondChannel(m);
    if (!channel) return { result: 'no-channel' };
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    // The code only works for these exact choices; with a phone provider (T-27), it checks the code itself.
    const choices = sha(`${m.shop.id}:${until}:${note ?? ''}:${next ?? ''}`);
    let stored = sha(`${m.shop.id}:${code}:${until}:${note ?? ''}:${next ?? ''}`);
    if (channel.kind === 'phone') {
      const who = await sendPhoneCode(channel.to, {
        channel: f.channel === 'call' ? 'call' : 'sms',
        text: t('owner.closingText', { code, shop: m.shop.name }),
        country: (await getSettings()).country,
      });
      if (who === 'provider') stored = `${PROVIDER_CODE}:${choices}`;
    }
    await db
      .update(shops)
      .set({ closingCodeHash: stored, closingCodeExpiresAt: new Date(Date.now() + 30 * 60_000) })
      .where(eq(shops.id, m.shop.id));
    if (channel.kind === 'email')
      await sendMail({
        to: channel.to,
        subject: t('owner.closingSubject', { shop: m.shop.name }),
        text: t('owner.closingMail', { code, shop: m.shop.name }),
      });
    return { result: 'code-sent', shown: channel.shown };
  }
  await applyStatus(
    m,
    choice,
    choice === 'temporarily-closed' ? until : null,
    choice === 'open' ? null : note,
    choice === 'moved' ? next : null,
  );
  return { result: 'applied' };
}

export async function confirmClosing(
  m: Member,
  code: string,
  f: { until: string; note?: string; next?: string },
): Promise<StatusResult> {
  const note = f.note?.trim().slice(0, 300) || null;
  const next = f.next?.trim().slice(0, 200) || null;
  const shop = m.shop;
  if (!shop.closingCodeHash || !shop.closingCodeExpiresAt || shop.closingCodeExpiresAt < new Date()) return 'bad-code';
  if (shop.closingCodeHash.startsWith(`${PROVIDER_CODE}:`)) {
    if (shop.closingCodeHash !== `${PROVIDER_CODE}:${sha(`${shop.id}:${f.until}:${note ?? ''}:${next ?? ''}`)}`)
      return 'bad-code';
    if (!shop.phone || !(await checkPhoneCode(shop.phone, code, (await getSettings()).country))) return 'bad-code';
  } else if (sha(`${shop.id}:${code.trim()}:${f.until}:${note ?? ''}:${next ?? ''}`) !== shop.closingCodeHash)
    return 'bad-code';
  await applyStatus(m, 'closing', f.until, note, next);
  return 'applied';
}

async function applyStatus(
  m: Member,
  status: StatusChoice,
  until: string | null,
  note: string | null,
  next: string | null,
) {
  const db = getDb()!;
  await db.transaction(async (tx) => {
    await tx
      .update(shops)
      .set({
        status,
        statusUntil: until,
        statusNote: note,
        statusNext: next,
        closingCodeHash: null,
        closingCodeExpiresAt: null,
        detailsConfirmedAt: new Date(), // setting status counts as confirming (decision 0005)
      })
      .where(eq(shops.id, m.shop.id));
    await appendLog(tx, {
      actorId: m.userId,
      actorName: m.email,
      role: 'Owner',
      action: 'Change shop status',
      target: m.shop.slug,
      targetName: m.shop.name,
      before: m.shop.status,
      after: [status, until, next].filter(Boolean).join(' · '),
      reason: note ?? 'Set by the owner',
    });
  });
  await refresh(m.shop.slug);
}

/** "Still right": the owner confirms the page's details are current (decision 0005). */
export async function confirmDetails(m: Member): Promise<void> {
  const db = getDb()!;
  await db.update(shops).set({ detailsConfirmedAt: new Date() }).where(eq(shops.id, m.shop.id));
  await refresh(m.shop.slug);
}
