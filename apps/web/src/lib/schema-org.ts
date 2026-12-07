// schema.org markup for shop pages (B-26): a Store with its address, phone, location and opening hours, so search
// engines and maps can read the facts.
import { DAYS, parseHours } from '@browse-local/rules';

const DAY_URLS: Record<(typeof DAYS)[number], string> = {
  Mo: 'https://schema.org/Monday',
  Tu: 'https://schema.org/Tuesday',
  We: 'https://schema.org/Wednesday',
  Th: 'https://schema.org/Thursday',
  Fr: 'https://schema.org/Friday',
  Sa: 'https://schema.org/Saturday',
  Su: 'https://schema.org/Sunday',
};
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export interface ShopFacts {
  name: string;
  url: string;
  description?: string | null;
  streetNumber?: number | null;
  street?: string | null;
  city?: string | null;
  region?: string | null;
  postcode?: string | null;
  country?: string | null;
  phone?: string | null;
  website?: string | null;
  lat?: number | null;
  lon?: number | null;
  hours?: string | null;
}

export function storeJsonLd(f: ShopFacts): Record<string, unknown> {
  const week = parseHours(f.hours);
  const out: Record<string, unknown> = { '@context': 'https://schema.org', '@type': 'Store', name: f.name, url: f.url };
  if (f.description) out.description = f.description;
  if (f.streetNumber != null && f.street) {
    out.address = {
      '@type': 'PostalAddress',
      streetAddress: `${f.streetNumber} ${f.street}`,
      ...(f.city ? { addressLocality: f.city } : {}),
      ...(f.region ? { addressRegion: f.region } : {}),
      ...(f.postcode ? { postalCode: f.postcode } : {}),
      ...(f.country ? { addressCountry: f.country.toUpperCase() } : {}),
    };
  }
  if (f.phone) out.telephone = f.phone;
  if (f.website) out.sameAs = [f.website];
  if (f.lat != null && f.lon != null) out.geo = { '@type': 'GeoCoordinates', latitude: f.lat, longitude: f.lon };
  if (week) {
    out.openingHoursSpecification = week.flatMap((ranges, d) =>
      ranges.map(([open, close]) => ({
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: DAY_URLS[DAYS[d]!],
        opens: hhmm(open),
        closes: close >= 1440 ? '23:59' : hhmm(close),
      })),
    );
  }
  return out;
}

/** JSON for a <script type="application/ld+json">, safe to put inside HTML. */
export const jsonLdText = (data: unknown): string => JSON.stringify(data).replace(/</g, '\\u003c');
