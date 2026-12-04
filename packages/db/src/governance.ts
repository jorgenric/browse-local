// Governance (B-36; decisions 0004, 0011, 0026): changes to who the admins are and to region settings. They aren't
// about one shop, so there's no owner to object: a change waits 7 days, every admin is told, and any admin can object,
// which stops it and sends it to the home organization (its super admins decide). A super admin's change applies at
// once, flagged; only a super admin can add, change or remove a super admin. Roles last a year (decision 0004).
// Admins also declare their affiliations here, before their first action.
import { FLAG_SUPER, WAIT_DAYS, type AdminUser, type Role } from '@browse-local/rules';
import { and, eq, gt, isNull, lte, or } from 'drizzle-orm';
import { loadAdminUser } from './actions.ts';
import type { Db } from './client.ts';
import { appendLog } from './log.ts';
import {
  adminLog,
  adminRoles,
  affiliations,
  districts,
  governanceProposals,
  instanceSettings,
  neighborhoods,
  shops,
  users,
  type RegionSettings,
} from './schema.ts';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export const ROLE_YEARS = 1;
const ROLES: Role[] = ['Super admin', 'Region admin', 'Moderator', 'Steward'];
const SETTINGS: Record<keyof RegionSettings, 'boolean'> = { collectionsIncludeUnclaimed: 'boolean' };

export type GovernanceChange =
  | {
      kind: 'add-admin';
      email: string;
      name?: string;
      role: Role;
      homeDistrictId?: string | null;
      homeNeighborhoodId?: string | null;
    }
  | {
      kind: 'change-admin';
      userId: string;
      role: Role;
      homeDistrictId?: string | null;
      homeNeighborhoodId?: string | null;
    }
  | { kind: 'remove-admin'; userId: string }
  | { kind: 'region-setting'; key: keyof RegionSettings; value: boolean };

export type GovernanceResult =
  | { status: 'applied'; summary: string }
  | { status: 'waiting'; summary: string; proposalId: string; effectiveAt: Date; notify: string[] }
  | { status: 'objected'; summary: string }
  | { status: 'withdrawn'; summary: string }
  | { status: 'invalid'; reason: 'reason' | 'not-admin' | 'role' | 'input' | 'missing' };

class InputError extends Error {}

async function activeRole(db: Db | Tx, userId: string) {
  const now = new Date();
  const [r] = await db
    .select()
    .from(adminRoles)
    .where(
      and(
        eq(adminRoles.userId, userId),
        lte(adminRoles.startsAt, now),
        or(isNull(adminRoles.endsAt), gt(adminRoles.endsAt, now)),
      ),
    )
    .limit(1);
  return r ?? null;
}

async function describe(db: Db | Tx, c: GovernanceChange): Promise<string> {
  const who = async (id: string) =>
    (await db.select({ e: users.email, n: users.name }).from(users).where(eq(users.id, id)))[0];
  switch (c.kind) {
    case 'add-admin':
      return `Add ${c.name || c.email} as ${c.role}`;
    case 'change-admin': {
      const u = await who(c.userId);
      return `Make ${u?.n ?? u?.e ?? 'an admin'} ${c.role}`;
    }
    case 'remove-admin': {
      const u = await who(c.userId);
      return `Remove ${u?.n ?? u?.e ?? 'an admin'} as an admin`;
    }
    case 'region-setting':
      return `Set ${c.key} to ${String(c.value)}`;
  }
}

/** Whether this change touches a super admin, which only a super admin may do (decision 0026). */
async function touchesSuper(db: Db | Tx, c: GovernanceChange): Promise<boolean> {
  if ((c.kind === 'add-admin' || c.kind === 'change-admin') && c.role === 'Super admin') return true;
  if (c.kind === 'change-admin' || c.kind === 'remove-admin')
    return (await activeRole(db, c.userId))?.role === 'Super admin';
  return false;
}

async function validHome(tx: Tx, c: { homeDistrictId?: string | null; homeNeighborhoodId?: string | null }) {
  if (c.homeDistrictId && c.homeNeighborhoodId) throw new InputError();
  if (
    c.homeDistrictId &&
    !(await tx.select({ id: districts.id }).from(districts).where(eq(districts.id, c.homeDistrictId))).length
  )
    throw new InputError();
  if (
    c.homeNeighborhoodId &&
    !(await tx.select({ id: neighborhoods.id }).from(neighborhoods).where(eq(neighborhoods.id, c.homeNeighborhoodId)))
      .length
  )
    throw new InputError();
}

