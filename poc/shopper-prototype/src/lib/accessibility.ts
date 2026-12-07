// Accessibility details for the storefront builder: what to ask, how to measure, and plain guidance
// referenced to the 2010 ADA Standards for Accessible Design. This is a guide to help owners describe
// their shop accurately and spot easy improvements. It is NOT a legal compliance assessment.

export interface A11y {
  // Getting there
  parkingType: '' | 'own' | 'shared' | 'street' | 'none';
  parkingTotal: string; parkingAccessible: string; parkingVan: string;
  distanceFt: string; surface: '' | 'smooth' | 'uneven' | 'gravel'; curbRamp: '' | 'yes' | 'no';
  // Getting in
  entranceSteps: string; ramp: '' | 'none' | 'permanent' | 'portable'; rampRiseIn: string; rampLengthIn: string;
  altEntrance: string; doorWidthIn: string; doorType: '' | 'automatic' | 'button' | 'light' | 'heavy';
  vestibule: '' | 'yes' | 'no'; threshold: '' | 'flush' | 'low' | 'high';
  // Inside
  insideSteps: '' | 'none' | 'some' | 'upstairs'; insideStepsNote: string;
  aisleIn: string; aislesClear: '' | 'always' | 'mostly' | 'tight';
  counterIn: string; lowCounter: '' | 'yes' | 'no'; seating: '' | 'yes' | 'no';
  restroom: '' | 'none' | 'yes' | 'partial' | 'accessible'; restroomFeatures: string[];
  fittingRoom: '' | 'na' | 'yes' | 'partial' | 'accessible'; fittingFeatures: string[];
  // Help and sensory
  help: string[]; lighting: '' | 'bright' | 'mixed' | 'dim'; music: '' | 'none' | 'low' | 'loud'; quietHours: string;
  scents: '' | 'none' | 'some' | 'strong'; scentNote: string;
  notes: string;
}

export const EMPTY_A11Y: A11y = {
  parkingType: '', parkingTotal: '', parkingAccessible: '', parkingVan: '', distanceFt: '', surface: '', curbRamp: '',
  entranceSteps: '', ramp: '', rampRiseIn: '', rampLengthIn: '', altEntrance: '', doorWidthIn: '', doorType: '', vestibule: '', threshold: '',
  insideSteps: '', insideStepsNote: '', aisleIn: '', aislesClear: '', counterIn: '', lowCounter: '', seating: '', restroom: '', restroomFeatures: [], fittingRoom: '', fittingFeatures: [],
  help: [], lighting: '', music: '', quietHours: '', scents: '', scentNote: '', notes: '',
};

export const HELP_OPTIONS: Array<[string, string]> = [
  ['reach', 'Staff will reach or get items down from high shelves'],
  ['bring-out', 'Staff will bring items out to the car or the door'],
  ['bell', 'Call button or doorbell outside to ask for help'],
  ['phone', 'Call ahead and we will have items ready'],
  ['ramp-on-request', 'Portable ramp put out on request'],
  ['seating', 'A chair can be brought to you'],
  ['read-labels', 'Staff will read labels or prices aloud'],
  ['service-animals', 'Service animals welcome (required by law)'],
];

// What makes a customer restroom accessible (2010 ADA Standards, 603-606, for a single-user toilet room).
// [key, owner-facing label with the spec, short public label, core feature?]
export const RESTROOM_FEATURES: Array<[string, string, string, boolean]> = [
  ['same-level', 'On the same level as the shop, with no steps to reach it', 'step-free to reach', true],
  ['door32', 'Door at least 32 in clear when open', 'wide door', true],
  ['turning', 'Room to turn a wheelchair inside: a 60 in circle', 'room to turn a wheelchair', true],
  ['grab-bars', 'Grab bars beside and behind the toilet (side 42 in long, rear 36 in), 33 to 36 in high', 'grab bars', true],
  ['toilet-height', 'Toilet seat 17 to 19 in high, centered 16 to 18 in from the side wall', 'accessible-height toilet', true],
  ['sink', 'Sink with knee space underneath (27 in clear), rim no higher than 34 in', 'roll-under sink', true],
  ['levers', 'Faucet, soap and door hardware usable with one hand, no tight grip or twisting (levers)', 'lever handles', false],
  ['mirror', 'Mirror bottom edge no higher than 40 in', 'low mirror', false],
];
// What makes a fitting room accessible (2010 ADA Standards, 803 and 903).
export const FITTING_FEATURES: Array<[string, string, string, boolean]> = [
  ['same-level', 'On the same level as the shop, with no steps to reach it', 'step-free to reach', true],
  ['door32', 'Door or curtain opening at least 32 in clear', 'wide entry', true],
  ['turning', 'Room to turn a wheelchair inside: a 60 in circle', 'room to turn a wheelchair', true],
  ['bench', 'Bench fixed to the wall, at least 42 in long and 20 to 24 in deep, seat 17 to 19 in high', 'wall bench', true],
  ['hooks', 'Coat hooks and shelves within reach: 15 to 48 in high', 'low hooks', false],
  ['mirror', 'Full-length mirror visible from the bench', 'full-length mirror', false],
];

