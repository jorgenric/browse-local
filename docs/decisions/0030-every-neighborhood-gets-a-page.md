# 0030: Every neighborhood with a shop gets its own page

- Status: accepted
- Date: 2026-12-02
- Decided by: Eric
- Changes: the minimum size for neighborhood pages in [decision 0003](0003-region-defaults.md) (five published, eligible shops)

## Context

Under decision 0003, a neighborhood got its own page at five shops; smaller ones showed as a card and a stretch of street view on their district's page. With the west side added, many neighborhoods fell below the line. Clicking one on the city map, or its card on a district page, jumped to a spot on the district page, when shoppers expect the neighborhood's own page.

## Decision

- Every neighborhood with at least one published, eligible shop gets its own page, with the same layout as larger ones: map, street view, search, Collections and Follow.
- Neighborhoods with no shops get no page. They still appear on the district page's map.
- Districts, shopping blocks and Featured places are unchanged: a shopping block still needs five shops in about ten blocks (decision 0028), and Collections still need three fitting shops on a page.

## Consequences

- Every neighborhood link on the city map and every neighborhood card goes to a neighborhood page, so navigation is predictable.
- Small neighborhoods have thin pages: a few shops, often no Collection. Their pages say so plainly rather than padding them.
- Small neighborhoods join the Featured places pool. Most land in its quiet pool (decision 0028), which is what that pool is for.
- More pages to build: 64 neighborhood pages for the prototype's Portland data. That's small for a city-sized instance (decision 0029).
