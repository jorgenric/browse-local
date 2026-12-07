# 0018: Each community maintains its own neighborhood list; boundaries are optional

- Status: accepted; the editor is now districts first, then neighborhoods ([decision 0019](0019-districts.md))
- Date: 2026-11-28
- Decided by: Eric
- Builds on: [decision 0003](0003-region-defaults.md) (regions and boundaries) and [decision 0009](0009-areas-from-district-coalitions.md) (sections); supports the self-hosting goal in [decision 0006](0006-stack-and-license.md)

## Context

Portland is the first community, but Browse Local is meant to be easy for other communities to adopt and host themselves. The prototype's neighborhoods and sections came straight from Portland's official boundary file and coalition codes, so another community would have needed a boundary file in the same shape, plus code changes. Many small towns don't publish neighborhood boundaries at all.

## Decision

- **Each community's neighborhoods are data its admins maintain**, edited as a newline-separated list on the admin page (Content › Neighborhoods):
  - one neighborhood per line
  - a line ending in a colon starts an optional section, and the neighborhoods below it belong to it (for Portland, the district coalitions)
  - with no sections, just list the neighborhoods
- **Region admins change the list**, with a reason and a log entry, because it decides which pages exist. It applies when the site is rebuilt.
- **Renaming keeps continuity.** When a neighborhood is removed and still has shops, the admin can mark it as renamed to a new name. The old name is kept as an alias, so its shops, its boundary and links to it follow.
- **Boundaries are optional.**
  - With a boundary file matched by name (or alias), new shops are placed automatically from their map point, and maps draw.
  - Without one, shops are placed by hand: owners choose their neighborhood when adding a shop, and admins can set it in Shop fixes. Shops not on the list show as "unassigned" there.
  - Maps fall back to the wider area, with a note, or are left out when there are no boundaries at all.
- **Portland starts from its official data:** the list was generated from the city's boundary layer and coalitions, so nothing visible changed.
- **Section names are edited in the same list.** The separate "Section names" panel is retired.

## Consequences

- A new community needs only a neighborhood list to start. Boundary files are a bonus, not a requirement.
- Renaming a section changes its page address, since addresses follow names. Neighborhood renames keep old names as aliases, so their shops and boundaries follow; old addresses aren't redirected yet.
- Automatic placement still depends on boundaries. Geocoding a new shop's address, so its map point and neighborhood can be suggested, is a separate step that works best with boundaries; without them, the neighborhood stays a choice.
