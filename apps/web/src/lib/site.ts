// The site's public address, for sitemaps, structured data and QR codes. SITE_URL is set per instance, on the admin
// settings page or the server (it should be the address behind the CDN); without it, the address the request came in on
// is used.
import { setting } from '@browse-local/db';

export const siteOrigin = (requestUrl: URL): string => (setting('SITE_URL') || requestUrl.origin).replace(/\/$/, '');
