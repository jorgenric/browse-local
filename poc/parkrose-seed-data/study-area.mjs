// Study area for the seed data, built in rings out from Parkrose using the city's official
// neighborhood layer (adjacency checked from the geometry with adjacent.mjs on 2026-11-26).
export const RINGS = {
  0: ['PARKROSE'],
  1: ['PARKROSE HEIGHTS', 'ARGAY TERRACE', 'SUMNER', 'MADISON SOUTH'],
  2: ['HAZELWOOD', 'MONTAVILLA', 'ROSE CITY PARK', 'ROSEWAY', 'CULLY', 'RUSSELL', 'WILKES', 'WOODLAND PARK', 'NORTH TABOR'],
};
export const STUDY_AREA = Object.values(RINGS).flat();
export const ringOf = (name) => Number(Object.keys(RINGS).find((r) => RINGS[r].includes(name)));

// The city layer also has shared-area polygons named "A/B". Include one when every part is in the study area.
export const inStudyArea = (name) => name.split('/').every((part) => STUDY_AREA.includes(part));
