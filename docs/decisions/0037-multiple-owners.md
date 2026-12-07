# 0037: Shops can have several owners, joined and removed with notice

- Status: accepted
- Date: 2026-12-04
- Decided by: Eric (design proposed by Claude)
- Builds on: [decision 0002](0002-independence-stub-pages-and-claims.md) (claims, editors), [0011](0011-home-areas-and-countered-actions.md) (notice and counter), [0024](0024-claim-flow.md) (the claim flow) and [claim-flow.md](../architecture/claim-flow.md)
- Supersedes: 0002's "each page has one primary owner", and the parts of 0024 and claim-flow.md about a primary owner, handing over to an editor, and change of hands as a 14-day swap

## Context

Decisions 0002 and 0024 gave each page one primary owner, and handled a sale as a change of hands: the new owner verified, the current owner had 14 days to object, then ownership swapped. Building it showed three problems:

- Real shops often have more than one owner (partners, couples, families). The model made one of them "primary" and the rest editors.
- The swap needed its own state machine, and still left the old owner's account to be dealt with, and their story and owner photo to be hidden by special rules.
- "Lost access" had to pretend to be a change of hands.

The 14-day wait and the owner's chance to object were the useful parts: they stop someone who gets into a shop's email or phone from taking over its page at once.

## Decision

**Owners are equal, up to three per page,** plus up to five editors (0002). Every owner can edit the page, set its status, post updates, manage editors, approve or object to a pending owner, and start removing another owner. Editors are unchanged.

**Joining a claimed page: a pending owner.**

- Someone who verifies a claim on a page that already has owners becomes a **pending owner**. They can draft in the storefront builder but can't publish or change anything shoppers see.
- The current owners are emailed at once, and see the request in their owner tools with the date it takes effect.
- **Any current owner can approve** them, which makes them an owner at once.
- **Any current owner can object,** which turns it into a dispute that admins decide.
- **With neither after 14 days,** they become an owner.
- If an owner has set "Closing for good" (0012), the request still goes ahead with notice; the owners can still approve it early.

**Leaving and removing.**

- **An owner can leave at any time**, at once, unless they're the last owner (see release below).
- **Removing another owner gives notice:** the owner being removed is emailed and sees it in their owner tools. They can object within 14 days, which turns it into a dispute; with no objection they're removed. This is how a sale finishes when the old owner doesn't leave on their own, and how a lost email address is taken off.
- **The last owner can release the page.** It goes back to an unclaimed stub; the owner's content is kept but hidden, and comes back if the same person claims again (as before).

**A sale, start to finish:** the new owner claims and is pending; the old owner approves them, or lets 14 days pass; the old owner leaves, or the new owner starts a removal the old owner doesn't object to. The old owner's story and owner photo are ordinary page content the remaining owners edit; there's no special hiding.

**Disputes** start when an owner objects to a pending owner, when a removed owner objects, or when someone says the page isn't run by the shop (unchanged). Admins decide as in claim-flow.md: keep things as they were, apply the change, or release the page to a stub.

**Lost access:** claim again by any method. If the page has owners, you're a pending owner like anyone else, so the other owners (or, if you were the only one, your old address) get the notice. Once in, remove the old address.

## Consequences

- One model covers partners, sales and lost access, with no swap.
- The protection against hijacking is the same as before: a newcomer waits 14 days unless an existing owner lets them in, and the existing owners are told at once.
- No owner can lock out another without notice, and a contested removal goes to admins.
- The database allows several active owners per shop; memberships gain pending and removal-pending states, and pending owners count toward the cap.
- The claim page's "I'm the new owner" becomes "Add me as an owner"; owner tools gain an Owners section.
- The worker's 14-day job approves pending owners and finishes uncontested removals instead of swapping.
