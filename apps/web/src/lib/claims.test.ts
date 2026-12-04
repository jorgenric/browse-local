import { describe, expect, it } from 'vitest';
import { methodsFor, shopDomain } from './claims.ts';
import { maskPhone } from './phone.ts';

describe('claim methods', () => {
  it('uses the website domain only when it is the shop’s own', () => {
    expect(shopDomain('https://www.millhardware.example.org/about')).toBe('millhardware.example.org');
    expect(shopDomain('https://www.facebook.com/millhardware')).toBeNull();
    expect(shopDomain('https://mill.square.site/')).toBeNull();
    expect(shopDomain('https://millhardware.etsy.com/')).toBeNull();
    expect(shopDomain(null)).toBeNull();
  });
  it('offers phone only with a number on record, masked', () => {
    expect(
      methodsFor({ id: '1', slug: 's', name: 'S', phone: '(541) 555-0120', website: null, pageStatus: 'stub' }),
    ).toEqual({ phone: '(541) •••-••20', domain: null });
  });
  it('masks all but the area code and last two digits', () => {
    expect(maskPhone('(541) 555-0120')).toBe('(541) •••-••20');
    expect(maskPhone('+1 503-256-3103')).toBe('+1 50•-•••-••03');
  });
});
