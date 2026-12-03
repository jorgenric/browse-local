import { describe, expect, it } from 'vitest';
import { jsonLdText, storeJsonLd } from './schema-org.ts';

describe('storeJsonLd', () => {
  it('describes a store with its address, location and hours', () => {
    const d = storeJsonLd({
      name: 'Mill Hardware',
      url: 'https://example.org/shop/mill-hardware/',
      streetNumber: 120,
      street: 'Main Street',
      city: 'Riverton',
      region: 'OR',
      postcode: '97000',
      country: 'us',
      phone: '555-0100',
      lat: 44,
      lon: -121,
      hours: 'Mo-Fr 08:00-18:00; Su off',
    });
    expect(d).toMatchObject({
      '@type': 'Store',
      name: 'Mill Hardware',
      telephone: '555-0100',
      address: { streetAddress: '120 Main Street', addressCountry: 'US' },
      geo: { latitude: 44 },
    });
    expect(d.openingHoursSpecification).toHaveLength(5);
    expect((d.openingHoursSpecification as Array<{ opens: string; closes: string }>)[0]).toMatchObject({
      opens: '08:00',
      closes: '18:00',
    });
  });
  it('leaves out what it does not know', () => {
    expect(storeJsonLd({ name: 'Studio', url: 'https://example.org/shop/studio/' })).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Store',
      name: 'Studio',
      url: 'https://example.org/shop/studio/',
    });
  });
  it('can be embedded in HTML safely', () => {
    expect(jsonLdText({ name: '</script><script>alert(1)' })).not.toContain('</script>');
  });
});
