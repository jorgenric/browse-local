# 0013: How shops are added after launch

- Status: accepted as default
- Date: 2026-11-27
- Decided by: Eric
- Builds on: seeding in the concept doc, stub pages and verification in [decision 0002](0002-independence-stub-pages-and-claims.md), and owner status in [decision 0012](0012-owners-set-shop-status.md)

## Context

The concept covers seeding a neighborhood (an OpenStreetMap import, a registry cross-check and a volunteer walk) and claiming a listing that already exists. It didn't say how shops get added after launch. It also left a gap for market, studio and home-based sellers: decision 0002 says they never get stub pages, only pages they create, but there was no way to create one.

## Decision

There are three ways to add a shop. Each is checked against existing shops for duplicates: the same name anywhere in the city, or the same street address. Each is logged.

1. **An owner adds their shop** ("Is your shop missing? Add it").
   - They give the name, how people buy from them (storefront, market stall, or studio or home by appointment), the address or where to find them, the neighborhood, the category, and optionally a phone and website.
   - They attest that it fits: it sells goods people might otherwise buy online (decision 0001), and it's independent (decision 0002).
   - They verify it's theirs, by email at their website's domain, a postcard to the shop, a vouch from a business association or market organizer, or a registry record plus a video call.
   - **Once verified, the shop is listed right away as a claimed page.** Admins review it afterward in the queue; removing it is a hide, which waits 7 days with the owner notified (decision 0011). The owner is the most reliable source, as in decision 0012.
   - This is the route for market, studio and home-based sellers. A studio or home address is never shown.
2. **A shopper suggests a shop** ("Know a shop we're missing? Suggest one").
   - They give a name and where it is, and optionally what it sells and how they know it.
   - It goes to the admin queue. **A steward or admin confirms it with a second source** (its website, OpenStreetMap, a business listing) **or a visit before it's listed**, as an unclaimed stub. This is the same standard as seeding (decision 0002).
   - One suggestion is enough to start a check; the confirmation step guards against spam.
3. **An admin adds a shop directly**, for example after a walk or a storefront day. They must say how it was confirmed open (a volunteer visit, two independent sources, or the owner in person), and it's listed as an unclaimed stub.

Regular re-imports from OpenStreetMap, which would surface new candidates and possible closures, aren't part of this decision; they can be added later.

## Consequences

- New shops can be listed without a full re-seed, and sellers without a storefront finally have a way in.
- A new shop's map position starts at its neighborhood's center until an admin refines it (Shop fixes). A street address places it in the street view by house number.
- Owners going live right away puts some trust in verification. If abuse appears, this can switch to listing after admin approval without changing the rest.
- In the prototype, a new shop gets its own page and a "Just added" listing on its neighborhood and section pages right away. It joins the street view, search and maps when the site is rebuilt from the exported `added-shops.json`.
