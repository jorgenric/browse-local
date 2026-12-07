# 0029: One community per instance, no larger than a city, and easy to redeploy

- Status: accepted
- Date: 2026-12-01
- Decided by: Eric
- Supersedes: the state instance in [decision 0025](0025-state-instances-and-top-level.md) (where shoppers start, and URLs that don't change as the site widens, still stand)
- Changes: new-city approval in [decision 0003](0003-region-defaults.md); the state level in the concept doc; super admins' reach in [decision 0026](0026-super-admins-and-emergency-actions.md)

## Context

Decision 0025 made each instance a state, with cities joining their state's instance. The prototype now covers most of Portland, and the overhead of growing one deployment across many cities doesn't make sense: cross-city governance, approvals for new cities, state-wide pages, and data and page sizes that keep growing. Communities are better served by running their own copy.

## Decision

**One community per instance**

- An instance serves one community, no larger than a city: a whole city, a district or a few neighborhoods, or a single street.
- There's no state or multi-city level: no state page, no city picker, and no state in breadcrumbs or page addresses.
- The state stays in the settings only as part of the community's address: for geocoding, the business registry used to confirm independence, and the terms' governing law.
- Where shoppers start is unchanged from decision 0025: the broadest level that offers a real choice, with levels that have one entry skipped.

**Portable and easy to redeploy**

- Interested cities take the code and spin up their own instance. Setting one up should be configuration and data, not code changes:
  - instance settings: name, address context, business registry, time zone, boundary source, home organization, first super admins
  - the community's districts and neighborhoods (decisions 0018 and 0019), with optional boundaries
  - categories (decision 0027)
  - shops seeded with the LLM prompt or the seed pipeline, in the `browse-local-seed/1` format (decision 0020)
- Nothing Portland-specific belongs in the code. What a community changes lives in data and settings files, documented for whoever sets up the next instance.
- Each instance is run and governed by its own community and home organization.

**Links between communities**

- Each instance lists other communities' Browse Local sites in its settings, shown on every page (the footer). Links are added by each instance's admins; there's no central registry for now.

## Consequences

- C-07 is settled again: separate instances, one per community, instead of one per state.
- Decision 0003's approval of new cities by state-level admins no longer applies; a new city starts its own instance.
- Super admins (decision 0026) cover one community's instance.
- Data and pages stay city-sized, which keeps static builds and in-page search workable for longer.
- Setup becomes a product of its own: a setup guide, sample settings, and checks that a fresh instance builds with only its own data. That work is T-26.
- Searching across communities would mean connecting separate instances. That's out of scope; links between sites come first.
- The prototype: the multi-city level, the home page's city list and the `/or/...` redirects are gone; `instance.json` has `otherCommunities` for links to other sites; `src/lib/nav.ts` works on one community. Page addresses keep the city slug (`/portland/...`) for now; dropping it is an open question for the production build.
