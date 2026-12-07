// Governance forms (B-36): propose, object, apply or withdraw, and declare affiliations.
import type { APIRoute } from 'astro';
import { declareAffiliation, removeAffiliation, type GovernanceChange } from '@browse-local/db';
import type { Role } from '@browse-local/rules';
import { currentAdmin } from '../../../lib/admin.ts';
import { getDb } from '../../../lib/db.ts';
import { object, propose, settle } from '../../../lib/governance-admin.ts';
import { siteOrigin } from '../../../lib/site.ts';

export const POST: APIRoute = async ({ request, cookies, redirect, url }) => {
  const who = await currentAdmin(cookies);
  if (!who) return redirect(`/signin/?next=${encodeURIComponent('/admin/governance/')}`, 303);
  const form = await request.formData();
  const f = (k: string) => String(form.get(k) ?? '');
  const go = (q: Record<string, string>) => redirect(`/admin/governance/?${new URLSearchParams(q)}`, 303);
  const home = () => {
    const [kind, id] = f('home').split(':');
    return { homeDistrictId: kind === 'district' ? id! : null, homeNeighborhoodId: kind === 'hood' ? id! : null };
  };
  const id = who.admin.id;
  let r;
  switch (f('op')) {
    case 'add':
      r = await propose(
        id,
        { kind: 'add-admin', email: f('email'), name: f('name'), role: f('role') as Role, ...home() },
        f('reason'),
        siteOrigin(url),
      );
      break;
    case 'change':
      r = await propose(
        id,
        { kind: 'change-admin', userId: f('userId'), role: f('role') as Role, ...home() },
        f('reason'),
        siteOrigin(url),
      );
      break;
    case 'remove':
      r = await propose(id, { kind: 'remove-admin', userId: f('userId') }, f('reason'), siteOrigin(url));
      break;
    case 'setting':
      r = await propose(
        id,
        {
          kind: 'region-setting',
          key: f('key') as Extract<GovernanceChange, { kind: 'region-setting' }>['key'],
          value: f('value') === 'on',
        },
        f('reason'),
        siteOrigin(url),
      );
      break;
    case 'object':
      r = await object(id, f('id'), f('reason'));
      break;
    case 'apply':
    case 'withdraw':
      r = await settle(id, f('id'), f('op') as 'apply' | 'withdraw', f('reason'));
      break;
    case 'declare': {
      const d = await declareAffiliation(getDb()!, id, {
        shopSlug: f('shop') || undefined,
        orgName: f('org') || undefined,
        relationship: f('relationship'),
      });
      return go(d === 'ok' ? { done: 'declared' } : { error: d });
    }
    case 'end':
      await removeAffiliation(getDb()!, id, f('id'));
      return go({ done: 'ended' });
    default:
      return go({ error: 'input' });
  }
  return r.status === 'invalid' ? go({ error: r.reason }) : go({ done: r.status, what: r.summary });
};
