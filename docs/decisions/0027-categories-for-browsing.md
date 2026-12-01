# 0027: Categories are for browsing, and admins maintain them

- Status: accepted
- Date: 2026-11-29
- Decided by: Eric
- Builds on: who fits in decisions [0001](0001-eligibility-online-substitutable-goods.md), [0002](0002-independence-stub-pages-and-claims.md), [0016](0016-project-based-businesses-out.md) and [0017](0017-nonprofits-and-community-benefit.md); communities maintaining their own lists in [0018](0018-communities-maintain-neighborhoods.md); state instances in [0025](0025-state-instances-and-top-level.md)
- Changes: the rival check in decisions [0007](0007-competitor-heads-up-not-block.md) and [0014](0014-own-shop-flagged-not-blocked.md) uses a shop's kind instead of its category

## Context

The site sorted shops into 15 fixed categories, and "Who Browse Local is for" listed them under "Fits." That made the categories read as the list of shops allowed, though the rule is broader: any independent shop selling goods people might otherwise buy online. A yarn shop or a lighting store had to squeeze into the nearest category. The categories also do a lot of work: awning colors, filters, collections, search, imports, and the check that spots a nearby rival.

## Decision

**Who fits is the rule, not the list.** "Who Browse Local is for" states the test, shows the categories as examples of what shoppers find, and says that a shop outside them still fits if it passes the test.

**Admins maintain the categories, per instance.**

- Each category has a **stable id** that never changes, a label, examples, a color, and a **base category** from a shared list, so instances in different states stay comparable.
- **Renaming** applies at once. The old name is kept as an alias, so shops, links and saved filters keep working.
- **Adding and splitting** apply at once, with no waiting period. After a split, admins re-sort unclaimed shops, and owners of claimed shops are asked whether to switch.
- **A category can be removed only when no claimed shop uses it.** Its unclaimed shops move to another category, and the old id and name become that category's aliases. Changes to a category that owners use are negotiated with them and made through renames.
- **Colors can repeat**, as long as two categories next to each other in the list don't share one, since they sit side by side in the category filter.
- **Up to 18 categories**, so the filter fits on a phone.
- Moderators, region admins and super admins make changes, with a reason; stewards suggest them. Every change is logged.
- Categories are set for the whole instance, not per neighborhood, so filters and search work the same everywhere.

**The rival check uses the shop's kind** (its map tag, or what the owner says it is), which admins don't edit. Changing categories can't change who counts as a rival.

## Consequences

- Shops that don't match a category can still join, and communities can add categories as their shops need them.
- **Search.** The vocabulary links products to shop kinds, not categories, so renames and moves don't affect it. A category's examples are searchable as a weak signal, ignoring generic words like "goods" and "supplies." For categories admins add, which the vocabulary doesn't know, the examples always count. For the original categories they're a fallback, used only when a search finds fewer than 10 shops otherwise, since examples speak for every shop in a category ("spices" would otherwise match every Pantry shop). A category not in the vocabulary's kind table uses its base category's entry, so an owner choosing it as an extra category still adds that kind.
- In the prototype, categories live in `src/data/categories.json`. The admin page's Content › Categories saves edits in the browser, and they apply when the site is rebuilt from the exported file, like districts and neighborhoods.
