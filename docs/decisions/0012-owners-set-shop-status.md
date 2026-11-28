# 0012: Owners set their own shop status

- Status: accepted
- Date: 2026-11-27
- Decided by: Eric
- Builds on: [decision 0011](0011-home-areas-and-countered-actions.md) (closures and counters)

## Context

An owner had no way to say their shop was closed for a while, closing, or moving. Their only options were changing their hours, clearing their page, or waiting for shoppers to report it closed, which starts an admin process with a 7-day wait meant to protect owners from wrong closures.

## Decision

- **Owners can set three statuses** from a Shop status page, linked from their shop page ("Closing or moving?") and the storefront builder:
  - **Closed for a while:** an optional reopening date (or "until further notice") and a note. Badges read "Closed until Jan 6"; it switches back on its own after that date.
  - **Closing for good:** the last day open, a goodbye note, and where to find them next (an online store, a market, a new venture). It shows "Closing Dec 31" until then, and "Closed" after.
  - **We've moved:** the new address and a note. The page stays, with a "Moved to…" notice until an admin updates the location.
- **The owner is the most reliable source**, so these apply right away, with no admin wait and no shopper counter. Each change is logged as an owner action for admins and the public summary.
- **A permanent closure is confirmed through a second channel**: a code sent to the shop's phone or email on file, so a mistaken or hijacked account can't close a shop by itself.
- **Owners can undo any status at any time** with "We're open again," including a permanent closure.
- **Effects:**
  - closed now (for a while or for good): left out of Highlights, and the "open now" badge is hidden
  - closed for good: also left out of the street view; the page stays reachable with the owner's note, so old links and window posters still explain what happened
  - the same applies to an admin closure that took effect (decision 0011)

## Consequences

- Owners can keep shoppers informed about vacations, renovations and moves without asking anyone.
- Because owners can always undo a closure, a closed shop's page and data must be kept, not deleted. How long a closed shop stays visible, and when it's archived, is a later question.
- "Moved" needs an admin to re-check the location on the map. That fits into the shop fixes on the admin page's Content tab.
