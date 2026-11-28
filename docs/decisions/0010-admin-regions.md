# 0010: Admin regions are Portland, a section or a neighborhood

- Status: accepted; its region limits are superseded by [decision 0011](0011-home-areas-and-countered-actions.md) (regions become home areas for routing, not limits)
- Date: 2026-11-27
- Decided by: Eric
- Amends: the region rules in [decision 0004](0004-administration-defaults.md), now that sections exist ([decision 0009](0009-areas-from-district-coalitions.md))

## Context

Decision 0004 gave each admin a region, but the admin prototype only supported two kinds: all of Portland, or a single neighborhood. Sections were added later, so there was no way to have an East Portland or Southeast admin. That left gaps:

- A featured street crossing two neighborhoods, such as NE Halsey through Hazelwood and Parkrose Heights, could only be handled by a Portland-wide admin, even though both neighborhoods are in East Portland.
- Neighborhood admins couldn't touch anything that reached even slightly past their boundary.
- Work that a neighborhood admin couldn't take jumped straight to the city level.

## Decision

- **An admin's region is one of:** Portland (the whole city), a section, or a neighborhood.
- **The rule:** an admin can act on anything whose neighborhoods all lie inside their region.
  - A queue item touches the shop's neighborhood.
  - A featured street touches every neighborhood with a shop in its range.
  - A Portland-wide collection touches every neighborhood; a neighborhood collection touches only that one.
- **When an action is outside someone's region**, the message names the smallest region that would cover it ("an admin for East Portland or Portland").
- **Routing** sends a blocked item to the eligible admin with the smallest region first: neighborhood, then section, then Portland. Local admins handle local work, and city admins are the backstop.
- **One region per admin** for now. Someone active in two neighborhoods of the same section can be a section admin.
- The other rules in decisions 0004 and 0007 are unchanged: role permissions, no acting on your own shop, heads-ups for nearby same-category shops, two admins for drastic actions, and stewards proposing rather than approving.

## Consequences

- Each section gets a natural layer of admins, as decision 0009 anticipated, which reduces the load on city-wide admins.
- A featured street that crosses a section line still needs a Portland-wide admin. That's rare, and those streets are the ones most worth a city-level look.
- Removing an admin follows decision 0004: two admins of the parent region. For a neighborhood admin, the parent is now their section; for a section admin, it's Portland.
- The admin prototype adds a section-level moderator (Tomás Vega, East Portland) to show this.
