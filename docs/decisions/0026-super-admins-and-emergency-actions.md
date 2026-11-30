# 0026: Super admins and emergency actions

- Status: accepted
- Date: 2026-11-29
- Decided by: Eric
- Settles: T-18, T-21
- Changes: the 7-day wait in [decision 0011](0011-home-areas-and-countered-actions.md), for super admins and for emergency actions

## Context

Decision 0011 makes drastic actions wait 7 days so the owner can counter. Two gaps remained. An instance needs someone who can act anywhere, including setting up the first admins (C-10). And some harm can't wait a week: a taken-over owner account, a scam, harmful content, or a legal request. In those cases the person who can counter may be the one causing the harm.

## Decision

**Super admins**

- A level above every other admin, including shop owners who are admins. A super admin can take any admin action anywhere in the instance, which covers the whole state ([decision 0025](0025-state-instances-and-top-level.md)).
- **Declared** in the instance's settings when it's set up. After that, only a super admin can add or change a super admin, through governance.
- **Sign-in** needs a second factor on top of the emailed link.
- **No delay.** Super admin actions take effect right away, including drastic actions and governance changes. The owner is still told at once.
- **Every action is reversible** in one step: the state before it is kept, nothing is deleted, and reversing is logged.
- **Every action is logged and flagged** as taken with elevated privileges, so the periodic activity review sees them.
- **Appeals** go to another super admin. If there is no other super admin, owners have no appeal option for a super admin's action.

**Emergency actions**

- Moderators, region admins and super admins can take three emergency actions: hide a listing, hide all photos, or freeze the page while suspending its owners' editing.
- They take effect right away and can be reversed in one step by any moderator, region admin or super admin.
- The admin picks a reason category (account takeover, harmful content, scam or fraud, legal request) and writes the usual reason.
- The owner is told right away. Their counter becomes an **appeal** to someone other than the admin who acted, decided within 3 days. It doesn't undo the action by itself.
- Each emergency action is flagged in the log.
- Stewards can't take emergency actions.

**Unchanged:** for regular admins, other drastic actions (marking closed, rejecting eligibility, transferring ownership) still wait 7 days for a counter.

## Consequences

- An instance can be set up and run before there are enough admins for the usual checks, and real emergencies can be handled the same day.
- Because nothing waits for a super admin, the safeguards are after the fact: the flag, the review, one-step reversal and, with two or more super admins, an appeal. An instance with a single super admin has no appeal for that person's actions, so having at least two is worth encouraging.
- The prototype implements both: super admins in "Acting as" with a second-factor step, emergency actions on each queue item, Reverse on done items, and appeals in Owner tools.
