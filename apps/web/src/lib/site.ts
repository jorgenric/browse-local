// The site's public address, for sitemaps, structured data and QR codes. SITE_URL is set per instance (it should be the
// address behind the CDN); without it, the address the request came in on is used.
export const siteOrigin = (requestUrl: URL): string => (process.env.SITE_URL || requestUrl.origin).replace(/\/$/, '');