const num = (s: string) => (s.trim() === '' ? null : Number(s));

// 2010 ADA Standards, table 208.2: minimum accessible spaces by total spaces in a lot.
export function requiredAccessible(total: number): number {
  if (total <= 0) return 0;
  if (total <= 25) return 1;
  if (total <= 50) return 2;
  if (total <= 75) return 3;
  if (total <= 100) return 4;
  if (total <= 150) return 5;
  if (total <= 200) return 6;
  if (total <= 300) return 7;
  if (total <= 400) return 8;
  if (total <= 500) return 9;
  if (total <= 1000) return Math.ceil(total * 0.02);
  return 20 + Math.ceil((total - 1000) / 100);
}
// 208.2.4: at least one of every six accessible spaces must be van accessible.
export const requiredVan = (accessible: number) => (accessible > 0 ? Math.ceil(accessible / 6) : 0);

export type Level = 'good' | 'note' | 'below';
export interface Guide { level: Level; text: string }

// Guidance for a restroom or fitting room from its checked features.
function roomGuide(name: string, status: string, checked: string[], features: Array<[string, string, string, boolean]>): Guide | null {
  if (!status || status === 'none' || status === 'na') return null;
  const core = features.filter((f) => f[3]);
  const missing = core.filter(([k]) => !checked.includes(k));
  if (status === 'yes') return { level: 'below', text: `A ${name} that isn't accessible can be the reason someone can't stay long. Check the features below that you do have, and consider the low-cost ones (grab bars, lever handles, clearing space to turn).` };
  if (status === 'accessible' && missing.length) return { level: 'note', text: `An ADA-accessible ${name} has all of the starred features. Not checked yet: ${missing.map((f) => f[2]).join(', ')}. Until they're all checked, shoppers will see "described as accessible" with the features you've checked, not "ADA accessible."` };
  if (status === 'accessible') return { level: 'good', text: `All core features of an accessible ${name} are checked. Shoppers will see it listed as ADA accessible.` };
  return missing.length
    ? { level: 'note', text: `Partly accessible ${name}: shoppers will see exactly which features it has. Still missing: ${missing.map((f) => f[2]).join(', ')}.` }
    : { level: 'good', text: `Every core feature is checked. You could list this ${name} as ADA accessible.` };
}

