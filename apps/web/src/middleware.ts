// Cache headers for public pages (decision 0031, B-27). API routes set their own; anything already marked keeps its
// header. Pages for signed-in owners and admins will be marked private when they arrive (B-28).
import { defineMiddleware } from 'astro:middleware';
import { NOT_FOUND_CACHE, PAGE_CACHE } from './lib/cache.ts';
import { getSettings } from './lib/settings.ts';
import { setLocale } from '@browse-local/messages';
import { refreshConfig } from '@browse-local/db';
import { getDb } from './lib/db.ts';

export const onRequest = defineMiddleware(async (context, next) => {
  // One language per instance (B-49), from its settings.
  setLocale((await getSettings()).locale);
  // Instance settings from the admin settings page (config.ts), refreshed every 30 seconds.
  await refreshConfig(getDb());
  const response = await next();
  const path = context.url.pathname;
  // Anything shown to a signed-in visitor, and the sign-in pages themselves, are never cached or shared.
  if (context.cookies.get('bl_session') || path.startsWith('/signin')) {
    response.headers.set('cache-control', 'private, no-store');
    return response;
  }
  if (
    context.request.method !== 'GET' ||
    path.startsWith('/api/') ||
    path === '/health' ||
    response.headers.has('cache-control')
  )
    return response;
  if (response.status === 404) response.headers.set('cache-control', NOT_FOUND_CACHE);
  else if (response.status === 200 && response.headers.get('content-type')?.includes('text/html')) {
    // Pages showing the result of a private action (?reported=1) aren't shared.
    response.headers.set(
      'cache-control',
      context.url.searchParams.has('reported') || context.url.searchParams.has('claimed')
        ? 'private, no-store'
        : PAGE_CACHE,
    );
  }
  return response;
});
