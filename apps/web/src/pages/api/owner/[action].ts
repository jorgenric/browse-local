// Owner tool actions (B-31): post or take down an update, set status, confirm closing, and manage editors. Every action
// needs a signed-in member of the shop; the page they came from shows the result.
import type { APIRoute } from 'astro';
import {
  appealAction,
  isShopDisputed,
  approveOwner,
  leaveAsOwner,
  objectToOwner,
  objectToRemoval,
  objectToScheduled,
  ownerSettlesReport,
  releasePage,
  startRemoval,
} from '@browse-local/db';
import { t } from '../../../i18n/index.ts';
import { sendMail } from '../../../lib/mail.ts';
import { getDb } from '../../../lib/db.ts';
import { getSessionUser, normalizeEmail, validEmail } from '../../../lib/auth.ts';
import { siteOrigin } from '../../../lib/site.ts';
import {
  acceptInvite,
  confirmClosing,
  inviteEditor,
  confirmDetails,
  memberOf,
  refresh,
  postUpdate,
  removeEditor,
  removeUpdate,
  setStatus,
  type StatusChoice,
} from '../../../lib/owner.ts';
import { addItem, draftInput, publish, removeItem, saveDraft } from '../../../lib/builder.ts';
import { OWNER_KINDS, addPhoto, removePhoto, type OwnerKind } from '../../../lib/photos.ts';

const CHOICES: StatusChoice[] = ['open', 'temporarily-closed', 'closing', 'moved'];
const field = (form: FormData, k: string) => String(form.get(k) ?? '');

