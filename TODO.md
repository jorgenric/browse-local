# Browse Local to-do list

The single list of open work for the project. Updated December 2, 2026.

**How to use it**

- Every item has an ID (C for conceptual, O for organizational, T for technical, B for building the production codebase) so docs, decision records and commits can refer to it, as in "settles C-06."
- Tags show the roadmap phase each item is needed for: **[P0]** groundwork, **[P1]** pilot neighborhood, **[P2]** engagement, **[P3]** reach and sync.
- When an item is done, tick it and move it to [Done](#done) with the date and a link to the result: a decision record, a doc section or a PoC folder.
- New open questions go here, not into individual docs. Docs link here instead.
- Items settled "by default" have working values in a decision record. They can be revisited, and C-16 schedules that review.

## Conceptual

Product and policy questions to settle. Most end in a [decision record](docs/decisions/).

- [ ] **C-01** Choose the pilot neighborhood [P0] ([decision 0008](docs/decisions/0008-neighborhoods-first-featured-streets.md): neighborhoods first, with optional featured streets). The seed data's busiest streets, by count of qualifying shops (core / total), point to candidates, and each could become the pilot's first featured street:
  - **SE Stark St, Montavilla** (about 76th to 82nd): 10 / 12. Montavilla East Tabor Business Association is active.
  - **NE Sandy Blvd, Rose City Park to Roseway** (about 47th to 82nd): 9 / 13
  - **NE Halsey St, Gateway** (about 102nd to 122nd): 6 / 10. Gateway Area Business Association is active, and it's the closest to Parkrose.
  - Parkrose's own stretch of NE Sandy has only 3, too few for a pilot on its own.

  Next: visit each shortlisted neighborhood's main streets (O-07), talk to owners (O-05), and gauge each business association's interest (O-03).
- [ ] **C-10** Decide who appoints the first admins, and the balance between shop owners, business groups and residents [P0]. Terms, inactivity and removal are set by default in [decision 0004](docs/decisions/0004-administration-defaults.md). Depends on O-03, because the home organization's governance will shape this. With competitor blocking replaced by a heads-up (decision 0007), shop-owner admins can handle most work in their neighborhood; a couple of unaffiliated admins per region are still needed for items about admins' own shops and for second approvals. Governance actions (adding, changing or removing admins; region settings) currently follow a provisional rule in [decision 0011](docs/decisions/0011-home-areas-and-countered-actions.md): 7-day wait, all admins told, an objection goes to the home organization. The admin prototype implements it.
- [ ] **C-19** Confirm the district names and their source [P1]. Shoppers see this level as "districts" ([decision 0019](docs/decisions/0019-districts.md)). Names can be confirmed or renamed on the admin page (Content › Districts & neighborhoods). [Decision 0009](docs/decisions/0009-areas-from-district-coalitions.md) uses Portland's seven district coalitions as areas, under plain names (East Portland, Central Northeast, Southeast, Northeast, North, Northwest & Downtown, Southwest). Check:
  - whether residents and the coalitions recognize these names; "Northwest & Downtown" is a guess
  - the coalitions' current status, since city funding for them has been changing; if they're restructured, keep the boundaries as Browse Local's own
  - whether a sextant filter (NE, SE and so on) is worth building, for neighborhoods like Montavilla that straddle Burnside
- [ ] **C-18** Decide whether unclaimed pages may fill the wildcard slot during the pilot [P1]. The admin prototype can now set this per region (neighborhood, section or Portland) as a governance change. With [decision 0002](docs/decisions/0002-independence-stub-pages-and-claims.md) applied strictly, region pages with few claimed shops have nearly empty featured slots. The prototype controls let you compare both.
- [ ] **C-20** Check the independence of chains the imports listed [P1]: Miller Paint (two listings) and Grand Central Bakery (three) appear to have more than five locations, which fails the rule in [decision 0021](docs/decisions/0021-no-regional-ownership-rule.md). Confirm, then mark them not a fit or keep them.
- [ ] **C-16** Review the default values after three months of pilot data [P1]:
  - the five-location independence limit ([0002](docs/decisions/0002-independence-stub-pages-and-claims.md); the Oregon/SW Washington ownership rule was dropped in [0021](docs/decisions/0021-no-regional-ownership-rule.md))
  - the five-shop region minimum ([0003](docs/decisions/0003-region-defaults.md))
  - the share of admin actions flagged by the same-category heads-up, and whether patterns appear ([0007](docs/decisions/0007-competitor-heads-up-not-block.md))
  - favorites thresholds and cooldowns ([0005](docs/decisions/0005-featuring-and-freshness-parameters.md)), and featured-place values: ten-block stretches, five shops, the like curve, the quiet pool's quarter and 1 in 10 ([0028](docs/decisions/0028-featured-places-and-likes.md))
  - whether the full admin log should become public

## Organizational

Partners, people, legal and outreach.

**Partners and hosting**

- [ ] **O-01** Find out what LocalFirst PDX offers and who runs it: partner or overlap? [P0]
- [ ] **O-02** Contact Prosper Portland about ShopSmallPDX retail listings and co-promotion [P0]
- [ ] **O-03** Approach a district business association or neighborhood group as a possible home organization. Start with those on the C-01 shortlist: Montavilla East Tabor Business Association and Gateway Area Business Association [P0]
- [ ] **O-04** Reach out to Little Boxes PDX (passport model) and Resourceful PDX (data sharing for used and repair shops) [P1]

**Shops and people**

- [ ] **O-05** Talk to five to ten shop owners in the leading neighborhood about the storefront builder [P0]
- [ ] **O-06** Recruit the first admins and stewards, and record their affiliations (depends on C-10) [P0]
- [ ] **O-07** Visit the shortlisted neighborhoods' main streets to confirm shops, catch closures and unmapped shops, and gauge interest; then plan the first storefront day and recruit volunteers [P0]
- [ ] **O-08** Choose who holds the outside copy of the admin action log. Likely the home organization, so this depends on O-03 [P1]
- [ ] **O-12** Ask business associations and Prosper Portland whether they will vouch for shop owners, using the vouch method in [decision 0002](docs/decisions/0002-independence-stub-pages-and-claims.md) [P1]

- [ ] **O-13** Have the builder's accessibility step reviewed by disability advocates, for example a local independent-living center or disability services organization: are the questions the ones that matter, is the wording respectful, and is the ADA guidance accurate and well framed? Prototype: [accessibility.ts](poc/shopper-prototype/src/lib/accessibility.ts) [P1]

**Legal and naming**

- [ ] **O-09** Check domains, USPTO trademarks and the Oregon business registry for Browse Local (renamed from Window Walk, [decision 0015](docs/decisions/0015-rename-browse-local.md)). A first web search found no service by that name [P0]
- [ ] **O-10** Get a quick open-data licensing opinion: ODbL obligations, PortlandMaps boundary data terms, and any data-sharing agreements [P1]
- [ ] **O-14** Have a lawyer review the owner terms of use ([terms-of-use.md](docs/policy/terms-of-use.md), T-23) before launch, and decide whether a separate privacy policy is needed. The maintainer notes at the end of the file list the sections to check [P1]

## Technical

Proofs of concept, stack choices and build setup. PoCs go in [poc/](poc/).

**Proofs of concept**

- [ ] **T-03** Region tree: nested regions with `ltree` and PostGIS, shop roll-up, region URLs and filters, using the defaults in [decision 0003](docs/decisions/0003-region-defaults.md) [P1]
- [ ] **T-04** Admin action log: append-only table, hash chain, conflict checks, second approvals and routing [P1]. The browser version in the [shopper prototype](poc/shopper-prototype/) (`/admin/`) demonstrates the rules and flows. What remains is the server version: database permissions that block updates and deletes, a single admin-action service, and outside copies of the log.
- [ ] **T-05** Fair featuring: simulate slot rotation and exposure across regions, and test the starting values in [decision 0005](docs/decisions/0005-featuring-and-freshness-parameters.md) [P1]
- [ ] **T-06** "What we carry" search: embedding search over shop descriptions [P2]. A vocabulary-based version is in the [shopper prototype](poc/shopper-prototype/) (`/search/`). Next, compare it with embeddings on the same example searches, and log searches that find nothing to see what owners should be prompted to describe.
- [ ] **T-07** Image tagging of interior and shelf photos with a vision model [P2]

**Design and data**
- [ ] **T-22** Further page customization beyond T-19 (backlog). For example, letting owners override individual theme colors; readability would be the owner's choice, with a contrast warning that never blocks.
- [ ] **T-25** Real accounts and sign-in, with the production build (T-12) [P1]. The prototype simulates them (`src/lib/session.ts`); the real service needs:
  - magic-link sign-in by email (Postmark), no passwords: one-time links that expire in 15 minutes, rate limits per address, and sessions kept on the server with secure cookies
  - a second factor for super admins (an authenticator app), with recovery codes, and sign-out of all devices
  - account roles from the database: shop ownership from verified claims, editors from invites, admin roles from the roster, so one account can be shopper, owner and admin
  - account recovery when someone loses their email (handled as a change of hands, per claim-flow.md), and deleting an account
  - needed before real owners' pages must last or work across devices, which is the start of the pilot
- [ ] **T-14** Contribute verified corrections from the seed data back to OpenStreetMap: closed or moved shops, mis-tagged shops and missing chain tags [P1]

**Repo and build**

- [ ] **T-26** Make the platform easy to redeploy for another city [P1] ([decision 0029](docs/decisions/0029-one-community-per-instance.md)): a setup guide, sample settings and data files, nothing Portland-specific in code, a check that a fresh instance builds with only its own data, and links to other communities' sites (`otherCommunities` in the prototype's `instance.json`)
- [ ] **T-12** Set up the production code folder, CI, contribution guidelines and the AGPL-3.0 LICENSE file when Phase 1 starts. The folder, LICENSE and [CONTRIBUTING.md](CONTRIBUTING.md) are in place (B-01) and CI is B-02; what's left is confirming the license before outside contributions. Layout, checks and tooling are set in decisions [0032](docs/decisions/0032-one-app-and-code-layout.md) and [0036](docs/decisions/0036-build-defaults.md). Use the current Astro major version (the prototype uses Astro 5) [P1]
- [ ] **T-16** Street View as a fallback image for unclaimed pages [P1]. Default set in [decision 0036](docs/decisions/0036-build-defaults.md): off in the default build, an optional per-instance setting with the instance's own key. Still to review Google's terms before any instance turns it on:
  - Cost: Google charges per image. Terms: images load live and are never stored. Freshness: images are one to four years old.
  - Compare it against illustrations and volunteer photos (O-07) once the prototype has been tried with people (T-15).
  - Mapillary (open license, free key) is still untested as an alternative.