// Guidance for each topic, given the current answers. Shown to the owner only.
export function guidance(a: A11y): Record<string, Guide | null> {
  const g: Record<string, Guide | null> = {};

  // Parking
  const total = num(a.parkingTotal), acc = num(a.parkingAccessible), van = num(a.parkingVan);
  if (a.parkingType === 'own' && total) {
    const need = requiredAccessible(total), needVan = requiredVan(need);
    if (acc == null) g.parking = { level: 'note', text: `A lot with ${total} spaces should have at least ${need} accessible space${need > 1 ? 's' : ''}, ${needVan} of them van-accessible.` };
    else if (acc < need) g.parking = { level: 'below', text: `A lot with ${total} spaces should have at least ${need} accessible space${need > 1 ? 's' : ''} (ADA table 208.2). Restriping a space with a marked access aisle is usually a low-cost fix.` };
    else if (van != null && van < needVan) g.parking = { level: 'below', text: `At least ${needVan} of the accessible spaces should be van-accessible: 11 ft wide with a 5 ft aisle, or 8 ft with an 8 ft aisle, plus 98 in of vertical clearance.` };
    else g.parking = { level: 'good', text: `Meets the minimum count for a ${total}-space lot. Accessible spaces need a marked access aisle (5 ft for cars) and a sign.` };
  } else if (a.parkingType === 'street' || a.parkingType === 'none') {
    g.parking = { level: 'note', text: 'With street parking only, say how close the nearest marked accessible street space or loading zone is, and whether there is a curb ramp nearby.' };
  } else g.parking = null;

  // Route to the door
  const dist = num(a.distanceFt);
  if (dist != null || a.surface || a.curbRamp) {
    if (a.surface === 'gravel' || a.surface === 'uneven') g.route = { level: 'below', text: 'Accessible routes should be firm, stable and slip-resistant, with level changes under 1/4 in. Loose gravel and cracked pavement stop many wheelchairs and walkers. Name a smoother way in if there is one.' };
    else if (a.curbRamp === 'no') g.route = { level: 'below', text: 'Without a curb ramp, people using wheelchairs or scooters can\'t get from the street or lot onto the sidewalk. Say where the nearest curb ramp is.' };
    else if (dist != null && dist > 200) g.route = { level: 'note', text: `${dist} ft is a long way for someone who walks with difficulty. A drop-off spot near the door, or an offer to bring items out, helps.` };
    else g.route = { level: 'good', text: 'A short, smooth route. Keep it clear of sandwich boards, planters and bike racks.' };
  } else g.route = null;

  // Entrance steps and ramp
  const steps = num(a.entranceSteps), rise = num(a.rampRiseIn), len = num(a.rampLengthIn);
  if (steps === 0) g.entrance = { level: 'good', text: 'A step-free entrance: the single most important accessibility fact for wheelchair and walker users. Say so clearly.' };
  else if (steps != null && steps > 0) {
    if (a.ramp === 'permanent' && rise && len) {
      const ratio = len / rise;
      g.entrance = ratio >= 12
        ? { level: 'good', text: `Ramp slope about 1:${ratio.toFixed(1)}, within the 1:12 maximum.${rise > 6 ? ' Ramps rising more than 6 in need handrails on both sides.' : ''}${rise > 30 ? ' Runs rising more than 30 in need a level landing.' : ''}` }
        : { level: 'below', text: `Ramp slope about 1:${ratio.toFixed(1)}, steeper than the 1:12 maximum (1 in of rise per 12 in of length). Steep ramps are hard to climb and dangerous to come down; say so, and offer help.` };
    } else if (a.ramp === 'permanent') g.entrance = { level: 'note', text: 'Measure the ramp\'s rise and length so we can work out its slope. The maximum is 1:12.' };
    else if (a.ramp === 'portable') g.entrance = { level: 'note', text: 'A portable ramp helps, if people know how to ask. Add a call button or a sign with your phone number at the step, and keep the ramp near the door.' };
    else g.entrance = { level: 'below', text: `${steps} step${steps > 1 ? 's' : ''} with no ramp keeps out most wheelchair and scooter users. Cheapest fixes: a portable ramp (for 1 or 2 steps), a call button outside, and an offer to serve people at the door.` };
  } else g.entrance = null;

  // Door
  const door = num(a.doorWidthIn);
  if (door != null) {
    if (door >= 32) g.door = { level: 'good', text: `${door} in meets the 32 in minimum clear width for doors.` };
    else if (door >= 28) g.door = { level: 'below', text: `${door} in is below the 32 in minimum clear width. Many wheelchairs are 25 to 30 in wide, not counting hands on the wheels. Offset hinges can add about 2 in without replacing the door.` };
    else g.door = { level: 'below', text: `${door} in is too narrow for most wheelchairs (32 in is the minimum). Say so clearly, and offer service at the door.` };
  } else g.door = null;
  if (a.doorType === 'heavy') g.doorType = { level: 'below', text: 'Heavy doors are one of the most common barriers. The ADA limit for interior doors is 5 lbf of push or pull. Propping the door open in good weather, adjusting the closer, or a push-button opener all help.' };
  else if (a.doorType === 'automatic' || a.doorType === 'button') g.doorType = { level: 'good', text: 'Automatic and push-button doors work for nearly everyone. Mention where the button is.' };
  else g.doorType = null;
  if (a.threshold === 'high') g.threshold = { level: 'below', text: 'Thresholds should be no more than 1/2 in high, beveled if over 1/4 in. A small threshold ramp is an inexpensive fix.' };
  else if (a.threshold) g.threshold = { level: 'good', text: 'A flush or low threshold (1/2 in or less) is fine.' };
  else g.threshold = null;

  // Inside
  if (a.insideSteps === 'some' || a.insideSteps === 'upstairs') g.insideSteps = { level: 'note', text: 'Say which areas need steps and what\'s there, and offer to bring items down. Shoppers can then decide before they come.' };
  else if (a.insideSteps === 'none') g.insideSteps = { level: 'good', text: 'Everything on one level. Worth saying.' };
  else g.insideSteps = null;
  const aisle = num(a.aisleIn);
  if (aisle != null) {
    if (aisle >= 36) g.aisle = { level: 'good', text: `${aisle} in meets the 36 in guideline for routes through the store. A 60 in clear circle somewhere, often at the counter, lets wheelchair users turn around.` };
    else if (aisle >= 32) g.aisle = { level: 'note', text: `${aisle} in works for short stretches (up to 24 in long). Aisles that run longer should be 36 in.` };
    else g.aisle = { level: 'below', text: `${aisle} in is too narrow for a wheelchair (36 in is the guideline, and 32 in only for short stretches). Say which areas are tight, and offer to bring items to the customer.` };
  } else g.aisle = null;
  if (a.aislesClear === 'tight') g.aislesClear = { level: 'below', text: 'Boxes, displays and stock in aisles narrow them more than the shelving does. A daily clear-the-aisles habit is free.' };
  else g.aislesClear = null;
  const counter = num(a.counterIn);
  if (counter != null) {
    if (counter <= 36 || a.lowCounter === 'yes') g.counter = { level: 'good', text: 'A checkout counter (or a section of it) no higher than 36 in works for seated customers.' };
    else g.counter = { level: 'below', text: `At ${counter} in, seated customers can't see over or reach the counter. Accessible sales counters have a section no higher than 36 in and at least 36 in long. A handheld card reader is an easy partial fix.` };
  } else g.counter = null;
  g.restroom = roomGuide('restroom', a.restroom, a.restroomFeatures, RESTROOM_FEATURES);
  g.fittingRoom = roomGuide('fitting room', a.fittingRoom, a.fittingFeatures, FITTING_FEATURES);

  // Scents
  if (a.scents === 'strong') g.scents = { level: 'below', text: 'Strong scents from candles, incense, soaps, perfume or air fresheners can trigger migraines, asthma and chemical sensitivities, and keep some people out entirely. Keeping scented stock in one closed area, skipping air fresheners and plug-ins, and saying so here all help.' };
  else if (a.scents === 'some') g.scents = { level: 'note', text: 'Say where the scented products are (for example "candles in the back corner"), so people with sensitivities can plan or ask for items to be brought out.' };
  else if (a.scents === 'none') g.scents = { level: 'good', text: 'Fragrance-free is worth stating clearly: it\'s a deciding factor for people with chemical sensitivities, and few shops say it.' };
  else g.scents = null;

  return g;
}

