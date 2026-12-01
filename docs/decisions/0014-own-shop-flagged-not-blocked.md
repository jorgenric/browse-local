# 0014: Nothing blocked for who an admin is; only damaging actions flagged; targeted queues

- Status: accepted; the rival check now uses the shop's kind, not its category ([decision 0027](0027-categories-for-browsing.md))
- Date: 2026-11-28
- Decided by: Eric
- Supersedes: the own-shop rule in [decision 0004](0004-administration-defaults.md), as kept by decisions [0007](0007-competitor-heads-up-not-block.md) and [0011](0011-home-areas-and-countered-actions.md); narrows 0007's competitor heads-up to drastic actions and drops 0011's home-area flag

## Context

Admins couldn't take any admin action on a shop they're affiliated with; the item was routed to another admin. Looking at what that actually protects against:

- **Most actions are things the owner can already do** through Owner tools: editing facts, setting a status, posting updates, countering a scheduled action. Blocking an owner-admin from them only adds friction.
- **The remaining risks are slim on this platform:**
  - **Claims are rigorous.** Verification by postcard, a code to the shop's public phone, domain email or a vouch makes taking over a page by self-approval unlikely.
  - **Shopper feedback isn't public.** Reports go privately to the owner and admins, and there are no public reviews or ratings, so there's nothing to gain by burying them.
  - **Featuring rotates by rule.** Collections pick shops by category, and a shop can't pay or be placed by hand.

The same reasoning replaced competitor blocking with a heads-up (decision 0007) and region limits with home areas (decision 0011).

## Decision

- **Nothing is blocked because of who an admin is.** Admins can act on their own shop, a nearby shop in the same category, or a shop outside their home area.
- **Only the most potentially damaging actions are flagged.** Admins are volunteers, so the review has to stay short. A flag shows a heads-up before confirming, offers Recuse, and marks the log entry:
  - **Drastic action on a nearby rival:** marking closed, hiding, "not a fit," rejecting a claim, transferring a page, or hiding all photos, on a nearby shop in the same category as the admin's own
  - **Ruling on own shop:** approving or rejecting their own shop's claim or eligibility, deciding a dispute over it, or restoring its hidden listing
  - **Merge involving own shop or a rival:** merging a rival's entry away, or folding another entry into their own shop
- **Not flagged:**
  - everyday actions, even on your own shop or a rival's (sending a report to the owner, marking it fixed, fixing a category or address)
  - acting outside your home area (this replaces the home-area flag in decision 0011)
  - content edits (featured streets, collections, intros, names), which can't harm a shop
  - everyday actions on a nearby rival (this narrows the competitor heads-up in decision 0007 to drastic actions)
- **A Flagged view gathers the flagged actions for review:** each admin's actions and how many were flagged, repeated flags by the same admin on the same shop, and the entries themselves, filterable by admin and kind. It supports the periodic activity review in decision 0004. A flag isn't wrongdoing; a pattern is worth a conversation.
- **The queue is targeted too.** It opens on each admin's own queue: items whose home area is theirs (smallest area first) or that were routed to them. "All open items" is one click away, and any admin can act on any item.
- **Unchanged:**
  - role permissions (stewards handle everyday items; moderators and region admins take drastic actions)
  - the 7-day wait with owner and community counters for drastic actions (decision 0011)
  - a reason for every action, the hash-chained log, and the public monthly summary, which counts flagged actions

## Consequences

- Owner-admins, who are expected to be most admins, can handle their own shop without waiting on someone else.
- Oversight moves from prevention to visibility, limited to the few actions that could do real harm, so reviewers aren't wading through routine work.
- Each admin's queue holds only their area's items, so volunteers spend their time where they know the shops.
- If a real pattern of abuse appears, specific actions (for example, deciding a disputed claim on your own shop) can be made blocking again without changing the rest.
