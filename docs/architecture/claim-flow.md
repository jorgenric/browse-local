# Claim flow

How someone proves they run a shop, gets edit rights, shares them, and how pages change hands. This is the design for T-13. The rules come from [decision 0002](../decisions/0002-independence-stub-pages-and-claims.md); this doc turns them into screens, states and data, and fills the gaps 0002 left open.

The new choices here are recorded in [decision 0024](../decisions/0024-claim-flow.md).

## Principles

- **The claim happens on the shop's own channels, not the claimant's.** Codes go to the address, phone or website domain that was on record *before* the claim started. A claimant never types in where the code should go.
- **Verified means live.** Once a claim is verified, the owner can edit and publish right away, as with owner-added shops in [decision 0013](../decisions/0013-adding-shops-after-launch.md). Nobody approves the claim itself: the verification step proves the person runs the shop, and the log records it.
- **Independence is confirmed afterward.** Verification can't show that a shop is independent, so each verified claim goes into a queue where an admin confirms it, by whatever means works. The page stays live while that happens.
- **Low hurdles.** Abuse is unlikely, and every extra hurdle costs real owners more than it protects them. Limits exist only to stop codes being sent over and over.
- **The current owner always hears about it.** Any claim on a page that's already claimed is emailed to its owner and editors right away.
- **Everything is logged.** Every step that changes who can edit a page is written to the admin action log.

## Entry points

| Where | Label | Leads to |
| --- | --- | --- |
| Unclaimed shop page | "Is this your shop? Claim it" | Claim start |
| Claimed shop page, footer | "Bought this shop, or think this page is wrong?" | Claim start, asking what's going on |
| Builder (`/shop/<slug>/build/`) when signed out or not an owner | "Is {shop} your shop?" | Claim start |
| Add your shop, duplicate warning | "Claim it instead" | Claim start for the matching shop |
| QR window poster | Shop page URL with `?claim=1` | Claim start |
| Storefront day | A steward verifies in person | Steward flow (method 5) |

## The flow

