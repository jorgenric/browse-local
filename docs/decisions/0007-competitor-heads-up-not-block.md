# 0007: Replace competitor blocking with a heads-up

- Status: accepted; the rival check now uses the shop's kind, not its category ([decision 0027](0027-categories-for-browsing.md))
- Date: 2026-11-27
- Decided by: Eric
- Supersedes: the "Competitors (C-08)" section of [decision 0004](0004-administration-defaults.md)

## Context

Decision 0004 blocked admins from acting on any shop that competes with one they're affiliated with: the same primary category, in the same neighborhood or within 1.6 km. In the admin prototype, that rule blocked routine work, such as a moderator answering an hours report for a nearby shop. It also routed every blocked item to the one admin with no shop ties.

Most admins are expected to be local shop owners, the people with the most local knowledge. A broad competitor rule would exclude them from much of the work in their own neighborhood, without adding much protection beyond what the rest of the design already gives.

## Decision

- **Keep the own-shop rule.** *(Later replaced by a flag, [decision 0014](0014-own-shop-flagged-not-blocked.md).)* Admins can't act on a shop they're affiliated with. The item goes to another eligible admin. Admins manage their own shop through the owner tools, like any other owner.
- **Drop competitor blocking.** Admins may act on nearby shops in the same category.
- **Add a heads-up instead.** When an admin acts on a shop in the same primary category as one they're affiliated with, in the same neighborhood or within 1.6 km:
  - a one-line notice says so before they confirm, and offers **Recuse**
  - the log entry is **flagged** ("Nearby same-category shop")
  - the public monthly summary counts flagged actions
- **Protection against foul play now comes from:**
  - the append-only, hash-chained log, with a reason required for every action
  - two unconflicted admins for drastic actions (decision 0004; since replaced by a 7-day wait with owner and community counters, [decision 0011](0011-home-areas-and-countered-actions.md))
  - owners seeing every action taken on their shop
  - the public monthly summary
  - the periodic per-admin activity review

## Consequences

- Shop-owner admins can do everyday work across their neighborhood, and fewer items need routing.
- Patterns such as one admin repeatedly acting on a rival can still be spotted from flagged log entries and the activity review, rather than prevented up front.
- The second admin for a drastic action must still have no affiliation with the shop itself.
- There's no longer a need to design a competitor-links computation (T-11) or manual competitor flags. The same-category-nearby check is computed when a heads-up is needed.
- An owner changing their primary category is still logged, as ordinary history.
