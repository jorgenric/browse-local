import { describe, expect, it } from 'vitest';
import { categoryForOsm, classifyOsm, DEFAULT_CATEGORY_KINDS, isIndependent } from './fit.ts';

describe('classifyOsm', () => {
  it('lists independent shops selling online-substitutable goods', () => {
    expect(classifyOsm({ shop: 'doityourself', name: 'Parkrose Hardware' })).toMatchObject({
      fit: 'core',
      chain: false,
    });
    expect(classifyOsm({ shop: 'gems;fossils', name: "Ed's House of Gems" }).fit).toBe('core');
  });
  it('leaves out chains, services and project work', () => {
    expect(classifyOsm({ shop: 'hardware', name: 'Big Box', brand: 'Big Box' })).toMatchObject({
      fit: 'out',
      chain: true,
    });
    expect(classifyOsm({ shop: 'hairdresser', name: 'Clips' }).fit).toBe('out');
    expect(classifyOsm({ shop: 'kitchen', name: 'Kitchen Works' }).fit).toBe('out');
    expect(classifyOsm({ shop: 'furniture', name: 'Granite Countertops Plus' }).fit).toBe('out');
    expect(classifyOsm({ shop: 'gift', name: 'Green Leaf Dispensary' }).fit).toBe('out');
  });
  it('sends fresh food, restricted goods, makers and markets to a person', () => {
    expect(classifyOsm({ shop: 'bakery', name: 'Posies' }).fit).toBe('review');
    expect(classifyOsm({ shop: 'alcohol', name: 'Bottle Shop' }).fit).toBe('review');
    expect(classifyOsm({ craft: 'pottery', name: 'Clay Works' }).fit).toBe('review');
    expect(classifyOsm({ amenity: 'marketplace', name: 'Saturday Market' }).fit).toBe('review');
  });
  it('treats trades as services', () => {
    expect(classifyOsm({ craft: 'plumber', name: 'Pipes Inc' }).fit).toBe('out');
  });
  it('sends unnamed or unknown places to a person', () => {
    expect(classifyOsm({ shop: 'books' })).toMatchObject({ fit: 'review', reason: expect.stringContaining('no name') });
    expect(classifyOsm({ shop: 'mystery', name: 'Mystery Shop' }).fit).toBe('review');
  });
});

describe('categories for map kinds', () => {
  it('maps kinds to the default categories', () => {
    expect(categoryForOsm('doityourself', undefined)).toBe('tools');
    expect(categoryForOsm('kitchen', undefined)).toBe('tools'); // project work sits with cabinets, not kitchenware
    expect(categoryForOsm(undefined, 'coffee_roaster')).toBe('food');
    expect(categoryForOsm(undefined, 'potter')).toBe('crafts');
    expect(categoryForOsm('mystery', undefined)).toBeNull();
  });
  it('maps every kind to one category only', () => {
    const all = Object.values(DEFAULT_CATEGORY_KINDS).flat();
    expect(new Set(all).size).toBe(all.length);
  });
  it('uses an instance’s own mapping when given', () => {
    expect(categoryForOsm('wool', undefined, { fiber: ['wool', 'fabric'] })).toBe('fiber');
  });
});

describe('isIndependent', () => {
  it('allows up to five locations, never brands or subsidiaries', () => {
    expect(isIndependent({ locations: 5 })).toBe(true);
    expect(isIndependent({ locations: 6 })).toBe(false);
    expect(isIndependent({ brand: 'Big Box' })).toBe(false);
    expect(isIndependent({ locations: 1, ownedByLargerCompany: true })).toBe(false);
    expect(isIndependent({})).toBe(true);
  });
});
