// What Browse Local lists and doesn't (decisions 0001, 0002, 0016, 0017), shared by the "Who it's for" guide
// and the LLM seeding prompt so they never drift apart.
export const DOESNT_FIT: [string, string][] = [
  ['Chains and franchises', 'or anyone with more than five locations, or owned by a larger company'],
  ['Services', 'salons, repair-only shops, auto repair, cleaners, tattoo studios'],
  ['Project work, built or installed to order', 'kitchen remodeling, cabinetry, countertops, custom blinds, HVAC, flooring installation'],
  ['Restaurants, cafés and bars', 'unless you also sell packaged goods to take home'],
  ['Tobacco, vape, liquor and cannabis shops', ''],
];
export const CASE_BY_CASE = ['Bakeries, delis and other fresh food', 'Repair shops that also sell goods', 'Online-first sellers with a local counter', 'Single-brand dealers'];
