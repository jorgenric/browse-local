# 0035: Page addresses start below the city

- Status: accepted as default
- Date: 2026-12-02
- Decided by: Eric (defaults proposed by Claude)
- Changes: the `/<city>/...` addresses in [decision 0025](0025-state-instances-and-top-level.md)

## Context

The prototype's addresses start with the city: `/portland/southeast/montavilla/`, `/portland/streets/se-stark/`. Since each instance is one community ([decision 0029](0029-one-community-per-instance.md)), the city part repeats what the site's own address already says. Addresses go on QR window posters, so they need to be settled before the first poster is printed.

## Decision

- Addresses start below the city:
  - districts: `/southeast/`
  - neighborhoods: `/southeast/montavilla/`
  - shopping blocks: `/streets/se-stark/`
  - shops: `/shop/<slug>/`, as now
  - the city page is the home page, `/`, when the city is where shoppers start
- Every page keeps its full path below the city even when a level is skipped (decision 0025), so addresses don't change when the site widens.
- Names that pages use (`shop`, `streets`, `search`, `admin`, `add`, `suggest`, `signin`, `activity`, `terms`, `credits`) are reserved: no district can take one as its slug.
- When a district or neighborhood is renamed, its old address redirects to the new one, as aliases keep shops attached today (decision 0018).

## Consequences

- Shorter addresses on posters, links and QR codes.
- The production routes differ from the prototype's; the prototype keeps `/portland/...` and isn't changed.
- Address changes after launch only ever add redirects.
