// An example browse-local-seed/1 file with this instance's categories (decision 0020), for admins to download.
import type { APIRoute } from 'astro';
import { exampleSeed } from '@browse-local/rules';
import { currentAdmin } from '../../../lib/admin.ts';
import { promptCategories } from '../../../lib/seed-admin.ts';

export const GET: APIRoute = async ({ cookies }) => {
  if (!(await currentAdmin(cookies))) return new Response('Not found', { status: 404 });
  return new Response(JSON.stringify(exampleSeed(await promptCategories()), null, 2), {
    headers: {
      'content-type': 'application/json',
      'content-disposition': 'attachment; filename="browse-local-seed-example.json"',
      'cache-control': 'no-store',
    },
  });
};