- [ ] **T-15** Try the shopper prototype on real phones and with a few shop owners or neighbors; note what feels like window shopping and what doesn't [P0]
  - Have two or three owners build their own storefront in the builder (`/shop/<slug>/build/`), on their phones, with their own photos. Time it, and note where they stop or skip. Combine this with O-05.

## Build

The production codebase, in the layout from [0032](docs/decisions/0032-one-app-and-code-layout.md), with the defaults in decisions [0031](docs/decisions/0031-server-rendered-pages-with-cdn.md) to [0036](docs/decisions/0036-build-defaults.md). Most rules and screens already exist in the [shopper prototype](poc/shopper-prototype/); "port" means rebuild them properly, with tests, rather than copy the PoC.

**Foundation**


**Database (`packages/db`)**


**Rules (`packages/rules`)**

Ported from the prototype, each with unit tests.


**Web app: shopper pages (`apps/web`)**


**Web app: owners**

- [ ] **T-27** Choose a text and voice provider for claim codes (Twilio or similar), behind the interface in `apps/web/src/lib/phone.ts`; until then phone codes are only written to the log [P1]

**Web app: admins**

- [x] **B-34** Moderation: the queue, scheduled actions, the flagged list, the log browser, the public monthly summary, and notices to owners with appeals; also confirming shoppers' suggestions, and approving or returning (with a reason) page details from owners who added their shop, applying their hours on approval (decision 0023) [P1]
- [x] **B-35** Content editors at /admin/content/ through a content service in [packages/db](packages/db/src/content.ts): shop fixes (name, category, neighborhood, address, map position, phone, website; marked as admin facts) with a "worth a look" list, plus status and hiding through the action service; intro text for the city, districts and neighborhoods; districts and neighborhoods (add, rename keeping old names as aliases, move); categories (add and edit); shopping blocks (name, hide, restore); collections (add, edit, delete). Every edit has a reason and is logged; stewards' edits become proposals that a different non-steward admin approves, and districts, neighborhoods and categories need a region admin (2026-12-04)
  - Done 2026-12-04 (B-34a): /admin/ for anyone with an admin role (super admins after their code): your queue (home area) and all open, with reports, owner-added shops' page details, independence to confirm, eligibility for owners who weren't sure, claims to verify another way, disputes, owners' objections and shoppers' suggestions; every action has a required reason and goes through the action service; heads-ups for rivals of the admin's own shops; a Scheduled tab; owners see admin notices in their owner tools and can object, which stops the action until someone other than the admin who scheduled it keeps or reverses it. The setup file can seed the first moderators and stewards. B-34b (2026-12-04): the Flagged tab (with a count per admin, to spot patterns), the Log tab (newest first, paged, with a whole-chain check), the public monthly summary at /activity/ (counts only), and "Verified another way" to complete claims confirmed by postcard, vouch, registry or visit