// Short public facts for the shop page. Facts only, no compliance judgments.
export function publicFacts(a: A11y): Array<{ group: string; items: string[] }> {
  const out: Array<{ group: string; items: string[] }> = [];
  const there: string[] = [];
  if (a.parkingType === 'own') there.push(`Own lot${a.parkingTotal ? ` (${a.parkingTotal} spaces)` : ''}${a.parkingAccessible ? `, ${a.parkingAccessible} accessible${a.parkingVan && Number(a.parkingVan) > 0 ? ` (${a.parkingVan} van)` : ''}` : ''}`);
  if (a.parkingType === 'shared') there.push(`Shared lot${a.parkingAccessible ? `, ${a.parkingAccessible} accessible space${Number(a.parkingAccessible) === 1 ? '' : 's'}` : ''}`);
  if (a.parkingType === 'street') there.push('Street parking only');
  if (a.distanceFt) there.push(`About ${a.distanceFt} ft from parking to the door`);
  if (a.surface) there.push({ smooth: 'Smooth, paved route', uneven: 'Uneven or cracked pavement', gravel: 'Gravel route' }[a.surface]);
  if (a.curbRamp === 'yes') there.push('Curb ramp nearby');
  if (a.curbRamp === 'no') there.push('No curb ramp nearby');
  if (there.length) out.push({ group: 'Getting there', items: there });

  const inn: string[] = [];
  const steps = num(a.entranceSteps);
  if (steps === 0) inn.push('No steps at the entrance');
  else if (steps != null) inn.push(`${steps} step${steps > 1 ? 's' : ''} at the entrance${a.ramp === 'permanent' ? ', with a ramp' : a.ramp === 'portable' ? ', portable ramp available' : ''}`);
  if (a.altEntrance) inn.push(`Step-free entrance: ${a.altEntrance}`);
  if (a.doorWidthIn) inn.push(`Door ${a.doorWidthIn} in wide`);
  if (a.doorType) inn.push({ automatic: 'Automatic door', button: 'Push-button door opener', light: 'Door is light to open', heavy: 'Heavy door' }[a.doorType]);
  if (a.vestibule === 'yes') inn.push('Two doors (vestibule)');
  if (a.threshold === 'high') inn.push('Raised threshold');
  if (inn.length) out.push({ group: 'Getting in', items: inn });

  const inside: string[] = [];
  if (a.insideSteps === 'none') inside.push('All on one level');
  if (a.insideSteps === 'some') inside.push(`Some areas up or down steps${a.insideStepsNote ? `: ${a.insideStepsNote}` : ''}`);
  if (a.insideSteps === 'upstairs') inside.push(`Upper floor by stairs only${a.insideStepsNote ? `: ${a.insideStepsNote}` : ''}`);
  if (a.aisleIn) inside.push(`Narrowest aisle about ${a.aisleIn} in`);
  if (a.aislesClear === 'tight') inside.push('Aisles can get crowded with stock');
  if (a.counterIn) inside.push(a.lowCounter === 'yes' ? 'Lowered checkout counter' : `Counter ${a.counterIn} in high`);
  if (a.seating === 'yes') inside.push('Seating to rest');
  const featureList = (checked: string[], features: Array<[string, string, string, boolean]>) => features.filter(([k]) => checked.includes(k)).map((f) => f[2]).join(', ');
  // "ADA accessible" only when every core feature is checked; otherwise list what's actually there.
  const allCore = (checked: string[], features: Array<[string, string, string, boolean]>) => features.filter((f) => f[3]).every(([k]) => checked.includes(k));
  if (a.restroom === 'accessible') inside.push(allCore(a.restroomFeatures, RESTROOM_FEATURES)
    ? 'ADA-accessible customer restroom'
    : `Customer restroom, described as accessible${a.restroomFeatures.length ? `: ${featureList(a.restroomFeatures, RESTROOM_FEATURES)}` : ''}`);
  if (a.restroom === 'partial') inside.push(`Customer restroom, partly accessible${a.restroomFeatures.length ? `: ${featureList(a.restroomFeatures, RESTROOM_FEATURES)}` : ''}`);
  if (a.restroom === 'yes') inside.push('Customer restroom (not accessible)');
  if (a.restroom === 'none') inside.push('No customer restroom');
  if (a.fittingRoom === 'accessible') inside.push(allCore(a.fittingFeatures, FITTING_FEATURES)
    ? 'ADA-accessible fitting room'
    : `Fitting room, described as accessible${a.fittingFeatures.length ? `: ${featureList(a.fittingFeatures, FITTING_FEATURES)}` : ''}`);
  if (a.fittingRoom === 'partial') inside.push(`Fitting room, partly accessible${a.fittingFeatures.length ? `: ${featureList(a.fittingFeatures, FITTING_FEATURES)}` : ''}`);
  if (a.fittingRoom === 'yes') inside.push('Fitting room (not accessible)');
  if (inside.length) out.push({ group: 'Inside', items: inside });

  const help = a.help.map((h) => HELP_OPTIONS.find(([k]) => k === h)?.[1]).filter(Boolean) as string[];
  if (a.lighting) help.push({ bright: 'Bright lighting', mixed: 'Lighting varies', dim: 'Dim lighting' }[a.lighting]);
  if (a.music) help.push({ none: 'No background music', low: 'Quiet background music', loud: 'Music can be loud' }[a.music]);
  if (a.quietHours) help.push(`Quieter times: ${a.quietHours}`);
  if (a.scents) help.push({ none: 'Fragrance-free', some: 'Some scented products', strong: 'Strong scents (candles, soaps or similar)' }[a.scents] + (a.scentNote ? `: ${a.scentNote}` : ''));
  if (help.length) out.push({ group: 'Help and sensory', items: help });
  // "Service animals welcome" is pre-checked (it's the law); on its own it doesn't mean the owner described access.
  if (out.length === 1 && out[0].group === 'Help and sensory' && out[0].items.length === 1 && a.help.length === 1 && a.help[0] === 'service-animals') return [];
  return out;
}

// How complete the accessibility answers are (for the builder's progress meter).
export function a11yAnswered(a: A11y) {
  const keys: Array<keyof A11y> = ['parkingType', 'distanceFt', 'entranceSteps', 'doorWidthIn', 'doorType', 'insideSteps', 'aisleIn', 'counterIn'];
  const done = keys.filter((k) => String(a[k] ?? '').trim() !== '').length;
  return { done, total: keys.length };
}
