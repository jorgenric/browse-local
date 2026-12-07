# 0009: Areas between city and neighborhood, from Portland's district coalitions

- Status: accepted as default; confirm the names and the coalitions' status before launch (C-19); shoppers now see this layer as "districts" ([decision 0019](0019-districts.md)); URLs no longer start with the state code ([decision 0025](0025-state-instances-and-top-level.md))
- Date: 2026-11-27
- Decided by: Eric
- Builds on: the optional "district" level in [decision 0003](0003-region-defaults.md)

## Context

The prototype's city page was titled "Window shopping, East Portland," but its seven neighborhoods with pages actually fall into three of the city's official groupings. A Portland-wide service will have about 95 neighborhoods, too many to browse as one list, so it needs a level between city and neighborhood. Decision 0003 allows an optional district level there, but didn't say what it should follow.

Three existing divisions were considered:

| | Sextants (N, NE, SE, SW, NW, S) | District coalitions (7) | City council districts (4) |
| --- | --- | --- | --- |
| Familiar to shoppers | Very: they're in every address | Partly | Not much: new in 2025 |
| Each neighborhood fits in exactly one | No: Montavilla straddles Burnside | Yes | No: the lines cut through neighborhoods |
| Stable | Yes | Fairly; city funding for coalitions has been changing | Yes |

## Decision

- **Areas follow Portland's seven district coalitions.** Every neighborhood association belongs to exactly one, so the tree stays clean: Oregon › Portland › Southeast › Montavilla. The neighborhood boundary data already records each neighborhood's coalition.
- **Shoppers call them "sections"**, not "areas," which read as vague next to "neighborhoods." ("Districts" was rejected because it collides with the city council districts and with business districts.)
- **Each section has a plain name:** East Portland, Central Northeast, Southeast, Northeast, North, Northwest & Downtown, and Southwest. The official coalition name is shown on the area page as the source.
- **URLs nest:** `/or/portland/<area>/` for the area and `/or/portland/<area>/<neighborhood>/` for a neighborhood. Featured streets stay beside the tree at `/or/portland/streets/<slug>/` ([decision 0008](0008-neighborhoods-first-featured-streets.md)).
- **Area pages have the same shape as neighborhood pages:**
  - Highlights, then Find a shop with search and the category filter
  - a street view that goes neighborhood by neighborhood, then street by street; its picker chooses an area, a neighborhood or a street
  - the area's neighborhoods, each on the same card listing all its shops, whether or not it has its own page
  - featured streets, a map and a follow sign-up
- **The city page** offers Sections, Neighborhoods (grouped by section) and Featured streets side by side, and its map is tinted by section.
- **Sextants become a filter, not a level.** They come from addresses, so a filter such as "NE only" can work anywhere, even inside a neighborhood that straddles Burnside. (Not yet built.)
- **The minimum page size applies to areas too.** In practice every coalition has well over five shops.

## Consequences

- Breadcrumbs and URLs gain a level. Neighborhood URLs change, which is fine before launch.
- Each area gets its own highlights, digest and, under decision 0004, a natural layer of regional admins between city and neighborhood.
- Area names need a check with the coalitions and residents: "Northwest & Downtown," for instance, is a guess at a plain name. If the city restructures or drops the coalitions, the areas can keep their current boundaries as Window Walk's own regions; only the source note changes.
- Outside Portland, cities without coalitions can skip the area level, as decision 0003 already allows.