async function apply(
  tx: Tx,
  c: GovernanceChange,
  grantedBy: string | null,
): Promise<{ before: string; after: string }> {
  const yearOn = () => new Date(Date.now() + ROLE_YEARS * 365 * 864e5);
  switch (c.kind) {
    case 'add-admin': {
      const email = c.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ROLES.includes(c.role)) throw new InputError();
      await validHome(tx, c);
      const [u] = await tx
        .insert(users)
        .values({ email, name: c.name?.trim() || null })
        .onConflictDoUpdate({ target: users.email, set: { email } })
        .returning({ id: users.id });
      if (await activeRole(tx, u!.id)) throw new InputError();
      await tx.insert(adminRoles).values({
        userId: u!.id,
        role: c.role,
        homeDistrictId: c.homeDistrictId ?? null,
        homeNeighborhoodId: c.homeNeighborhoodId ?? null,
        grantedBy,
        endsAt: yearOn(),
      });
      return { before: 'Not an admin', after: c.role };
    }
    case 'change-admin': {
      if (!ROLES.includes(c.role)) throw new InputError();
      await validHome(tx, c);
      const r = await activeRole(tx, c.userId);
      if (!r) throw new InputError();
      await tx
        .update(adminRoles)
        .set({
          role: c.role,
          homeDistrictId: c.homeDistrictId ?? null,
          homeNeighborhoodId: c.homeNeighborhoodId ?? null,
        })
        .where(eq(adminRoles.id, r.id));
      return { before: r.role, after: c.role };
    }
    case 'remove-admin': {
      const r = await activeRole(tx, c.userId);
      if (!r) throw new InputError();
      await tx.update(adminRoles).set({ endsAt: new Date() }).where(eq(adminRoles.id, r.id));
      return { before: r.role, after: 'Not an admin' };
    }
    case 'region-setting': {
      if (!(c.key in SETTINGS) || typeof c.value !== 'boolean') throw new InputError();
      const [s] = await tx.select({ rs: instanceSettings.regionSettings }).from(instanceSettings);
      if (!s) throw new InputError();
      await tx.update(instanceSettings).set({ regionSettings: { ...s.rs, [c.key]: c.value } });
      return { before: String(s.rs[c.key] ?? 'default'), after: String(c.value) };
    }
  }
}

const logBase = (a: AdminUser) => ({ actorId: a.id, actorName: a.name, role: a.role, region: a.homeLabel });

async function adminEmails(db: Db): Promise<string[]> {
  const now = new Date();
  const rows = await db
    .select({ email: users.email })
    .from(adminRoles)
    .innerJoin(users, eq(users.id, adminRoles.userId))
    .where(and(lte(adminRoles.startsAt, now), or(isNull(adminRoles.endsAt), gt(adminRoles.endsAt, now))));
  return [...new Set(rows.map((r) => r.email))];
}

/** Proposes a change; a super admin's applies at once. Region admins and super admins can propose. */
export async function proposeChange(
  db: Db,
  adminUserId: string,
  change: GovernanceChange,
  reasonIn: string,
  now = new Date(),
): Promise<GovernanceResult> {
  const reason = reasonIn.trim();
  if (reason.length < 3) return { status: 'invalid', reason: 'reason' };
  const admin = await loadAdminUser(db, adminUserId);
  if (!admin) return { status: 'invalid', reason: 'not-admin' };
  const isSuper = admin.role === 'Super admin';
  if (!isSuper && admin.role !== 'Region admin') return { status: 'invalid', reason: 'role' };
  if (!isSuper && (await touchesSuper(db, change))) return { status: 'invalid', reason: 'role' };
  const summary = await describe(db, change);
  try {
    if (isSuper) {
      await db.transaction(async (tx) => {
        const r = await apply(tx, change, admin.id);
        await appendLog(tx, {
          ...logBase(admin),
          action: summary,
          target: 'governance',
          targetName: summary,
          ...r,
          reason,
          flags: [FLAG_SUPER],
        });
      });
      return { status: 'applied', summary };
    }
    // Check it would apply now, so a proposal that can't work is refused at once rather than in a week.
    await db
      .transaction(async (tx) => {
        await apply(tx, change, admin.id);
        tx.rollback();
      })
      .catch((e) => {
        if (e instanceof InputError) throw e;
      });
  } catch (e) {
    if (e instanceof InputError) return { status: 'invalid', reason: 'input' };
    throw e;
  }
  const effectiveAt = new Date(now.getTime() + WAIT_DAYS * 864e5);
  const id = await db.transaction(async (tx) => {
    const [p] = await tx
      .insert(governanceProposals)
      .values({
        kind: change.kind,
        payload: change as unknown as Record<string, unknown>,
        proposedBy: admin.id,
        effectiveAt,
        reason,
        summary,
      })
      .returning({ id: governanceProposals.id });
    await appendLog(tx, {
      ...logBase(admin),
      action: `Proposed: ${summary}`,
      target: 'governance',
      targetName: summary,
      after: `Applies on ${effectiveAt.toISOString().slice(0, 10)} unless an admin objects`,
      reason,
      kind: 'scheduled',
    });
    return p!.id;
  });
  return { status: 'waiting', summary, proposalId: id, effectiveAt, notify: await adminEmails(db) };
}