- [x] **B-36** Governance: roster changes, region settings, super admins and emergency actions ([0026](docs/decisions/0026-super-admins-and-emergency-actions.md)) [P1]
- [x] **B-37** Seed with an LLM at /admin/content/seed/: the prompt (ported from the prototype into packages/rules, built from the instance's own place, categories and fit guide), copy button, an example file and the format; paste or upload a browse-local-seed/1 file (code fences tolerated), see it screened (ready, possible duplicates, likely not a fit, missing details, and neighborhoods not yet in the list), and import the ready shops as unconfirmed (moderators and region admins); each then appears in the queue to list or dismiss, and every unconfirmed shop with two or more sources can be listed together through the action service. Imports and listings are logged (2026-12-04)
- [x] **B-38** The worker on pg-boss (its queue lives in the instance's Postgres): every 15 minutes it applies drastic actions and governance changes whose 7 days passed and finishes changes of hands after 14 days, clearing the CDN when anything changed; daily it lapses roles idle for six months and exports new admin log entries with the latest hash to the home organization's bucket (LOG_EXPORT_*). WORKER_ONCE=1 runs every job once. Featured places signals are read fresh by the web app every few minutes, so they need no job (2026-12-04)
- [x] **B-40** Website checks ([packages/db](packages/db/src/website-checks.ts), a daily worker job capped so each shop is checked about weekly): the home page only, politely; a site taken over by spam stops being linked from the shop page at once, and one that fails two checks running is flagged; both go to the admin queue as website reports, filed once (2026-12-04)
- [x] **B-41** The seed tool in [tools/seed](tools/seed/): fetch (a boundary layer by URL or file, then OpenStreetMap through Overpass with retries), enrich (facts from shops' own websites, politely) and build (point-in-polygon placement, the shared fit rules, hand overrides, website facts, de-duplication) into one browse-local-seed/1 file per district plus a boundaries file for the setup command. The community, boundary source and fields, area, registry, overrides and phone area codes are config; [examples/portland](tools/seed/examples/portland/) reproduces the prototype's 81-neighborhood study area (2026-12-04)
- [x] **B-43** [Setting up a city](docs/operations/setting-up-a-city.md): what to have before starting, writing the setup file (with a [starter](samples/starter/setup.json) holding placeholder settings and the 15 default categories), boundaries, finding shops with the seed tool or an LLM, deploying and loading data, and the first week. With the Riverton sample in CI, this covers T-26's guide, sample files and fresh-instance check (2026-12-04)
- [x] **B-48** Corrections for OpenStreetMap at /admin/osm/ ([packages/db](packages/db/src/osm-export.ts)): for shops that came from the map, the facts admins and owners verified (name, address, phone, website, hours, position, as OSM tags) and shops now closed, with links to the map and its editor, CSV and JSON downloads, and "Mark as sent" (logged), which hides a shop until its corrections change again. A list for a person, not a bot, per OpenStreetMap's guidance on automated edits. Imports now record each shop's OpenStreetMap link (2026-12-05)
  - Done 2026-12-04 (B-36a): governance in [packages/db](packages/db/src/governance.ts) and /admin/governance/: region admins propose adding, changing or removing admins and region settings (first: unclaimed shops in Collections); changes wait 7 days with every admin emailed, any admin can object (the home organization, through a super admin, then applies or withdraws), and a super admin's change applies at once, flagged; only super admins touch super admins; roles last a year; admins declare and end their own affiliations. The worker's applyDueChanges applies due changes. B-36b (2026-12-04): emergency actions need a reason category (account takeover, harmful content, scam or fraud, legal request); owners are emailed at once about emergency and super admins' actions; those actions keep a snapshot and can be reversed in one step from the log (emergency ones by any moderator or above, super admins' by a super admin); owners appeal them in their owner tools, and the appeal goes to the queue for someone other than the admin who acted, due in 3 days; roles lapse after six months without an admin action (lapseInactiveRoles, for the worker)

**Worker (`apps/worker`)**

- [x] **B-39** Email behind a small interface (Postmark by default): sign-in links, claim codes and owner nudges [P1]; region digests with double opt-in [P2]
  - Done 2026-12-04 (B-39a): email and message files are shared packages (packages/mail, packages/messages) so the worker can send; the worker's daily owner nudges (decision 0005): a confirmation reminder every 6 months, a holiday-hours prompt in the 14 days before major holidays (the US list, by the instance's country), and "3 days left" for pending owners and removals (decision 0037), each sent once; owner tools' "Still right" (publishing and setting status also count); "may be out of date" on owner pages unconfirmed for 12 months; featured item tags expire (New 21 days, Just back in 14, Seasonal 90). B-39b (2026-12-04): shoppers' reports on owner pages go to the owners first (emailed, shown in owner tools to mark fixed or pass to an admin) and reach the admin queue after 10 days, or at once for three independent reports alike within 30 days; reports on unclaimed pages and eligibility reports go straight to admins (decision 0005). Region digests (2026-12-04): a sign-up on the city page, and on districts and neighborhoods with five listed shops (decision 0003), with no account; double opt-in by a confirm link that shows a button (so mail scanners can't confirm); a weekly worker job sends what's new (new shops, new owner pages, owners' updates) only when there is something, each with a one-click unsubscribe

**Seed tool (`tools/seed`)**


**Setting up instances**

- [ ] **B-44** Portland as the first instance: import the prototype's neighborhoods, categories and seed files [P1]
  - Data ready 2026-12-04: [instances/portland](instances/portland/) has the setup file (7 districts, 81 neighborhoods, 15 categories, from the prototype), official boundaries, and seven district seed files (1,269 shops) made with the seed tool from OpenStreetMap and the prototype's website checks; CI loads it all into a fresh database on every push. Still to do, by the home organization: real super admins and first admins, deploying, and loading it

**Later**

- [ ] **B-45** Optional embeddings search module, off by default (T-06) [P2]
- [ ] **B-46** Optional image tagging module, off by default (T-07) [P2]
- [ ] **B-47** Optional Street View fallback, per instance with its own key, after a terms review (T-16) [P2]
- [ ] **B-49** A translation workflow for the message files [P2]

## Done

**Settled by default on 2026-11-26** (see the decision records for values)

- [x] **C-02** Independence and local ownership rules: [decision 0002](docs/decisions/0002-independence-stub-pages-and-claims.md). Which goods qualify: [decision 0001](docs/decisions/0001-eligibility-online-substitutable-goods.md)
- [x] **C-03** What stub pages show and when: [decision 0002](docs/decisions/0002-independence-stub-pages-and-claims.md)
- [x] **C-15** Ownership verification, editors, disputes and transfers: [decision 0002](docs/decisions/0002-independence-stub-pages-and-claims.md)
- [x] **C-04** Region levels, community areas, naming and minimum size: [decision 0003](docs/decisions/0003-region-defaults.md)
- [x] **C-05** Boundary sources, shared areas and disputes: [decision 0003](docs/decisions/0003-region-defaults.md)
- [x] **C-06** Who approves new regions: [decision 0003](docs/decisions/0003-region-defaults.md)
- [x] **C-17** Corridors crossing neighborhood lines: [decision 0008](docs/decisions/0008-neighborhoods-first-featured-streets.md). Corridors leave the places tree and become optional featured streets; every neighborhood gets a generated street view
- [x] **C-08** Competitor definition: [decision 0004](docs/decisions/0004-administration-defaults.md), revised by [decision 0007](docs/decisions/0007-competitor-heads-up-not-block.md) (heads-up, not a block). T-11 (competitor computation) dropped as no longer needed
- [x] **C-09** Drastic actions: [decision 0004](docs/decisions/0004-administration-defaults.md), replaced by a 7-day wait with owner and community counters in [decision 0011](docs/decisions/0011-home-areas-and-countered-actions.md)
- [x] **C-11** Admin log visibility: [decision 0004](docs/decisions/0004-administration-defaults.md)
- [x] **C-12** Voting verification: [decision 0005](docs/decisions/0005-featuring-and-freshness-parameters.md)
- [x] **C-13** Favorites thresholds, cooldown and decay: [decision 0005](docs/decisions/0005-featuring-and-freshness-parameters.md)
- [x] **C-14** Tag expiry, nudges and escalation timings: [decision 0005](docs/decisions/0005-featuring-and-freshness-parameters.md)
- [x] **T-08** Public site framework (Astro): [decision 0006](docs/decisions/0006-stack-and-license.md)
- [x] **T-09** API framework and providers: [decision 0006](docs/decisions/0006-stack-and-license.md)
- [x] **O-11** Open-source license (AGPL-3.0): [decision 0006](docs/decisions/0006-stack-and-license.md)

**Completed**

- [x] **B-14** Search ranking and categories in [packages/rules](packages/rules/src/search.ts): the product vocabulary, owner-entered stock first, category examples as a fallback (always for categories admins added), names only as a labeled last resort; categories resolved by id, old id or label. The prototype's hand-tagged Portland hints stay out of the code (2026-12-03)
- [x] **B-16** Admin authorization in [packages/rules](packages/rules/src/admin.ts): the action table, role checks, same-category heads-ups, flags for rulings on your own shop and drastic actions on nearby rivals, 7-day scheduling, immediate reversible actions for emergencies and super admins, appeals decided by someone else, routing to the nearest allowed admin, and proposals approved by a different admin. Pure decisions; applying them is B-33 (2026-12-03)
- [x] **B-12** Eligibility and fit in [packages/rules](packages/rules/src/fit.ts): OpenStreetMap places sorted into core, review and out with a reason; project work, services, chains and makers; default categories for map kinds (an instance can use its own); the five-location independence rule; the "doesn't fit" lists shared by the guide and the seed prompt (2026-12-03)
- [x] **B-29** The claim flow: agreement, then a code to the shop's phone on record (15 minutes) or to an address at its own website domain (7 days; platform sites don't count), or a request for another way (vouch, steward, postcard, registry); five tries per code and the per-account limits; verified claims go live at once, claims on claimed pages start a 14-day change of hands or a dispute, and the current owner is emailed; every step goes in the admin log through a new hash-chained log writer. Admins' side (independence, disputes, requests) is B-34; completing transfers is the worker (B-38); the SMS provider is T-27 (2026-12-03)
- [x] **B-29a** Several owners ([0037](docs/decisions/0037-multiple-owners.md)), in [packages/db](packages/db/src/owners.ts) and an Owners section in owner tools: up to three equal owners; a verified claim on a claimed page makes a pending owner (drafting only), whom any owner approves at once or objects to (a dispute), and who joins after 14 days otherwise; owners leave at once, removing another owner gives them 14 days to object (a dispute), and the last owner releases the page; disputes go to the queue to decide for the claimant, dismiss, or release; the worker settles pending owners and removals; the owners are emailed at each step. The one-owner database rule and the change-of-hands swap are gone (2026-12-04) Disputes lock the page (owners can still set status, object and appeal; editors can leave), and after 14 days undecided only a super admin can settle one, with the home organization's super admins emailed once (2026-12-04)
- [x] **B-31** Owner tools: store updates (200 characters, an optional label, take-downs); shop status (open, closed for now with a return date, closing for good with a last day, moved), shown as a banner on the shop page, with closed shops leaving lists and streets after their last day; closing for good confirmed by a code to the shop's phone on record or the claim's domain address; up to five editors invited by a 7-day link that needs the invited address, removed by the primary or leaving themselves. Status and team changes go in the admin log and clear the shop's pages from the CDN. Notices and appeals of admin actions come with moderation (B-34) (2026-12-03)
- [x] **B-32** Photos: owners upload storefront, inside, team and logo photos in their owner tools (up to 12 plus one storefront and one logo; JPEG, PNG or WebP up to 10 MB). Each is turned upright, stripped of camera and location data, and saved as WebP at 480, 960 and 1600 wide; the original is never kept. Storage is an S3-compatible bucket (R2 by default) or a folder on disk; photos are served from /media with long cache lifetimes and stop being served once removed or hidden. The storefront photo replaces the drawing on the shop page; the others show in a gallery, each with "Report this photo". Featured item photos come with the storefront builder (B-30) (2026-12-03)
- [x] **B-33** The admin action service in [packages/db](packages/db/src/actions.ts): loads the acting admin (role, home area, affiliations) and the shop, asks the rules package's decide(), then applies the change, schedules a drastic action for 7 days (the owners are emailed, with a link to object), or refuses and routes it to an admin who can, always logging in the same transaction. Effects for closures, hiding, listing stubs, independence and eligibility, revoking claims, deciding disputes, hiding updates and photos, emergency freezes (owner editing paused), report outcomes, and approving or returning added shops' page details (hours apply on approval). The worker's applyDueActions applies scheduled actions that weren't countered. Appeals (keep or reverse) come with moderation (B-34) (2026-12-04)
- [x] **B-30** The storefront builder at /shop/<slug>/build/: seven skippable steps (basics with hours by day and "copy Monday" sets, front door, inside, who we are, what we carry with pasted lists cleaned, how to visit with accessibility details, and style with 8 themes and a free text section), a progress meter, autosave to a draft, a live preview of the draft beside the form (owners only), and Publish, which copies the draft to the page and stores the hours. Up to 12 featured items, each with an optional photo. Content limits, list cleaning, the safe free-text renderer and theme contrast checks are in packages/rules. Logo upload is in owner tools (B-32). (2026-12-03)
- [x] **B-30a** Published owner content reaches the rest of the site: taglines on shop lists, storefront photos in the street walk, and only published content (known for, unexpected, more items, featured items, tagline) in search; publishing clears the search index as well as the pages (2026-12-03)
- [x] **B-28** Sign-in: emailed one-time links (15 minutes, once, stored as hashes), 30-day sessions in an HttpOnly cookie, accounts made on first sign-in; super admins add an authenticator-app code (TOTP, checked against the RFC test values) before their session counts; rate limits in Postgres for sign-in links, codes, likes and reports; mail through Postmark or the log, with a test-only outbox; signed-in pages are never cached (2026-12-03). Authenticator secrets are encrypted at rest with AES-256-GCM (SECRET_KEY, falling back to HASH_SALT), older ones re-encrypted on next use (2026-12-04). From T-25 (2026-12-04): an account page (/account/) with recovery codes for super admins (ten one-time codes, made right after setting up the authenticator, hashed, accepted in place of an app code), signing out everywhere, and deleting an account (not while an admin or a page's last owner; the account, its sessions, memberships and claims go, the log keeps its entries)
- [x] **B-27** CDN caching: public pages cached briefly in browsers and longer at the CDN (stale while refreshing), short for 404s; `pagesFor` works out the pages a change affects up the region tree, and `purge` sends them to a configurable `CDN_PURGE_URL` webhook and clears the app's own caches. Owner and admin saves call it as they arrive (2026-12-03)
- [x] **B-26** schema.org Store markup on shop pages (address, phone, location, opening hours), `/sitemap.xml` and `robots.txt`, and a printable QR window poster per shop at `/shop/<slug>/poster/`; `SITE_URL` sets the public address (2026-12-03)
- [x] **B-24** Featured places and Collections: place signals at `/api/featured` (shops, recent adds and owner updates, likes on the leveling-off curve, refreshed every few minutes), scored and picked in the browser on every visit with the quiet pool; a carousel of neighborhoods and blocks, alternating, on the city and district pages; Collections with at least three claimed shops in a place, one shown at random. Collections aren't in the Riverton sample yet, so browser tests cover Featured places only (2026-12-03)
- [x] **B-25** Add your shop (/add/, signed in): name, how people buy (storefront, market, studio by appointment), address, neighborhood, closest category, phone and website, the fit guide and attestations, then confirmation by an emailed code at the website's domain or another way an admin arranges; once confirmed it's listed as a claimed page and the owner lands in the storefront builder, or it waits for an admin if they weren't sure it fits. Suggest a shop (/suggest/, no account) saves a suggestion for a steward to confirm. Both check for the same name or street address first. A storefront address is looked up once through a replaceable Nominatim-compatible geocoder (GEOCODER_URL) to pre-select the neighborhood from its boundary and keep the real map point; studio and home addresses are never sent. Page details from an owner who added the shop wait for a local admin until first approved (decision 0023); photos and featured items show at once. The admin's own Add a shop, confirming suggestions, and approving or returning page details are admin work (B-34/B-35) (2026-12-03; review of added shops' details 2026-12-04)
- [x] **B-23** Search and Find a shop: a server-side index of what listed shops carry (owner content, featured items, category examples; map kinds worked out from each shop's kind and category), ranked by the rules package; place and category filters, best match, A to Z or by street, paging; a plain GET form that works without JavaScript; Find a shop on region pages and a Search link in the header (2026-12-03)
- [x] **B-22** Shop pages, claimed and unclaimed: storefront, Owner page badge, Call, Directions, Website and Like this store (counted, never confirmed or shown; devices stored as salted hashes); store updates, featured items, known for and the carries list, or what an unclaimed shop likely carries; hours with open-now worked out in the browser; the owner's story and channels; a private report form that works without JavaScript; next door on the street and more of the same kind nearby (2026-12-03)
- [x] **B-21** The street view: shops by street in house-number order with neighborhood and street signs, block markers and starred shopping blocks; its data loads from `/api/walk` and storefronts are drawn in the browser as they come near view; picker, arrows, keyboard and `?at=` (2026-12-03)
- [x] **B-20** Region pages: city, district, neighborhood and shopping block pages at addresses below the city, with maps drawn from boundaries at the map's own latitude; old names and wrong districts redirect; unknown places get a 404 (2026-12-03)
- [x] **B-42** The setup command (`browse-local setup <setup.json> [--boundaries] [--seed ...]`): migrations, settings, districts, neighborhoods, categories and the first super admins, then boundaries and seed files; safe to run again. A fictional [sample community](samples/README.md), Riverton, which CI loads into a fresh instance before the browser tests and into the container (2026-12-03)
- [x] **B-19** Layout and theme in [apps/web](apps/web/): the prototype's color tokens and base styles, a page frame with a skip link, landmarks and a footer with attributions and other communities' sites; interface text in [message files](apps/web/src/i18n/en.json) with type-checked keys; settings read from the database with a fallback; browser tests for the skip link (2026-12-03)
- [x] **B-18** Featured places scoring and the like curve in [packages/rules](packages/rules/src/featured.ts): place scores, card reasons, and weighted picks with a quiet pool, with an injectable random source for tests (2026-12-03)
- [x] **B-17** Places in [packages/rules](packages/rules/src/places.ts): where shoppers start, finding shopping blocks (named generically, such as "SE Stark St, 7600–8200 blocks": the prototype's Portland cross-street names stay out of the code), and point-in-boundary checks for the seed tool (2026-12-03)
- [x] **B-15** Opening hours in [packages/rules](packages/rules/src/hours.ts): parsing the stored format, display, open-now in the instance's time zone, and the builder's week to and from stored hours (2026-12-03)
- [x] **B-13** Seed parsing and screening in [packages/rules](packages/rules/src/seed.ts): ready, possible duplicate (by name, spelled-out address or website), likely not a fit (letter-aware, so "café" matches), missing details; another location of a listed small shop (2026-12-03)
- [x] **B-06** Backups: a nightly `backup` service in docker compose keeping 30 days, notes for Render's managed backups and bucket versioning, and a restore drill in [running-an-instance.md](docs/operations/running-an-instance.md) that CI runs on every change (2026-12-03)
- [x] **B-05** Releases: a [release workflow](.github/workflows/release.yml) that publishes the image to GitHub's container registry and creates the GitHub release when a version tag is pushed; version 0.1.0 and a [CHANGELOG.md](CHANGELOG.md). No tag pushed yet (2026-12-03)
- [x] **B-04** One-click [render.yaml](render.yaml) and a [docker-compose.yml](docker-compose.yml) for self-hosting, with a CI job that starts the compose stack; [running-an-instance.md](docs/operations/running-an-instance.md) (2026-12-03)
- [x] **B-11** Import and export in [packages/db](packages/db/src/io.ts): the `browse-local-setup/1` setup file (settings, districts with neighborhoods, categories; importing again updates), boundary files matched by name or alias, seed files screened by the rules (two sources listed, one source unconfirmed, other locations optional), and a `browse-local-export/1` export of the public data without accounts or the log (2026-12-03)
- [x] **B-10** Activity tables: owner updates (200 characters), likes (one per hashed device per shop, never shown), private reports with hashed reporters, and double opt-in digest sign-ups (2026-12-03)
- [x] **B-09** The admin log: an insert-only table guarded by a trigger that refuses updates, deletes and truncation, with a SHA-256 hash chain (`logEntryHash` and `verifyChain` in [packages/rules](packages/rules/src/log.ts)) (2026-12-03)
- [x] **B-08** Accounts and roles: users, sessions and sign-in links stored as token hashes, owners and editors (one active owner per shop, enforced by the database), claims with attempt limits and transfer waits, admin roles with home areas, affiliations, governance proposals and scheduled actions (2026-12-03)
- [x] **B-07** Database schema and migrations in [packages/db](packages/db/): instance settings, districts (reserved slugs refused), neighborhoods with aliases and PostGIS boundaries, categories with aliases, shops with facts, sources and a WGS 84 point computed from latitude and longitude, owner content, photos, featured items, named and hidden shopping blocks, collections. Migrations run on start, waiting up to a minute for the database; schema tests run against PostGIS in CI (2026-12-03)
- [x] **B-03** Container image ([Dockerfile](Dockerfile)): the web app by default, the worker or migrations by argument; settings from environment variables ([.env.example](.env.example)); a health check that covers the database; CI builds the image and starts it against a fresh PostGIS database (2026-12-03)
- [x] **B-02** CI in [.github/workflows/ci.yml](.github/workflows/ci.yml): lint, formatting, types and unit tests; building and starting the app, browser tests on desktop and phone with axe accessibility checks and a page-size budget per page type. The fresh-instance check grows with the database and sample data in B-03 and B-07 (2026-12-02)
- [x] **B-01** Workspace repository: `apps/web` (Astro 7, server-rendered, with a health check), `apps/worker`, `packages/rules` (first rule: slugs, with tests), `packages/db` and `tools/seed` (stubs for B-07 and B-41); TypeScript 6, ESLint and Prettier; the AGPL-3.0 [LICENSE](LICENSE) and [CONTRIBUTING.md](CONTRIBUTING.md) (2026-12-02)
- [x] Build defaults for the full implementation: server-rendered pages with CDN caching ([0031](docs/decisions/0031-server-rendered-pages-with-cdn.md)), one app with a shared rules package ([0032](docs/decisions/0032-one-app-and-code-layout.md)), instance packaging and operations ([0033](docs/decisions/0033-instance-packaging-and-operations.md)), settings and content in the database ([0034](docs/decisions/0034-settings-and-content-in-the-database.md)), addresses below the city ([0035](docs/decisions/0035-page-addresses-without-the-city.md)), and data, image, search, account, job and testing defaults ([0036](docs/decisions/0036-build-defaults.md)) (2026-12-02)
- [x] Several owners per page instead of one primary and a change-of-hands swap: pending owners for 14 days, removals with notice ([0037](docs/decisions/0037-multiple-owners.md)) (2026-12-04)
- [x] Every neighborhood with a shop gets its own page (was five shops): [decision 0030](docs/decisions/0030-every-neighborhood-gets-a-page.md) (2026-12-02)
- [x] Highlights replaced: Collections have their own section (one at a time, random on each visit), and Featured places is a carousel of eight; the wildcard shop and "Fresh from owners" list are gone: [decision 0028](docs/decisions/0028-featured-places-and-likes.md) (2026-11-30)
- [x] "Featured streets" renamed **shopping blocks**; the admin editor lists every block (found in the shop data or named by an admin), with Name it and Hide (logged, undoable) on found ones, in place of suggested stretches: [decision 0028](docs/decisions/0028-featured-places-and-likes.md) (2026-11-30)
- [x] Featured places: neighborhoods and streets (streets found in the shop data) picked on every page load, weighted by shop count, new shops, owner updates and likes, with 1 pick in 10 from the quiet pool; "Like this store" counts without confirmation on a capped, diminishing scale; rate limiting waits for the real platform (T-25, T-04): [decision 0028](docs/decisions/0028-featured-places-and-likes.md) (2026-11-30)
- [x] **T-23** Terms of use for owners: default text at `/terms/`; owners agree when adding or claiming a shop; admins update the terms through governance (a change that matters gives 30 days' notice in Owner tools, then owners agree again in a banner before publishing) (2026-11-29)
- [x] Prototype gaps closed: hidden photos now show as illustrations everywhere and the owner's photos are replaced by a note; Bolt Fabric merged into Bolt; category names, examples and colors edited by admins show across the site at once; a home-page list of cities for instances with more than one (2026-11-29)
- [x] Simulated accounts in the prototype: sign-in with an on-screen emailed link, sample accounts, an account menu in the header; claims, added shops, the builder, Owner tools and Shop status belong to the signed-in owner or editors, and admin tools act as the signed-in admin (super admins take a second step). Real accounts are T-25 (2026-11-29)
- [x] Public Admin activity page (`/activity/`), linked from the footer and homepage: the monthly summary from decision 0004 by month and district, now including emergency and super admin actions, reversals and appeals (2026-11-29)
- [x] Categories are for browsing, not eligibility, and admins maintain them per instance: stable ids and aliases, renames, additions and splits at once, removal only when no claimed shop uses one, colors may repeat but not side by side; the rival check uses the shop's kind: [decision 0027](docs/decisions/0027-categories-for-browsing.md) (2026-11-29)
- [x] **T-18** Super admins: declared in the instance settings, second-factor sign-in, any action anywhere with no wait, every action flagged and reversible, appeals to another super admin (none when there's only one): [decision 0026](docs/decisions/0026-super-admins-and-emergency-actions.md) (2026-11-29)
- [x] **T-21** Emergency actions for moderators, region admins and super admins: hide listing, hide all photos, freeze page; immediate, reversible, flagged, with the owner's counter as an appeal to someone else: [decision 0026](docs/decisions/0026-super-admins-and-emergency-actions.md) (2026-11-29)
- [x] **T-17** Claim flow in the prototype: claim steps with terms, methods, five tries and "Request another way"; independence check, alternate verification, disputes and revocation in the admin queue; owner-only notices; editors; changes of hands; postcards behind a request on Add your shop: [claim-flow.md](docs/architecture/claim-flow.md#in-the-prototype) (2026-11-29)
- [x] **T-19** Owner page style within the fixed structure: a "Your style" builder step with 8 color themes (Classic, Harbor, Orchard, Ember, Blossom, Studio, Sunshine, Night market), a logo in a fixed square beside the name, and a free text section with a formatting toolbar (headings, bold, italic, lists, links; no HTML or embeds) shown after the standard sections (2026-11-29)
- [x] **T-20** Dark mode dropped platform-wide for now: the Appearance switch and dark color tokens are gone from the prototype; every palette is light only (2026-11-29)
- [x] Website audit: of 511 shop websites shown, 32 removed (11 belong to another business or a directory, 4 unconfirmed, 17 dead) and 1 replaced; decisions and reasons in `poc/shopper-prototype/src/data/website-audit.json`. The dead and wrong links are also corrections to send back to OpenStreetMap (T-14) (2026-11-29)
- [x] Add your shop saves the shop first; it goes public once the owner enters their code on the shop's page. The form explains what happens next and how long each step takes; owners waiting on a person get a "Request review" button (once every 3 days) that flags and moves up their admin queue item, and a reminder bar until the shop is public (2026-11-29)
- [x] Search is for discovering shops by what they carry, mostly from what owners list: shop names never count toward a match; only when nothing matches on stock are shops with the word in their name shown, labeled "Name only." No separate name search, since general search engines already find shops by name (2026-11-30; replaces the 2026-11-29 name search)
- [x] **T-24** Prototype made instance-configurable: `instance.json` settings, `/<city>/...` addresses with redirects from `/or/...`, starting level computed from what's configured, and a scope setting to try one district, neighborhood or street: [decision 0025](docs/decisions/0025-state-instances-and-top-level.md) (2026-11-29)
- [x] **C-07** One instance per community, no larger than a city; other cities run their own copies and link to each other: [decision 0029](docs/decisions/0029-one-community-per-instance.md) (2026-12-01), replacing one instance per state ([decision 0025](docs/decisions/0025-state-instances-and-top-level.md), 2026-11-29)
- [x] **T-13** Claim flow design: verified claims go live, independence confirmed afterward with a hide and owner notice if it can't be, postcards on request: [decision 0024](docs/decisions/0024-claim-flow.md) and [claim-flow.md](docs/architecture/claim-flow.md) (2026-11-28)
- [x] Replace per-shop follow with "Stay in touch" links to the shop's own channels; keep region digests (2026-11-27)
- [x] Independence no longer depends on where owners live (not a chain or franchise, independently owned, five or fewer locations): [decision 0021](docs/decisions/0021-no-regional-ownership-rule.md). Seed files now carry full addresses (street, city, region, postcode) (2026-11-28)
- [x] Seed a community with an LLM of the admins' choosing: a generated prompt, the `browse-local-seed/1` format, and a screened import where shops arrive unconfirmed: [decision 0020](docs/decisions/0020-llm-assisted-seeding.md) (2026-11-28)
- [ ] Consider other LLM-suited admin tasks in the same pattern: eligibility triage, category suggestions, closure checks, intro drafts [P2]
- [x] "Districts" for the layer between city and neighborhood, set up districts first, then their neighborhoods: [decision 0019](docs/decisions/0019-districts.md) (2026-11-28)
- [x] Each community maintains its own neighborhood list (newline-separated, optional sections); boundaries are optional: [decision 0018](docs/decisions/0018-communities-maintain-neighborhoods.md) (2026-11-28)
- [x] Nonprofits that provide goods are listed; Browse Local serves shoppers and the community as well as businesses: [decision 0017](docs/decisions/0017-nonprofits-and-community-benefit.md). Categories renamed "Clothing & accessories" and "Health & beauty" (beauty moved from clothing) (2026-11-28)
- [x] Project-based businesses (kitchen remodeling, cabinetry, countertops, custom blinds, HVAC, flooring installation) aren't listed: [decision 0016](docs/decisions/0016-project-based-businesses-out.md) (2026-11-28)
- [x] Renamed to Browse Local, with interface wording that doesn't assume walking: [decision 0015](docs/decisions/0015-rename-browse-local.md) (2026-11-28)
- [x] Nothing blocked for who an admin is; only the most damaging actions are flagged (drastic action on a nearby rival, ruling on own shop, merges involving either), with a Flagged view and a targeted "your queue": [decision 0014](docs/decisions/0014-own-shop-flagged-not-blocked.md) (2026-11-28)
- [x] Adding shops after launch: owners add their own (live once verified), shoppers suggest (a steward confirms with a second source), admins add directly: [decision 0013](docs/decisions/0013-adding-shops-after-launch.md) (2026-11-27)
- [ ] Consider regular OpenStreetMap re-imports to surface new candidates and possible closures in the admin queue [P2]
- [x] Owners set their own shop status (closed for a while, closing for good, moved), undoable at any time: [decision 0012](docs/decisions/0012-owners-set-shop-status.md) (2026-11-27)
- [x] Home areas instead of region limits, and drastic actions that wait for an owner or community counter instead of a second admin: [decision 0011](docs/decisions/0011-home-areas-and-countered-actions.md) (2026-11-27)
- [x] Admin regions can be Portland, a section or a neighborhood: [decision 0010](docs/decisions/0010-admin-regions.md) (2026-11-27)
- [x] Areas between city and neighborhood, from the district coalitions: [decision 0009](docs/decisions/0009-areas-from-district-coalitions.md) (2026-11-27)
- [x] Neighborhoods first, corridors as optional featured streets: [decision 0008](docs/decisions/0008-neighborhoods-first-featured-streets.md) (2026-11-27)
- [x] Replace competitor blocking with a heads-up and flagged log entries: [decision 0007](docs/decisions/0007-competitor-heads-up-not-block.md) (2026-11-27)
- [x] Accessibility step in the storefront builder: measurable facts, how-to-measure help, owner-only ADA guidance and fixes, facts-only public section (2026-11-27)
- [x] Admin tools in the shopper prototype: queue, role, region and own-shop checks with routing, same-category heads-up, second approvals, hash-chained append-only log, owner history and public summary (2026-11-27)
- [x] "What we carry" search in the shopper prototype: products to likely shops, with reasons, searchable by region (2026-11-27)
- [x] Storefront builder in the shopper prototype: claim, six-step interview, progress meter, live preview and publish, all in the browser (2026-11-27)
- [x] Real storefront images in the shopper prototype: Wikimedia Commons photos where available, then Google Street View aimed from each shop's own street (2026-11-27)
- [x] **T-01** Clickable shopper prototype: region pages, walk-a-street for three corridors (since reworked as neighborhood street views and featured streets), claimed and unclaimed shop pages: [poc/shopper-prototype](poc/shopper-prototype/) (2026-11-26)

- [x] **T-02** OSM import and data-quality check for 14 neighborhoods around Parkrose, with candidate corridor counts: [poc/parkrose-seed-data](poc/parkrose-seed-data/) (2026-11-26)
- [x] **T-10** Boundary data source: PortlandMaps `Public/Boundaries` layers 1 and 13; license terms checked under O-10 (2026-11-26)
- [x] Set up the repo structure for docs and proofs of concept (2026-11-26)
- [x] Add regions and admin accountability to the concept and architecture docs (2026-11-26)
- [x] Decide which goods qualify: [decision 0001](docs/decisions/0001-eligibility-online-substitutable-goods.md) (2026-11-26)