export const POST: APIRoute = async ({ params, request, cookies, redirect, url }) => {
  const form = await request.formData();
  const slug = field(form, 'slug');
  const tools = `/shop/${slug}/owner/`;
  const user = await getSessionUser(cookies);
  if (!user?.complete) return redirect(`/signin/?next=${encodeURIComponent(tools)}`, 303);
  const back = (q: string, hash = '') => redirect(`${tools}?${q}${hash}`, 303);
  const build = (q: string, hash = '') => redirect(`/shop/${slug}/build/?${q}${hash}`, 303);

  if (params.action === 'accept') {
    const r = await acceptInvite(user, slug, field(form, 'token'));
    return r === 'ok' ? back('done=accepted') : redirect(`${tools}accept/?error=${r}`, 303);
  }

  const m = await memberOf(user, slug);
  if (!m) return new Response('Not found', { status: 404 });
  // A pending owner can draft in the builder; everything else waits until they join (decision 0037).
  if (m.pending && params.action !== 'draft') return back('error=pending');
  // During a dispute the page is locked (decision 0024): the owners can still set its status, and object or appeal;
  // editors can leave. Nothing else changes until admins decide.
  const LOCK_EXEMPT = ['status', 'confirm-closing', 'object', 'appeal', 'object-removal'];
  const leaving = params.action === 'remove-editor' && field(form, 'userId') === m.userId;
  if (!LOCK_EXEMPT.includes(params.action ?? '') && !leaving && (await isShopDisputed(getDb()!, m.shop.id)))
    return back('error=disputed');
  // An emergency freeze (T-21) pauses every owner change, except editors leaving and objecting (their appeal).
  if (
    m.shop.editingFrozenAt &&
    params.action !== 'remove-editor' &&
    params.action !== 'object' &&
    params.action !== 'appeal'
  )
    return back('error=frozen');
  switch (params.action) {
    case 'update':
      return (await postUpdate(m, field(form, 'text'), field(form, 'tag')))
        ? back('done=posted', '#updates')
        : back('error=update', '#updates');
    case 'remove-update':
      await removeUpdate(m, field(form, 'id'));
      return back('done=removed', '#updates');
    case 'status': {
      const choice = field(form, 'status') as StatusChoice;
      if (!CHOICES.includes(choice)) return back('error=needs-date', '#status');
      const f = {
        until: field(form, choice === 'closing' ? 'lastDay' : 'until'),
        channel: (field(form, 'channel') === 'call' ? 'call' : 'sms') as 'sms' | 'call',
        note: field(form, 'note'),
        next: field(form, 'next'),
      };
      const r = await setStatus(m, choice, f);
      if (r.result === 'code-sent') {
        const q = new URLSearchParams({ to: r.shown ?? '', until: f.until, note: f.note, next: f.next });
        return redirect(`${tools}closing/?${q}`, 303);
      }
      return r.result === 'applied' ? back('done=status', '#status') : back(`error=${r.result}`, '#status');
    }
    case 'confirm-closing': {
      const f = { until: field(form, 'until'), note: field(form, 'note'), next: field(form, 'next') };
      const r = await confirmClosing(m, field(form, 'code'), f);
      if (r === 'applied') return back('done=closing', '#status');
      const q = new URLSearchParams({ to: field(form, 'to'), ...f, error: r });
      return redirect(`${tools}closing/?${q}`, 303);
    }
    case 'photo': {
      const file = form.get('photo');
      const kind = field(form, 'kind') as OwnerKind;
      if (!(file instanceof File) || file.size === 0 || !OWNER_KINDS.includes(kind))
        return back('error=not-image', '#photos');
      const r = await addPhoto(m.shop.id, kind, new Uint8Array(await file.arrayBuffer()), field(form, 'caption'));
      if ('error' in r) return back(`error=${r.error}`, '#photos');
      await refresh(slug, r.replaced);
      return back('done=photo', '#photos');
    }
    case 'remove-photo': {
      const removed = await removePhoto(m.shop.id, field(form, 'id'));
      if (removed) await refresh(slug, removed);
      return back('done=photo-removed', '#photos');
    }
    case 'draft': {
      await saveDraft(m, draftInput(form));
      if (request.headers.get('accept')?.includes('application/json'))
        return new Response(JSON.stringify({ saved: new Date().toISOString() }), {
          headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        });
      return build('done=saved');
    }
    case 'publish': {
      await saveDraft(m, draftInput(form));
      const r = await publish(m);
      return r === 'needs-tagline' ? build(`error=${r}`) : build(`done=${r}`);
    }
    case 'add-item': {
      const file = form.get('photo');
      const photo = file instanceof File && file.size > 0 ? new Uint8Array(await file.arrayBuffer()) : null;
      const err = await addItem(m, {
        title: field(form, 'title'),
        caption: field(form, 'caption'),
        tag: field(form, 'tag'),
        photo,
      });
      return err ? build(`error=${err}`, '#carry') : build('done=item', '#carry');
    }
    case 'remove-item':
      await removeItem(m, field(form, 'id'));
      return build('done=item-removed', '#carry');
    // ---- Owners (decision 0037) ----
    case 'approve-owner': {
      const r = await approveOwner(getDb()!, { id: m.userId, email: m.email }, m.shop.id, field(form, 'userId'));
      if (r === 'ok') await refresh(slug);
      return back(r === 'ok' ? 'done=owner-approved' : `error=owners-${r}`, '#owners');
    }
    case 'object-owner': {
      const r = await objectToOwner(
        getDb()!,
        { id: m.userId, email: m.email },
        m.shop.id,
        field(form, 'userId'),
        field(form, 'note'),
      );
      return back(r === 'ok' ? 'done=owner-objected' : `error=owners-${r}`, '#owners');
    }
    case 'remove-owner': {
      const r = await startRemoval(getDb()!, { id: m.userId, email: m.email }, m.shop.id, field(form, 'userId'));
      if (r.result === 'ok')
        await sendMail({
          to: r.email!,
          subject: t('owners.removalSubject', { shop: m.shop.name }),
          text: t('owners.removalText', {
            shop: m.shop.name,
            date: r.until!.toISOString().slice(0, 10),
            link: `${siteOrigin(url)}/shop/${slug}/owner/#owners`,
          }),
        });
      return back(r.result === 'ok' ? 'done=owner-removal' : `error=owners-${r.result}`, '#owners');
    }
    case 'object-removal': {
      const r = await objectToRemoval(getDb()!, { id: m.userId, email: m.email }, m.shop.id, field(form, 'note'));
      return back(r === 'ok' ? 'done=owner-objected' : `error=owners-${r}`, '#owners');
    }
    case 'leave-owner': {
      const r = await leaveAsOwner(getDb()!, { id: m.userId, email: m.email }, m.shop.id);
      return r === 'ok' ? redirect(`/shop/${slug}/?left=1`, 303) : back(`error=owners-${r}`, '#owners');
    }
    case 'release': {
      const r = await releasePage(getDb()!, { id: m.userId, email: m.email }, m.shop.id);
      if (r === 'ok') await refresh(slug);
      return r === 'ok' ? redirect(`/shop/${slug}/?released=1`, 303) : back(`error=owners-${r}`, '#owners');
    }
    case 'report-fixed':
    case 'report-escalate': {
      const ok = await ownerSettlesReport(
        getDb()!,
        { id: m.userId, email: m.email },
        m.shop.id,
        field(form, 'id'),
        params.action === 'report-fixed' ? 'fixed' : 'escalate',
      );
      return back(ok ? `done=${params.action}` : 'error=report', '#reports');
    }
    case 'confirm-details':
      await confirmDetails(m);
      return back('done=confirmed');
    case 'appeal': {
      const ok = await appealAction(
        getDb()!,
        { id: m.userId, email: m.email },
        m.shop.id,
        field(form, 'id'),
        field(form, 'note'),
      );
      return back(ok ? 'done=appealed' : 'error=object', '#notices');
    }
    case 'object': {
      const db = getDb()!;
      const ok = await objectToScheduled(
        db,
        { id: m.userId, email: m.email },
        m.shop.id,
        field(form, 'id'),
        field(form, 'note'),
      );
      return back(ok ? 'done=objected' : 'error=object', '#notices');
    }
    case 'invite': {
      const email = normalizeEmail(field(form, 'email'));
      if (!validEmail(email)) return back('error=email', '#editors');
      const r = await inviteEditor(m, email, siteOrigin(url));
      return r === 'ok' ? back('done=invited', '#editors') : back(`error=${r}`, '#editors');
    }
    case 'remove-editor': {
      const userId = field(form, 'userId');
      if (!(await removeEditor(m, userId))) return back('error=not-owner', '#editors');
      return userId === m.userId ? redirect(`/shop/${slug}/?left=1`, 303) : back('done=editor-removed', '#editors');
    }
    default:
      return new Response('Not found', { status: 404 });
  }
};
