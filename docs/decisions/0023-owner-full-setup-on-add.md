# 0023: Owners can set up their full page when adding a shop; an admin looks it over first

- Status: accepted
- Date: 2026-11-28
- Decided by: Eric
- Builds on: [decision 0013](0013-adding-shops-after-launch.md) (adding shops)

## Context

Add your shop collected only the basics: name, address, neighborhood, category, phone and website. Owners then had to wait for the next site update before they could describe the shop in the page builder. That left new pages thin at exactly the moment the owner was most engaged.

The category list is also broad. A yarn shop picks "Arts & crafts" and a mending supply shop picks whichever is closest. "Category" suggested an exact match was expected.

## Decision

- **The field is labeled "Closest category,"** with a note that owners can say exactly what they sell in their page details.
- **Add your shop has an optional "Set up your full shop page now" section:**
  - one line about the shop
  - hours
  - what it carries (up to 15 items, which also feed search)
  - what it's known for
  - how it started
  - step-free entrance and access notes
  - parking and transit
  - other places to find it (social accounts, newsletter, online shop; only web links are kept)
- **The basic listing goes up as before** once the owner is verified (or waits for an admin if they chose "Not sure we fit").
- **The details wait for a local admin** in the queue as "New shop page details from the owner." Approving them shows them on the page. "Send to owner" returns them with the admin's reason, and the owner sees it on their page.
- **The check is light:** the wording is about the shop and its goods, and the links are the shop's own. It isn't a fact-check of stock.
- **Photos, highlights and the rest** stay in the page builder, available once the shop is in the next site update.

## Consequences

- New owner-added pages can start with real content instead of "Likely carries…".
- Confirmed details are exported in `added-shops.json` and appear on the shop's built page: tagline, what it carries, known for, how it started, access and getting there.
- Admins get one more kind of queue item. It routes to the shop's home area like other new-shop items, so it isn't added work for admins elsewhere.
- Details are free text in the prototype. A production version should reuse the page builder's fields, so owners don't fill in the same things twice.
