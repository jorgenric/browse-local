# 0008: Neighborhoods first; corridors become optional featured streets

- Status: accepted; a featured street can be an instance's top level when nothing broader is configured ([decision 0025](0025-state-instances-and-top-level.md)); featured streets are now found in the shop data and featured by a calculation, alongside neighborhoods ([decision 0028](0028-featured-places-and-likes.md))
- Date: 2026-11-27
- Decided by: Eric
- Settles: C-17
- Supersedes: the corridor level and corridor approvals in [decision 0003](0003-region-defaults.md)

## Context

Decision 0003 made the corridor the lowest place level, and the walk-a-street view belonged to corridors. The shopper prototype showed three problems with that:

- **Corridors cross neighborhood lines.** NE Sandy runs from Rose City Park into Roseway, and NE Halsey from Hazelwood into Parkrose Heights. They don't fit a tree where each place has one parent (C-17).
- **Someone has to define every corridor** (street, start and end, name, blurb) before a street view exists. That's admin work for each one, and areas without a defined corridor get no street view.
- **Shoppers rarely walk a corridor.** Most visits are for one shop, or two, for a particular purpose. The point is to introduce shoppers to shops, not to model a street's geography exactly.

## Decision

- **Places are state, city and neighborhood.** The corridor level is dropped from the places tree. Optional metro, county and district levels stay as in decision 0003.
- **Every neighborhood with a page gets a street view, generated with no setup:**
  - storefronts grouped by street, the street with the most shops first
  - in house-number order within each street
  - a street sign at the start of each street, and block markers within it (the cross street for east–west streets, "7900 block" for avenues)
  - a live "On SE Stark St · 7900 block" indicator showing where you are as you scroll
  - shops with no street address last, under "Elsewhere in [neighborhood]"
  - the page's category filter also hides storefronts in the street view
- **Featured streets are optional.** An owner proposes, or an admin sets, a stretch of street to highlight: a street name, a house-number range, a name and a blurb. A featured street:
  - gets its own street-view page, and appears on the neighborhood and city pages as a highlight
  - is not a place: it doesn't affect breadcrumbs, roll-ups or the minimum page size
  - may cross neighborhood lines; it's listed on every neighborhood it passes through, and its neighborhood is worked out from its shops
  - needs approval from an admin of the city (or of the neighborhood, if it stays inside one), and is logged like any other admin action
- **Find a shop** in each region adds sorting (A to Z, by street, recently updated) alongside search and the category filter, for shoppers who aren't walking.
- **The pilot is a neighborhood**, not a corridor (C-01).

## Consequences

- No admin setup is needed for a neighborhood to have a street view, and every neighborhood gets one.
- C-17 goes away: featured streets aren't in the tree, so crossing a neighborhood line doesn't matter.
- The street view is an introduction, not a map. Grouping by street and number gives most of the feel of walking a street, without exact geography.
- The architecture's "corridor order" data becomes a computed order (street, then house number), plus an optional featured-street record.
- Shop pages' walk bar steps through the neighborhood walk order, and "back" returns to the neighborhood street view at that shop.
- Business associations that want to promote their street can still do so, through a featured street.
