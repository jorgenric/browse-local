// The web side of governance (B-36): proposals go through packages/db governance.ts; this emails every admin when a
// change is proposed (decision 0011) and clears caches when one applies.
import {
  adminRoles,
  affiliations,
  districts,
  governanceProposals,
  neighborhoods,
  objectToChange,
  proposeChange,
  settleChange,
  shops,
  users,
  type GovernanceChange,
  type GovernanceResult,
} from '@browse-local/db';
import { and, asc, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm';
import { t } from '../i18n/index.ts';
import { purge } from './cache.ts';
import { getDb } from './db.ts';
import { sendMail } from './mail.ts';
import { clearPlacesCache } from './places.ts';
import { clearSettingsCache } from './settings.ts';

const clear = () => purge(['/*'], [clearPlacesCache, clearSettingsCache]);

export async function propose(
  adminUserId: string,
  change: GovernanceChange,
  reason: string,
  origin: string,
): Promise<GovernanceResult> {
  const r = await proposeChange(getDb()!, adminUserId, change, reason);
  if (r.status === 'applied') await clear();
  if (r.status === 'waiting')
    for (const to of r.notify)
      await sendMail({
        to,
        subject: t('gov.noticeSubject'),
        text: t('gov.noticeText', {
          summary: r.summary,
          date: r.effectiveAt.toISOString().slice(0, 10),
          reason: reason.trim(),
          link: `${origin}/admin/governance/`,
        }),
      });
  return r;
}

export const object = (adminUserId: string, id: string, note: string) =>
  objectToChange(getDb()!, adminUserId, id, note);

export async function settle(adminUserId: string, id: string, decision: 'apply' | 'withdraw', reason: string) {
  const r = await settleChange(getDb()!, adminUserId, id, decision, reason);
  if (r.status === 'applied') await clear();
  return r;
}

export async function governanceData(userId: string) {
  const db = getDb()!;
  const now = new Date();
  const [roster, proposals, mine, ds, hs] = await Promise.all([
    db
      .select({
        userId: users.id,
        email: users.email,
        name: users.name,
        role: adminRoles.role,
        endsAt: adminRoles.endsAt,
        district: districts.name,
        hood: neighborhoods.name,
      })
      .from(adminRoles)
      .innerJoin(users, eq(users.id, adminRoles.userId))
      .leftJoin(districts, eq(districts.id, adminRoles.homeDistrictId))
      .leftJoin(neighborhoods, eq(neighborhoods.id, adminRoles.homeNeighborhoodId))
      .where(and(lte(adminRoles.startsAt, now), or(isNull(adminRoles.endsAt), gt(adminRoles.endsAt, now))))
      .orderBy(asc(adminRoles.role), asc(users.email)),
    db
      .select({ p: governanceProposals, by: users.name, byEmail: users.email })
      .from(governanceProposals)
      .leftJoin(users, eq(users.id, governanceProposals.proposedBy))
      .where(inArray(governanceProposals.status, ['waiting', 'objected']))
      .orderBy(asc(governanceProposals.effectiveAt)),
    db
      .select({
        id: affiliations.id,
        org: affiliations.orgName,
        shop: shops.name,
        relationship: affiliations.relationship,
      })
      .from(affiliations)
      .leftJoin(shops, eq(shops.id, affiliations.shopId))
      .where(eq(affiliations.userId, userId)),
    db.select({ id: districts.id, name: districts.name }).from(districts).orderBy(asc(districts.name)),
    db.select({ id: neighborhoods.id, name: neighborhoods.name }).from(neighborhoods).orderBy(asc(neighborhoods.name)),
  ]);
  return { roster, proposals, mine, districts: ds, neighborhoods: hs };
}
