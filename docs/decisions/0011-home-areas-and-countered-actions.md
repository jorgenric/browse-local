# 0011: Home areas instead of region limits; drastic actions wait for a counter instead of a second admin

- Status: accepted; super admins and emergency actions skip the wait ([decision 0026](0026-super-admins-and-emergency-actions.md))
- Date: 2026-11-27
- Decided by: Eric
- Supersedes: the region limits in [decision 0010](0010-admin-regions.md) (its region levels and routing stay), and the second-admin rule for drastic actions in [decision 0004](0004-administration-defaults.md)

## Context

Two safeguards from the original administration design turned out to cost more than they protect, much like the competitor block replaced in [decision 0007](0007-competitor-heads-up-not-block.md):

- **Region limits** stopped admins acting outside their area. With a small volunteer pool, that strands work (a street crossing two neighborhoods needed a city admin) and adds rules to explain. The real protections against a careless or bad admin are elsewhere: the append-only log with a reason for every action, the own-shop block, and owners seeing every change to their shop.
- **Two admins for drastic actions** needed a second unconflicted admin within 7 days. It slows everything down without involving the people who know best whether an action is right: the owner and, for a closure, shoppers who were just there.

## Decision

**Home areas, not limits**

- Each admin has a home area: Portland, a section or a neighborhood (the levels from decision 0010).
- New items land first in the queue of the admin whose home area covers them, smallest area first, then wider areas.
- Any admin can act on anything in the city. Acting outside your home area is allowed, and the log entry is flagged, like the same-category heads-up.
- Hard boundaries belong between host organizations, such as a different group running another city (C-07), not inside a city.

**Drastic actions wait for a counter**

- Drastic actions don't take effect right away. They're scheduled for **7 days** later:
  - marking a shop closed
  - removing or hiding a listing
  - rejecting eligibility
  - rejecting, revoking or transferring a claim, and resolving a disputed claim
  - hiding all of a shop's photos
- The owner is told right away, by email and on their page, and can **counter** with a note until then.
- For a closure, the shop shows as **"Reported permanently closed"** everywhere during the wait, and **any shopper can say it's wrong** with a note (for example, "I bought something here last week").
- **A counter cancels the scheduled action** and puts the item back in the admin queue with the note. A countered closure changes the shop's status to **"Call ahead to confirm hours and availability"** until an admin settles it, by confirming it's open or scheduling the closure again.
- With no counter after 7 days, the action takes effect and is logged as such. A closure that has taken effect can still be reopened by a shopper's "this is wrong," which returns it to the queue and to "call ahead."
- The admin who scheduled an action, or any other admin, can withdraw it during the wait.

**Unchanged:** role permissions (stewards propose, moderators and region admins act), no acting on your own shop (since replaced by a flag, [decision 0014](0014-own-shop-flagged-not-blocked.md)), the same-category heads-up, a reason for every action, the hash-chained log and the public monthly summary. The summary now counts actions scheduled, countered, and taken effect.

## Consequences

- No action depends on finding a second admin. Owners and the community become the check on drastic actions, which is faster and better informed.
- A closure is visible to the public before it takes effect, so a wrong one is likely to be caught by the next visitor.
- Shopper counters can be abused, for example by a rival repeatedly saying a closed shop is open. Light rate limits and the queue review handle that; the worst case is a shop showing "call ahead" for longer than it should.
- Governance actions from decision 0004 (granting or removing admin roles, changing a region's featuring settings) aren't about one shop and have no owner to counter. Until decided otherwise (C-10), they also wait 7 days, announced to the region's admins, any of whom can object and send them to the home organization.
- The admin prototype replaces "Second approvals" with a "Scheduled" tab, adds shop status badges and a shop-page "Is this wrong?" prompt, and shows each item's home queue.
