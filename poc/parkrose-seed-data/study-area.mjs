// Study area for the seed data, built in rings out from Parkrose (rings 0-2), then extended to the outer east (ring 3) using the city's official
// neighborhood layer (adjacency checked from the geometry with adjacent.mjs on 2026-11-26).
export const RINGS = {
  0: ['PARKROSE'],
  1: ['PARKROSE HEIGHTS', 'ARGAY TERRACE', 'SUMNER', 'MADISON SOUTH'],
  2: ['HAZELWOOD', 'MONTAVILLA', 'ROSE CITY PARK', 'ROSEWAY', 'CULLY', 'RUSSELL', 'WILKES', 'WOODLAND PARK', 'NORTH TABOR'],
  // Ring 3 (2026-11-28): the rest of the outer east. All of East Portland and Central Northeast, and the
  // Southeast Uplift neighborhoods east of about SE 50th. Woodstock and the inner east wait for a later pass.
  3: ['LENTS', 'MILL PARK', 'POWELLHURST-GILBERT', 'PLEASANT VALLEY', 'GLENFAIR', 'CENTENNIAL',
      'HOLLYWOOD', 'GRANT PARK', 'BEAUMONT-WILSHIRE', 'SUNDERLAND',
      'MT. TABOR', 'SOUTH TABOR', 'FOSTER-POWELL', 'MT. SCOTT-ARLETA', 'BRENTWOOD-DARLINGTON'],
  // Ring 4 (2026-11-28): the inner east, researched for the LLM seeding feature (decision 0020). The rest of
  // Southeast Uplift (Woodstock and closer in) and the Northeast Coalition of Neighborhoods.
  4: ['WOODSTOCK', 'REED', 'EASTMORELAND', 'ARDENWALD-JOHNSON CREEK', 'SELLWOOD-MORELAND', 'BROOKLYN', 'HOSFORD-ABERNETHY',
      'BUCKMAN', 'KERNS', 'LAURELHURST', 'SUNNYSIDE', 'RICHMOND', 'CRESTON-KENILWORTH',
      'BOISE', 'HUMBOLDT', 'ELIOT', 'LLOYD', 'KING', 'WOODLAWN', 'VERNON', 'SABIN', 'IRVINGTON', "SULLIVAN'S GULCH", 'ALAMEDA', 'CONCORDIA'],
  // Ring 5 (2026-12-01): downtown, across the river. The three central neighborhoods of Neighbors West/Northwest;
  // Goose Hollow and the rest of the west side wait for a later pass.
  5: ['PORTLAND DOWNTOWN', 'OLD TOWN', 'PEARL DISTRICT'],
  // Ring 6 (2026-12-01): the rest of the west side. Neighbors West/Northwest outside downtown, and the Southwest
  // coalition (SWCS in the city layer). Healy Heights only appears as an area shared with Southwest Hills.
  6: ['GOOSE HOLLOW', 'NORTHWEST DISTRICT', 'HILLSIDE', 'NORTHWEST HEIGHTS', 'ARLINGTON HEIGHTS', 'SYLVAN-HIGHLANDS', 'FOREST PARK', 'LINNTON', 'SOUTHWEST HILLS',
      'ARNOLD CREEK', 'ASHCREEK-CRESTWOOD', 'BRIDLEMILE', 'COLLINS VIEW', 'FAR SOUTHWEST', 'HAYHURST', 'HILLSDALE', 'HOMESTEAD', 'MAPLEWOOD',
      'MARKHAM', 'MARSHALL PARK', 'MULTNOMAH', 'SOUTH BURLINGAME', 'SOUTH PORTLAND', 'WEST PORTLAND PARK'],
};
export const STUDY_AREA = Object.values(RINGS).flat();
export const ringOf = (name) => Number(Object.keys(RINGS).find((r) => RINGS[r].includes(name)));

// The city layer also has shared-area polygons named "A/B". Include one when every part is in the study area.
export const inStudyArea = (name) => name.split('/').every((part) => STUDY_AREA.includes(part));
