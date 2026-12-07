# 0024: Claim flow: low hurdles, independence confirmed afterward

- Status: accepted
- Date: 2026-11-28
- Decided by: Eric (design proposed by Claude)
- Settles: T-13
- Changes: the claim rules in [decision 0002](0002-independence-stub-pages-and-claims.md)
- Design: [claim-flow.md](../architecture/claim-flow.md)

## Context

Decision 0002 set the verification methods and the rules for editors, disputes and transfers. The claim flow design (T-13) had to turn those into screens and states, and settle what 0002 left open: whether an admin approves claims, how hard to make abuse, where postcards fit, and what happens to volunteer drafts.

## Decision

**Verifying a claim**

- **A verified claim goes live.** The owner can edit and publish right away. Nobody approves the claim; the method proves the person runs the shop, and the log records it.
- **Methods offered up front:** a phone call or text to the shop's number on record (15 minutes), an email at the website's domain (7 days), a vouch from an approved organization, or a steward in person.
- **There's no waiting period on contact details.** The number or website on record when the claim starts is used, however recently it changed. Abuse is unlikely enough that hurdles would cost real owners more than they protect.
- **Postcards are behind "Request another way."** An owner who can't use any method asks for another way. The home-area admin arranges a postcard (30 days), a registry record plus video call (the route for home-based sellers), or a steward visit. The admin chooses the method; the method does the verifying.
- **Limits:** five wrong codes end a claim, and a new one can start after 24 hours with a different method. At most three claims per account per shop in 30 days.

**Independence**

- **Every verified claim goes into a queue to confirm independence**, as do owner-added shops. The home-area admin confirms by whatever means works (registry, website, a vouching organization, local knowledge, asking the owner) and notes how.
- **If it can't be confirmed, the admin can hide the shop from shoppers.** The hide waits 7 days as a drastic action (decision 0011). The owner sees the decision in an owner-only notice, with a note on what couldn't be confirmed and who to follow up with to establish independence. The owner keeps the claim and their content, and an admin restores the shop once independence is established.
- This replaces 0002's "a moderator checks the Oregon business registry record." The check still happens, but it can use any means, and it doesn't hold up the page.

**Owners, transfers and disputes**

*The first two points are superseded by [decision 0037](0037-multiple-owners.md): there's no primary owner and no swap; a new owner joins as a pending owner for 14 days, and owners leave or are removed with notice.*

- The primary owner can make an editor the primary at once, with no 14-day wait.
- After a change of hands, the old owner's story, owner photo and stay-in-touch links are hidden. Hours, carries and storefront photos stay for the new owner to review.
- During a dispute the page's content is locked, but the current owner can still change the shop's status (decision 0012). With no admin decision in 14 days, the dispute goes to the home organization.

**Volunteer drafts**

- Drafts are never public, and inside photos need the owner present and agreeing.
- An unclaimed draft is hidden after 90 days, never deleted, and comes back if the owner claims. An owner's request to remove a draft also hides it.

## Consequences

- Owners go from "Claim this shop" to editing in minutes for most shops, with no admin in the way.
- Admins get an independence queue instead of a claim-approval queue. It doesn't block anything, so a backlog only delays confirmation, not owners.
- A shop that isn't independent can be live for a while before it's hidden. That's accepted for the pilot. C-16's three-month review should check how many shops end up hidden and how long confirmation takes.
- Postcard volume should stay small, so volunteers can hand-mail them during the pilot.
- The prototype's "Approve claim" and "Reject claim" admin items need replacing (see the design doc's prototype list).
