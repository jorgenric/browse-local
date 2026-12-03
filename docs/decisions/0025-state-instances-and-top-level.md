# 0025: One instance per state; shoppers start at the broadest level configured

- Status: superseded in part by [0029](0029-one-community-per-instance.md): one community per instance, no larger than a city, instead of one instance per state. Where shoppers start, and URLs that don't change as the site widens, still stand; addresses now start below the city ([0035](0035-page-addresses-without-the-city.md)).
- Date: 2026-11-29
- Decided by: Eric
- Settles: C-07
- Changes: the state level in the concept doc's region table; featured streets in [decision 0008](0008-neighborhoods-first-featured-streets.md) (a street can be an instance's top level); new-city approval in [decision 0003](0003-region-defaults.md)

## Context

Browse Local is open source (AGPL-3.0, [decision 0006](0006-stack-and-license.md)) so that communities beyond Portland can use it. C-07 asked whether growth means one shared service, separate instances, or both. The working assumption was one shared Oregon service, with self-hosting available.

A second question followed from it: what shoppers see first. A small community might set up only one street, or one neighborhood. Showing them a state page, then a city page with one entry, then a neighborhood page with one entry, would be empty clicks.

## Decision

**Instances**

- **A deployed instance covers one state.** It's a standalone service: its own database, admins, home organization and terms of use.
- **One instance per state is the norm.** The first community in a state to deploy starts that state's instance. Later communities in the same state join it as new cities, with their own admins and home organization, rather than running their own. Separate instances in one state remain technically possible, but aren't supported for syncing.
- **Any community in any state can start its state's instance.** Nothing in the software assumes Oregon. State-specific settings are configured per instance (see below).

**What shoppers see first**

- **The state is the instance's root, and shoppers never pick it.** There's no state page or state choice, and the state doesn't appear in breadcrumbs. It still exists for admins: super admins (T-18) act at the state level.
- **Shoppers start at the broadest level that offers a real choice.** Levels below the state are city, district, neighborhood and street. Any level with only one entry is skipped in navigation and becomes the site's context instead (its name in the header and page titles).
  - Several cities: the home page lists the cities.
  - One city with several districts: the home page is the city, listing its districts.
  - One city with one district: the home page is that district, listing its neighborhoods, with the city as context.
  - One city, no districts: the home page is the city, listing its neighborhoods.
  - One neighborhood: the home page is that neighborhood, with its street view.
  - Only one street configured: the home page is that street. This is the one case where a featured street (decision 0008) is the top of the site.
- **The site widens on its own.** When a second city, district or neighborhood is added, the level above gains a page and becomes the starting point. No setting needs changing.
- **URLs don't change when levels are skipped or added.** Every page keeps its full path below the state (for example `/portland/east-portland/montavilla/`), so links, window posters and QR codes keep working when the site widens. The state code is dropped from URLs, since each instance is one state.

**Configured per instance**

- the state's name and code
- the business registry used to confirm independence (Oregon's Secretary of State registry for Oregon)
- boundary data sources, and the community's districts and neighborhoods (decisions 0018 and 0019)
- the terms of use, including the governing law and court (T-23)
- the home organization and the first super admins

Project-wide rules stay the same in every instance unless changed through the project: eligibility (0001, 0016, 0017), independence and the five-location limit (0002, 0021), and claims (0024).

**Admins**

- Super admins (T-18) cover the whole instance, which is the whole state.
- Admin home areas (decision 0011) can be any configured level: a city, a district, a neighborhood or a street.
- A new city joining the instance is approved by the instance's super admins, replacing decision 0003's "two state-level admins."

## Consequences

- C-07 is settled: separate instances, one per state. Who governs a state's instance is up to the community that starts it and its home organization, not the Portland project.
- The concept doc's state level ("statewide themes and seasonal collections; entry point to cities") no longer applies to shoppers. Instance-wide themes can still appear on whatever the home page is.
- Searching or syncing across states (Phase 3) would connect separate instances. That's out of scope for now.
- The prototype is configuration-driven (T-24): `src/data/instance.json` holds the state's settings, pages live at `/<city>/...` with redirects from the old `/or/...` addresses, and the starting level is computed in `src/lib/nav.ts`. A `scope` setting tries smaller instances with the same data. The prototype's data covers one city, so the several-cities case is checked by `scripts/test-nav.ts` but has no city-list page yet.
- A street-only instance still needs a city record behind it for addresses and geocoding; the city just isn't shown as a choice.