/** Any admin can object to a waiting change: it stops, and the home organization decides. */
export async function objectToChange(
  db: Db,
  adminUserId: string,
  proposalId: string,
  noteIn: string,
): Promise<GovernanceResult> {
  const note = noteIn.trim().slice(0, 1000);
  if (note.length < 3) return { status: 'invalid', reason: 'reason' };
  const admin = await loadAdminUser(db, adminUserId);
  if (!admin) return { status: 'invalid', reason: 'not-admin' };
  const [p] = await db.select().from(governanceProposals).where(eq(governanceProposals.id, proposalId));
  if (!p || (p.status !== 'waiting' && p.status !== 'objected')) return { status: 'invalid', reason: 'missing' };
  await db.transaction(async (tx) => {
    await tx
      .update(governanceProposals)
      .set({
        status: 'objected',
        objections: [...p.objections, { by: admin.name, note, at: new Date().toISOString() }],
      })
      .where(eq(governanceProposals.id, p.id));
    await appendLog(tx, {
      ...logBase(admin),
      action: `Objected: ${p.summary}`,
      target: 'governance',
      targetName: p.summary,
      after: 'Stopped: the home organization decides',
      reason: note,
      kind: 'notice',
    });
  });
  return { status: 'objected', summary: p.summary };
}

/** The home organization (acting through a super admin) applies or withdraws an objected change; a proposer can withdraw their own. */
export async function settleChange(
  db: Db,
  adminUserId: string,
  proposalId: string,
  decision: 'apply' | 'withdraw',
  reasonIn: string,
): Promise<GovernanceResult> {
  const reason = reasonIn.trim();
  if (reason.length < 3) return { status: 'invalid', reason: 'reason' };
  const admin = await loadAdminUser(db, adminUserId);
  if (!admin) return { status: 'invalid', reason: 'not-admin' };
  const [p] = await db.select().from(governanceProposals).where(eq(governanceProposals.id, proposalId));
  if (!p || (p.status !== 'waiting' && p.status !== 'objected')) return { status: 'invalid', reason: 'missing' };
  const ownWithdrawal = decision === 'withdraw' && p.proposedBy === admin.id;
  if (admin.role !== 'Super admin' && !ownWithdrawal) return { status: 'invalid', reason: 'role' };
  try {
    await db.transaction(async (tx) => {
      const r =
        decision === 'apply'
          ? await apply(tx, p.payload as unknown as GovernanceChange, p.proposedBy)
          : { before: 'Waiting', after: 'Withdrawn' };
      await tx
        .update(governanceProposals)
        .set({ status: decision === 'apply' ? 'applied' : 'withdrawn' })
        .where(eq(governanceProposals.id, p.id));
      await appendLog(tx, {
        ...logBase(admin),
        action: `${decision === 'apply' ? 'Applied' : 'Withdrew'}: ${p.summary}`,
        target: 'governance',
        targetName: p.summary,
        ...r,
        reason,
        flags: admin.role === 'Super admin' ? [FLAG_SUPER] : [],
      });
    });
  } catch (e) {
    if (e instanceof InputError) return { status: 'invalid', reason: 'input' };
    throw e;
  }
  return decision === 'apply' ? { status: 'applied', summary: p.summary } : { status: 'withdrawn', summary: p.summary };
}