1. **Sign in.** Enter an email and get a magic link (the architecture's only login). The claim belongs to this account. The account email doesn't need to be at the shop's domain.
2. **Confirm the shop.** Name, address and photo placeholder, plus "Not your shop? Search again."
3. **Say what's going on (only if the page is already claimed).** Pick one:
   - "Add me as an owner" (a new or co-owner) → **pending owner** (see [Joining and leaving](#joining-and-leaving))
   - "I already help run this shop" → "Ask an owner to add you as an editor." This sends the owners a request; it starts no claim.
   - "Someone else claimed my shop" → **dispute** (see [Disputes](#disputes))
4. **Attest.** Three checkboxes: I own or manage this shop; it's independently owned, not a chain or franchise, with five or fewer locations ([0021](../decisions/0021-no-regional-ownership-rule.md)); it sells goods people might otherwise buy online ([0001](../decisions/0001-eligibility-online-substitutable-goods.md)). "Not sure we fit" stays available, as in Add your shop, and sends the claim to an admin before the page goes live.
5. **Choose a method.** Show only the methods that work for this shop (see the table below), with the fastest one first. Below them: "None of these work? Request another way" (see [Alternate verification](#alternate-verification)).
6. **Verify.** Enter the code, or wait for the vouch or visit. A claim can be paused and picked up again from the shop page or the sign-in email.
7. **Done.** "You're the owner of {shop}." Go straight to the builder. If a volunteer drafted a page, open the draft review first (see [Volunteer drafts](#volunteer-drafted-pages)).

## Verification methods

| Method | Offered when | Code | Expires | Notes |
| --- | --- | --- | --- | --- |
| **Phone call or text** | The shop has a phone number on record (from OSM, its website or a volunteer visit) | 6 digits | 15 minutes | Text for mobile numbers, an automated call that reads the code for landlines. Up to 3 sends a day. |
| **Email at the website's domain** | The website on record is the shop's own domain | 6 digits, or the link in the email | 7 days | Claimant enters the part before the @ (`hello`), never the domain. Not offered for free mail hosts or platform pages (Instagram, Facebook, Etsy, Square, Linktree, `*.wixsite.com` and similar). |
| **Vouch** | Always | None | The vouch request lasts 14 days | Goes to the approved organizations that cover the shop (business association, market organizer). A member of the organization confirms from a partner screen. |
| **Steward in person** | Always | None | None | A steward at the shop or a storefront day enters the claimant's email on their phone. The claimant gets a link that finishes the claim. The steward records where they met. |

The number or website used is the one on record when the claim starts. There's no waiting period for recently changed contact details.

**Limits**

- Five wrong codes end a claim (0002). The claimant can start a new one **after 24 hours, with a different method**.
- At most **three claims per account per shop in 30 days**, and **three open claims per account** at once.
- Code requests are rate-limited per phone number and domain across all accounts, so the shop's phone can't be spammed.

### Alternate verification

For owners who can't use any of the methods above: no phone that works, no website, no association, and no steward visit coming up.

- "Request another way" opens a short form: what's getting in the way, and the best way to reach them. It goes to the admin queue for the shop's home area as an **Alternate verification request**.
- The admin picks one of these:
  - **Postcard:** a code mailed to the shop's street address on record (storefronts only). 8 characters, no look-alikes (no 0/O, 1/I/L), valid for 30 days, one resend after 10 days. The card also carries a short "what is Browse Local" note and the page's QR code.
  - **Registry and video call:** an Oregon business registry record plus a short video call with a steward. This is the route for home-based and studio sellers (0002), who never get a postcard, and no street address is stored for them.
  - **Steward visit:** arrange one.
- The admin only chooses the method. The method does the verifying, as with the others.
- Postcards are behind this request because each one costs money and takes days, and the other methods cover most shops.

## Claim states

```
started ──► awaiting code ──► verified ──► (owner)
   │             │    │
   │             │    └─► failed (5 wrong codes)
   │             └─────► expired
   ├──► awaiting vouch / visit ──► verified
   └──► withdrawn (by the claimant)

joining a claimed page: verified ──► pending owner ──► owner (an owner approves, or 14 days pass)
                                         └─► an owner objects ──► dispute
removing an owner:      started ──► removal pending ──► removed (14 days without objection)
                                         └─► they object ──► dispute
dispute:  both verified again ──► admin decision ──► 7-day wait (0011) ──► kept / applied / released
```

`failed`, `expired` and `withdrawn` end the claim. The shop's page doesn't change.

## After verification

- The page switches from **stub** to **claimed** as soon as the owner publishes, not on verification alone, so a half-built page never replaces a stub. Until then the stub stays up, with "The owner is setting up this page."
- **The claim is logged** with its method (and the voucher or steward, for those methods). No admin approves it.

### Independence confirmation

- Each verified claim adds an **Independence to confirm** item to the queue of the admin whose home area covers the shop ([decision 0011](../decisions/0011-home-areas-and-countered-actions.md)). Owner-added shops (0013) get the same item.
- The admin confirms by whatever means works: the Oregon business registry, the shop's website, a vouching organization, local knowledge or asking the owner. They note how in the log entry.
- **Confirmed:** the item closes and the shop is marked independence-confirmed.
- **Not confirmed:** the admin can **hide the shop from shoppers**. They write a note for the owner saying what couldn't be confirmed and **who to follow up with** to establish that the business is independent: a named admin or steward, a business association, or the home organization.
  - Hiding a listing is drastic, so it waits 7 days with the owner told (0011). The owner can follow up in that time and the hide never happens.
  - Once hidden, the page is gone from lists, maps, search and the street view. The owner still sees and edits it.
  - The owner sees the decision, the note and the contact in an **owner-only notice** on their page and in Owner tools. Shoppers see nothing.
  - When independence is established, an admin restores the shop. Restoring your own shop's hidden listing is flagged (0014).
- Hiding for independence doesn't take the claim away. The owner keeps their page and their content.
- **Revoking** a claim is still possible when a report gives a reason, for example a shopper saying the page isn't run by the shop. It's a drastic action, so it waits 7 days with the owner told and able to respond ([decision 0011](../decisions/0011-home-areas-and-countered-actions.md)). Ruling on your own shop's claim is flagged (0014).
- With "Not sure we fit," the page can't be published until an admin rules on eligibility. That review is about whether the shop fits, not about the claim.

## Owners and editors

Decision [0037](../decisions/0037-multiple-owners.md) replaced the single primary owner with up to three equal owners.

- **Up to three owners and five editors.** Owners edit the page, set its status, post updates, manage editors, approve or object to a pending owner, and start removing another owner. Editors edit content, post updates and set shop status; they can't change who's an owner, release or delete the page.
- **Inviting editors:** any owner enters an email address. The invite link lasts 7 days and needs a sign-in with that email. An editor needs no verification of their own; the owner vouches for them.
- **Removing editors:** any owner removes an editor at any time, and an editor can leave at any time. Both are logged and emailed to the person.
- **Releasing:** the last owner can release the page. It goes back to a stub. The owner's content is kept but hidden (as with closures in [0012](../decisions/0012-owners-set-shop-status.md)), and it comes back if the same person claims again.
- **Lost access:** claim again by any method. On a page with owners you're a pending owner like anyone else, so the other owners, or your old address, get the notice. Once in, remove the old address.

## Joining and leaving

- **Joining a claimed page:** the newcomer claims and verifies as usual, choosing "Add me as an owner", and becomes a **pending owner**. They can draft in the builder but can't publish or change what shoppers see.
  - The owners are emailed at once ("{name} has verified as an owner of {shop}. Approve them, or object by {date}.") and see the request in Owner tools.
  - Any owner can **approve** (they're an owner at once) or **object** (it becomes a dispute). With neither after 14 days, they become an owner.
  - Pending owners count toward the three.
- **Leaving:** an owner can leave at any time, at once, unless they're the last owner (who releases instead).
- **Removing another owner:** the owner being removed is emailed and sees it in Owner tools. They can object within 14 days, which makes it a dispute; otherwise they're removed. This finishes a sale when the old owner doesn't leave on their own.
- **A sale:** the new owner joins as pending; the old owner approves them or lets 14 days pass; then the old owner leaves, or the new owner starts a removal the old owner doesn't object to. The old owner's story and photo are ordinary content the owners edit.
- If an owner has set "Closing for good" (0012), joining still goes ahead with notice.

## Disputes

- A dispute starts when someone chooses "Someone else claimed my shop," when an owner objects to a pending owner, or when an owner objects to being removed.
- **The page is locked:** no content edits by anyone. Shop status changes (0012) are still allowed for the current owner, so a real closure can still be announced.
- **Both sides verify again with a different method** from the one they used before. Vouch and steward are always available, so this is always possible.
- **Two unconflicted admins decide within 14 days** (0002). Possible outcomes: keep things as they were, apply the change (add the pending owner, or remove the owner), or release the page to a stub when neither side holds up. Applying or releasing is drastic, so the 7-day wait applies (0011).
- If no decision is made in 14 days, the item escalates to the home organization. The page stays locked, with the current owner, until then.
- Each side sees the status and deadline, never the other side's personal details.

## Volunteer-drafted pages

- During a storefront day, a volunteer can start a **draft** on a stub. A draft is never public.
- Photos of the inside of the shop, and of people, need the owner present and agreeing. The volunteer ticks "Owner agreed to these photos" for each one. Outside photos from the street don't need this.
- **Handover:** when the owner claims, they see "{Volunteer} drafted this on {date}. Review each part before publishing." Each section can be accepted, edited or discarded. Nothing from the draft goes public until the owner publishes.
- If the steward verifies the owner in person on the same visit, the handover link and the claim are the same step.
- **An unclaimed draft is hidden after 90 days, not deleted.** Hidden drafts drop out of volunteers' lists but come back if the owner claims later. An owner can ask for a draft to be hidden sooner (like the stub opt-out in 0002).

## Notifications

| Event | Who hears | How |
| --- | --- | --- |
| Code sent, claim verified, claim failed or expired | Claimant | Email |
| A pending owner on a claimed page | Owners and editors | Email, right away, and Owner tools |
| Pending owner approved, objected to, or added after 14 days (3 days left, done) | The pending owner and the owners | Email |
| Removal started, 3 days left, done | The owner being removed and the other owners | Email, and Owner tools |
| Dispute opened, decided, waiting period ending | Both sides | Email |
| Editor invited, removed, left | That person and the owners | Email |
| Independence not confirmed, hide scheduled, hidden, restored | Owners and editors | Owner-only notice on the page and in Owner tools, plus email |
| Claim verified (independence to confirm), alternate verification requested, dispute assigned | Home-area admins | Admin queue |

## Logged actions

`claim-verified` (method, who verified for vouch and steward), `alternate-verification-arranged`, `independence-confirmed` (how), `independence-not-confirmed` (note and follow-up contact), `shop-hidden`, `shop-restored`, `claim-revoked`, `editor-added`, `editor-removed`, `page-released`, `owner-pending`, `owner-approved`, `owner-objected`, `owner-joined`, `owner-left`, `owner-removal-started`, `owner-removal-objected`, `owner-removed`, `dispute-opened`, `dispute-decided`, `draft-handed-over`. Failed and expired claims are kept in the claim table, not the public log summary.

## Data model changes

This splits the architecture sketch's single "Owner claim" entity into a claim (the attempt) and an ownership (the result).

| Entity | Key fields |
| --- | --- |
| Claim | id, shop, user, intent (new, transfer, dispute), method, target snapshot (address, phone or domain as it was when the claim started), code hash, sent at, expires at, attempts, status, verified by (user or organization), verified at, attestation answers |
| Ownership | shop, user, role (owner, editor), status (active, pending, removal pending, revoked), from claim, invited by, since, pending until |
| Vouching organization | name, regions covered, members, approved by (a governance action) |
| Draft | shop, author, sections, photo consents, created, hidden at |
| Alternate verification request | claim, reason, contact preference, handled by, method arranged |
| Shop (new fields) | independence status (to confirm, confirmed, not confirmed), confirmed how, owner notice, follow-up contact |

Codes are stored only as hashes.

## Services and costs to settle

- **Phone codes:** an SMS and voice provider (Twilio or similar) behind a small interface, like email. Charges per text and call.
- **Postcards:** only sent on request, so volume should be small. Volunteers could hand-mail them during the pilot, or use a print-and-mail API (Lob or similar, which charges per card) later. Prices haven't been checked yet.
- **Email:** Postmark, already chosen.

## In the prototype

Built for T-17 (`poc/shopper-prototype`, saved in the browser; codes are shown on screen):

- **Claim step in the builder** (`/shop/<slug>/build/`): agree (runs the shop, independent, fits or "not sure," terms of use), choose a method (only those that work for the shop), enter the code with five tries, and "Request another way." After five wrong codes, the same method can't be used again.
- **Claimed pages:** "Bought this shop, or think this page is wrong?" opens the three-way question. A transfer shows the 14-day wait (with a button to let it pass) and then clears the old owner's story, photo and links; a dispute goes to the admin queue.
- **Admin queue:** *Independence to confirm* (Independence confirmed, or Not confirmed with an owner note and follow-up contact; the hide waits 7 days), *Owner asked for another way to confirm* (postcard, registry check and video call, or steward visit, which switches the owner's claim to that method), *Disputed claim*, and *Revoke claim* reached from a report. "Approve claim" is gone.
- **Owner-only notice** on the shop page and in Owner tools when independence couldn't be confirmed, with who to follow up with.
- **Owner tools › Owners:** approve or object to pending owners, leave, remove another owner with notice, or release the page as the last owner. **Owner tools › Editors:** invite up to five editors and remove them. (Prototype: this section still shows the earlier single-owner design.)
- **Terms of use** at `/terms/`, read from `docs/policy/terms-of-use.md`; Add your shop and the claim step record the version agreed to.
- **Add your shop:** postcards and the registry check are behind "Another way," arranged by an admin.
