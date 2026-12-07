// An admin picks a street-level photo for a shop without one (B-47).
import type { APIRoute } from 'astro';
import { checkRole } from '@browse-local/rules';
import { currentAdmin } from '../../../lib/admin.ts';
import { useStreetPhoto } from '../../../lib/street-photos.ts';

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  const who = await currentAdmin(cookies);
  if (!who) return redirect('/signin/?next=%2Fadmin%2Fcontent%2F', 303);
  const form = await request.formData();
  const back = String(form.get('back') ?? '').startsWith('/admin/content/')
    ? String(form.get('back'))
    : '/admin/content/';
  // Adding a photo to a listing is a content edit any admin but a steward can make (stewards propose; packages/rules).
  if (!checkRole(who.admin, 'hide-photo').ok) return redirect(`${back}&street-result=role`, 303);
  const r = await useStreetPhoto(who.admin, String(form.get('slug') ?? ''), String(form.get('imageId') ?? ''));
  return redirect(`${back}&street-result=${r}`, 303);
};