/** Applies waiting changes whose 7 days are up (run by the worker, B-38). A change that no longer fits is withdrawn. */
export async function applyDueChanges(db: Db, now = new Date()): Promise<string[]> {
  const due = await db
    .select()
    .from(governanceProposals)
    .where(and(eq(governanceProposals.status, 'waiting'), lte(governanceProposals.effectiveAt, now)));
  const out: string[] = [];
  for (const p of due) {
    await db.transaction(async (tx) => {
      let r: { before: string; after: string };
      let status: 'applied' | 'withdrawn' = 'applied';
      try {
        r = await apply(tx, p.payload as unknown as GovernanceChange, p.proposedBy);
      } catch (e) {
        if (!(e instanceof InputError)) throw e;
        r = { before: 'Waiting', after: 'Could not apply: things changed in the meantime' };
        status = 'withdrawn';
      }
      await tx.update(governanceProposals).set({ status }).where(eq(governanceProposals.id, p.id));
      await appendLog(tx, {
        actorId: p.proposedBy,
        actorName: 'Scheduled change',
        role: 'System',
        action: p.summary,
        target: 'governance',
        targetName: p.summary,
        ...r,
        reason: `Applied after ${WAIT_DAYS} days without an objection: ${p.reason}`,
      });
    });
    out.push(p.id);
  }
  return out;
}

// ---- Affiliations (decision 0004) ---------------------------------------------------------------------------------------

export async function declareAffiliation(
  db: Db,
  adminUserId: string,
  f: { shopSlug?: string; orgName?: string; relationship: string },
): Promise<'ok' | 'input' | 'not-admin'> {
  const admin = await loadAdminUser(db, adminUserId);
  if (!admin) return 'not-admin';
  const relationship = f.relationship.trim().slice(0, 80);
  const orgName = f.orgName?.trim().slice(0, 120) || null;
  const [shop] = f.shopSlug
    ? await db.select({ id: shops.id, name: shops.name }).from(shops).where(eq(shops.slug, f.shopSlug.trim()))
    : [];
  if (!relationship || (!shop && !orgName) || (shop && orgName)) return 'input';
  await db.transaction(async (tx) => {
    await tx.insert(affiliations).values({ userId: admin.id, shopId: shop?.id ?? null, orgName, relationship });
    await appendLog(tx, {
      ...logBase(admin),
      action: 'Declared an affiliation',
      target: admin.id,
      targetName: shop?.name ?? orgName ?? '',
      after: relationship,
      reason: 'Declared by the admin',
      kind: 'notice',
    });
  });
  return 'ok';
}

export async function removeAffiliation(db: Db, adminUserId: string, id: string): Promise<boolean> {
  const admin = await loadAdminUser(db, adminUserId);
  if (!admin) return false;
  const [a] = await db
    .delete(affiliations)
    .where(and(eq(affiliations.id, id), eq(affiliations.userId, admin.id)))
    .returning();
  if (!a) return false;
  await db.transaction((tx) =>
    appendLog(tx, {
      ...logBase(admin),
      action: 'Ended an affiliation',
      target: admin.id,
      targetName: a.orgName ?? a.shopId ?? '',
      before: a.relationship,
      after: 'None',
      reason: 'Ended by the admin',
      kind: 'notice',
    }),
  );
  return true;
}

/** Six months without an admin action ends a role (decision 0004). Run daily by the worker (B-38). */
export const LAPSE_DAYS = 183;
export async function lapseInactiveRoles(db: Db, now = new Date()): Promise<string[]> {
  const cutoff = new Date(now.getTime() - LAPSE_DAYS * 864e5);
  const roles = await db
    .select({ id: adminRoles.id, userId: adminRoles.userId, role: adminRoles.role, email: users.email })
    .from(adminRoles)
    .innerJoin(users, eq(users.id, adminRoles.userId))
    .where(and(lte(adminRoles.startsAt, cutoff), or(isNull(adminRoles.endsAt), gt(adminRoles.endsAt, now))));
  const lapsed: string[] = [];
  for (const r of roles) {
    const [recent] = await db
      .select({ seq: adminLog.seq })
      .from(adminLog)
      .where(and(eq(adminLog.actorId, r.userId), gt(adminLog.at, cutoff)))
      .limit(1);
    if (recent) continue;
    await db.transaction(async (tx) => {
      await tx.update(adminRoles).set({ endsAt: now }).where(eq(adminRoles.id, r.id));
      await appendLog(tx, {
        actorId: null,
        actorName: 'Role check',
        role: 'System',
        action: 'Role lapsed',
        target: r.userId,
        targetName: r.email,
        before: r.role,
        after: 'Not an admin',
        reason: `No admin actions in ${LAPSE_DAYS} days (decision 0004)`,
      });
    });
    lapsed.push(r.userId);
  }
  return lapsed;
}
