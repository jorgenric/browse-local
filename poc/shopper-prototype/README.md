# Shopper prototype

A clickable, phone-first prototype of the shopper side of Window Walk, built with Astro on real East Portland shop data. This is T-01 in the [to-do list](../../TODO.md).

**Question:** Does browsing feel like window shopping when it's built on real, thin public data, and does the region structure (state › city › neighborhood, with optional featured streets) work as navigation?

## Run it

Requires Node 18 or later.

```sh
npm install
npm run dev       # live-reloading dev server at http://localhost:4321
# or
npm run build && npm run preview
```

Start at `/or/portland/`.

## What's in it

| Page | Path | Shows |
| --- | --- | --- |
| State | `/or/` | Portland as a registered city; other cities shown as not yet registered |
| City | `/or/portland/` | Map of the 14 neighborhoods tinted by section, **Explore Portland** (Sections, Neighborhoods grouped by section as cards listing every shop, and Featured streets tabs; `#sections`, `#hoods` and `#streets` links open one), Highlights, and every shop with search and category filters. Neighborhoods below the five-shop minimum have no page of their own; their card lists their shops |
| Section | `/or/portland/east-portland/`, `/central-northeast/`, `/southeast/` | One of Portland's district coalitions under a plain name ([decision 0009](../../docs/decisions/0009-areas-from-district-coalitions.md)). Same shape as a neighborhood page: quick links, Highlights, Find a shop with a street view that goes neighborhood by neighborhood (brown neighborhood signs; the picker chooses the area, a neighborhood or a street), the area's neighborhoods, each on the same card listing all its shops (with a link to the neighborhood's page when it has one), featured streets, map, Follow |
| Neighborhood | `/or/portland/southeast/montavilla/` etc. | Intro with **Find a shop in Montavilla**, **Walk Montavilla** and **Surprise me** buttons, featured slots, then **Find a shop**: search and Filter by category at the top, driving **Walk [neighborhood]**, a street view of every shop grouped by street in house-number order, with street signs, block markers and a green street picker ("All Montavilla" or one street; clicking a street sign picks it too). Search results show their "Likely carries" reasons in the walk, and a notice says when search or filters are narrowing it. `?at=<shop-slug>` starts at a shop. Then any featured streets, a small map and region digest sign-up. Generated only for neighborhoods with five or more shops ([decision 0003](../../docs/decisions/0003-region-defaults.md)) |
| Featured street | `/or/portland/streets/se-stark/`, `/streets/ne-sandy/`, `/streets/ne-halsey/` | A destination alongside neighborhoods, not inside one: the city page's **Explore Portland** offers Neighborhoods and Featured streets as side-by-side tabs, and the breadcrumb reads Portland › street. Each page has its own intro, blurb and map of the neighborhoods it runs through, then Find a shop with the street view, featured slots, street photos, links to its neighborhoods and a follow sign-up. Set in `src/data/corridors.json` as a street and house-number range ([decision 0008](../../docs/decisions/0008-neighborhoods-first-featured-streets.md)) |
| Shop | `/shop/<slug>/` | **Claimed** (Storied Vintage, Ed's House of Gems, Namaste Indian Bazaar): story, featured items, known for, how to visit. **Unclaimed** (everyone else): facts only, "likely carries," claim box. A **walk bar** pinned to the bottom of the screen returns to the neighborhood street view at this shop, and steps to the previous and next shops in the neighborhood's walk order |
| Shop status | `/shop/<slug>/status/` ("Closing or moving?" on the shop page, and the builder) | For owners: **closed for a while** (reopening date, note), **closing for good** (last day, goodbye note, where to find them next; confirmed with a code sent to the shop's phone, shown on screen in the prototype) or **moved**. Applies right away to the shop page, cards and street view (closed shops leave Highlights; closed-for-good shops leave the street view), is logged for admins, and **"We're open again"** undoes it at any time ([decision 0012](../../docs/decisions/0012-owners-set-shop-status.md)) |

| Search | `/search/?q=…&in=…` (header link), plus **Find a shop** on every city, neighborhood and featured-street page | **"What we carry" search** for a thing, not a store. Results are shop cards labeled **Likely carries**, each with its reasons, such as "Known for: Art Deco lamps," "Featured item: Starter rock tumbler," "Their website lists: Bedroom Furniture" or "Hardware stores often carry paint." A search can be limited to a neighborhood or a featured street, and offers to widen to all of Portland when results there run thin. Includes example searches |
| Admin tools | `/admin/` (linked from Prototype controls) | Switch between five **fictional admins**: a region admin, three moderators and a steward, two of them affiliated with real shops. Each has a **home area** (Portland, a section or a neighborhood): items land in the nearest local admin's queue first, any admin can act anywhere, and acting outside your home area is flagged ([decision 0011](../../docs/decisions/0011-home-areas-and-countered-actions.md)). **Drastic actions are scheduled 7 days ahead** on a Scheduled tab, with the owner notified; simulate an owner's counter or the week passing. A scheduled closure shows **"Reported closed"** on the shop's page, cards and street view, and any shopper can answer **"Is this wrong?"** with a note, which returns it to the queue and shows **"Call ahead"** until an admin confirms it's open. A **Content** tab edits what can't be generated: featured streets (with suggested stretches, a live preview and a `corridors.json` export) collections (Portland-wide or one neighborhood, with suggested themes and a "where it can appear" preview), and **shop fixes**: a generated "needs a look" list (possible duplicates, "moved" shops whose map needs updating, dead websites, no street address, eligibility to review), then category, address and map position, status, merging a duplicate, or hiding / "not a fit" (scheduled 7 days, owner notified), with a `shop-fixes.json` export the build reads; every edit needs a reason and goes in the log. The **queue** holds shopper reports, claims, a disputed claim, eligibility questions and content reviews, including pages published in the builder. Every action needs a reason and is checked for role, region and own shop (decisions 0004 and 0007). Acting on a nearby shop in the same category shows a **heads-up** with Recuse, and flags the log entry. Blocked items are **routed** to an eligible admin, and **drastic actions** wait for a second admin. The **append-only action log** is chained with SHA-256 hashes; "Simulate tampering" shows a broken chain. There's a **public monthly summary** (counts only). Shop pages show owners the actions taken on their shop, and a shop marked closed gets a banner and card badge |
| Storefront builder | `/shop/<slug>/build/` (from "Claim this shop," or "Edit it in the storefront builder" on claimed shops) | **Claim:** pick a verification method from decision 0002; verification is pretended. **Six skippable steps:** basics, front door, inside, who we are, what we carry (with the featured items), and how to visit. A **progress meter** lists what's missing, and a **live preview** sits beside the form, or behind a Preview tab on phones. **Publish** shows the owner's page in place of the listing, and puts their storefront photo, "Owner page" badge and tagline on cards and in the street walk |

**Behavior:**

- **Open now** is computed in the browser from OSM opening hours, in Portland time.
- **Filter by category** narrows any shop grid. The choice is remembered on this device only.
- **Featured slots** reshuffle on every visit, following the rules in decision 0002: unclaimed pages stay out of slots.
- **Prototype controls** in the header can let unclaimed shops into slots, light every window to preview a fully claimed street, or switch to illustrations only.
- **Appearance:** the prototype controls set Light, Dark or Auto (match the device). The choice is remembered, and `?theme=light` or `?theme=dark` in an address sets it too.
- **Color palettes:** the prototype controls switch between Original, Porch Light, Rose City, Market Day, and Evergreen & Brass. Each has light and dark versions and its own category colors. The choice is remembered in the browser. Adding `?palette=porch` (or `rose`, `market`, `evergreen`, `original`) to any address selects a palette, which is handy for sharing a specific look. The colors are defined in [src/layouts/Base.astro](src/layouts/Base.astro).
- **Region digest sign-up and report** forms explain what would happen instead of sending anything.
- **Stay in touch** ([src/lib/channels.ts](src/lib/channels.ts)) replaces per-shop following. Shop pages link to the shop's own channels. The builder's basics step has a **"Where else to find you"** list, prefilled from links found on the shop's website. Owners pick from up to 8 platforms:
  - **Stay in touch:** newsletter, events calendar
  - **Social:** Instagram, Facebook, TikTok, Pinterest, YouTube, Threads, Bluesky
  - **Shop online:** online store, Etsy, eBay
  - **Local:** Nextdoor
  - **Other:** a custom link with its own label

  "@handles" become links, mismatched links get a warning, and review sites (Yelp, Google) and wholesale (Faire) are excluded. The public list shows the newsletter and events first, then social, online shops, local and other, with the website last. Following is offered only at the region level ("Follow Montavilla"), where pooled updates give a digest enough to say.
- **Find a shop** ([src/components/FindShops.astro](src/components/FindShops.astro)) puts search, the category filter and the region's full shop grid in one section, below the neighborhood-focused parts of the page (featured slots, walk a street, neighborhoods). A "Find a shop ↓" button in the intro jumps to it. Typing ranks and narrows the grid in place with each card's "likely carries" reason. Category filters narrow further, and their counts follow the search. Clearing restores the full list, and a link carries the search to all of Portland.
- **Search runs in the browser** ([src/lib/search.ts](src/lib/search.ts)) over an index built into the search page. It matches what each shop is known for, its featured items, website product labels, name and category. A hand-made vocabulary links everyday products to the kinds of shops likely to carry them ("canning jars" → kitchen, housewares, hardware and grocers), and two-word products such as "board game" are treated as one term. The last word is what's being searched for and must match; earlier words refine it, so "rock tumbler" doesn't return a record shop's "Alt Rock" section. Pages published in the builder are searchable in the browser that built them. A few grocers have hand-added cuisine keywords (`HINTS`) because their names don't say what's special about them. In the real service, owners would supply this, and meaning-based search would replace the vocabulary.
- **"More things we carry"** (builder, What we carry step) is an optional text list next to the 12 featured items. It holds one item per line, up to 200, with no photos needed. Pasting is supported: the first cell of a spreadsheet row is kept, bullets and numbering are stripped, and duplicates and over-long lines are handled. Shoppers see it as a collapsed "See N more things they carry" list with an updated date and a not-a-stock-list note. It powers search ("In their list: Ghee"), weighted a little below "Known for" and counted once per search word, so a long list can't swamp other shops. The three claimed shops have sample lists. It's the lighter alternative to a CSV stock upload, which raised issues around stock promises, messy point-of-sale data, ranking fairness and scraping.
- **Owner-chosen categories** (builder, What we carry step) are kept in pick order, with a **Primary category** choice. For pages published in this browser:
  - The **primary** category sets the awning color and the card and street-view labels. It decides "shops like this" matching in search ("Kitchen stores often carry…") and when admins get a same-category heads-up.
  - **All** picked categories count for the category filters (counts are recalculated) and for curated collections.
  - Changing the primary category on publish writes a "Change primary category" entry to the admin log, visible to admins and in the owner's shop history.

  Not yet covered: the static "More … shops nearby" list on shop pages still uses the map category.
- **The builder's Accessibility step** ([src/lib/accessibility.ts](src/lib/accessibility.ts)) asks for measurable facts in four groups:
  - **Getting there:** parking and accessible spaces, distance and surface to the door, curb ramp
  - **Getting in:** entrance steps, ramp rise and length, door clear width and type, threshold, vestibule
  - **Inside:** steps inside, narrowest aisle, counter height, seating. Restroom and fitting room are each marked ADA accessible, partly accessible or not accessible, with a checklist of ADA features (★ core features: step-free to reach, 32 in door, 60 in turning space, plus grab bars, toilet height and a roll-under sink for restrooms, or a wall bench for fitting rooms). Shoppers see "ADA accessible" only when every core feature is checked; otherwise they see the features that are present.
  - **Help and sensory:** help offered, lighting, music, quiet times, and fragrances: fragrance-free, some scented products or strong scents, with where they are. "Fragrance-free" is searchable.

  Each question explains how to measure. Owners see live guidance against the 2010 ADA Standards (good / note / below, with low-cost fixes): the parking-space table, the 1:12 ramp slope, the 32 in door clear width, 36 in aisles (32 in for short stretches), thresholds of 1/2 in or less, and 36 in counter sections. Shoppers see a facts-only Accessibility section, never a compliance verdict. Follow-up questions appear only when relevant. Owners who report no entrance steps become findable by searching "step-free" or "wheelchair." This is a guide, not a legal compliance check (see O-13 in the to-do list).
- **The storefront builder saves everything in the browser.** Answers go to localStorage. Photos are shrunk on the device (longest side 1,200 px) and kept in IndexedDB. Nothing is uploaded, and "Start over" clears it all. The code is in [src/lib/builder-store.ts](src/lib/builder-store.ts). One renderer, [src/lib/render-owner-page.ts](src/lib/render-owner-page.ts), draws both the live preview and the published page, and it escapes everything the owner types.

## Content and data

- **Shop facts:** name, category, address, hours, phone and website come from [poc/parkrose-seed-data](../parkrose-seed-data/), copied into `src/data/` so this PoC stays self-contained. To refresh, rebuild the seed data and copy `data/shops.json` and `data/neighborhoods.geojson` here.
- **Display filter:** core and review shops are shown, except categories a person would most likely leave out (convenience stores, tobacco, alcohol and similar). See `HIDE_CATEGORIES` in [src/lib/data.ts](src/lib/data.ts).
- **Hand fixes:** two addresses (Milwaukie Lumber's Stark Street yard, and Cosmic Monkey Comics, which has no address in OSM) are fixed in `ADDRESS_FIXES`.
- **Sample content:** the stories, owner quotes, featured items and prices for the three claimed shops are **invented**, in [src/lib/sample-content.ts](src/lib/sample-content.ts).
- **Storefront drawings** are generated per shop in [src/components/Storefront.astro](src/components/Storefront.astro). The awning color comes from the interest chip, the window display shows category glyphs, and claimed shops have lit windows.
- **Storefront photos** come from Wikimedia Commons under open licenses (CC BY, CC BY-SA, CC0 or public domain). They are downloaded at 800 px to `public/photos/`, with author, license and source in `src/data/photos.json`, and shown with credits on shop pages and at `/credits/`. Shops without a photo keep their illustration.

  To refresh the photos:

  ```sh
  node scripts/fetch-commons-photos.mjs
  ```

  The script finds geotagged files near each shop, plus name searches, and keeps only files whose title names the shop. Check every match by eye:
  - put bad matches in `src/data/photo-rejects.json`
  - put the best storefront shot for a shop in `src/data/photo-picks.json`
  - then re-run

  The script stays within Wikimedia's rate limits by making a few wide area searches rather than one per shop.
- **Google Street View** fills in for shops without an open photo, when `PUBLIC_STREETVIEW_KEY` is set in `.env` (gitignored; restrict the key to the Street View Static API and `http://localhost:4321/*`). It runs entirely in the browser at view time ([src/components/ShopVisual.astro](src/components/ShopVisual.astro)), and nothing is stored, per Google's terms. For each storefront near the screen, the page:
  1. starts from the point on the shop's own street in front of it, from OSM street centerlines (`src/data/frontage.json`, built by `node scripts/fetch-frontage.mjs`)
  2. asks Street View's free metadata service for the nearest panorama there
  3. keeps only Google's own street imagery: the copyright must say Google and there must be a capture date. That rules out user uploads (credited to a person) and business indoor tours (no date).
  4. requests that panorama with the camera turned toward the shop
  5. labels the image "© Google" with its year

  If no panorama is found, the illustration stays. Only the final image request counts against the API quota: about one per storefront shown.

## Notes

- **Astro 5.18.2 is used, not the current Astro 7.** It's the most recent release whose APIs I could rely on without checking. The production build (T-12) should start on the current major version.
- **Not included:** voting, and the admin side of region registration and role grants. They are separate proofs of concept.

## What we learned (2026-11-26)

- **Corridors cross neighborhood lines, and cost setup for every one.** Two of the three did: NE Sandy runs from Rose City Park into Roseway, and NE Halsey from Hazelwood into Parkrose Heights. Rather than force a rule, [decision 0008](../../docs/decisions/0008-neighborhoods-first-featured-streets.md) drops corridors from the places tree: every neighborhood gets a generated street view grouped by street and house number, and corridors become optional featured streets.
- **Strict slot rules leave early pages bare.** With unclaimed pages kept out of featured slots, a neighborhood with one claimed shop has a one-card wildcard, no collection and one update. With 25 claimed shops, the Phase 1 gate, that eases, but launch-day pages look empty. Letting unclaimed shops into the wildcard slot only is worth considering (C-18). Try it with the prototype controls.
- **Illustrated storefronts carry the window-shopping feel surprisingly well**, and the lit-window effect makes claiming visible on the street. Generated facades could be a lasting feature for unclaimed pages, not just a prototype stand-in.
- **The five-shop minimum works as navigation.** Seven of the 14 neighborhoods fall below it and show as sections on the city page, which reads naturally. Russell, Wilkes and Woodland Park have no qualifying shops mapped at all.
- **Openly licensed storefront photos barely exist for these streets.** Wikimedia Commons has about 2,000 geotagged files across the 14 neighborhoods, but only three shops matched, and only two are in the prototype's display set (Hungry Heart Bakery on SE Stark, and King's Bakery). Four street scenes cover SE Stark; NE Sandy and NE Halsey have none. For real photos at scale, the options are:
  - Mapillary, which is openly licensed and needs a free access key
  - Google Street View, shown at view time through the official API with your own key
  - a volunteer photo walk, which the concept's seeding plan (O-07) already calls for
- **Street View gives near-complete coverage once it's aimed from the right street.** Its default "nearest panorama" logic showed business interior tours, alleys and parking lots behind shops. Aiming from the point on the shop's address street, and keeping only dated Google imagery, gives recognizable shopfronts along all three corridors (KB Custom Frames, Storied Vintage, Nam Phuong and Field Day on Sandy, and the Halsey shops). Images are one to four years old, and some show a neighbor when a shop's map point is off. In the real service, Street View could be a fallback for unclaimed pages, at Google's per-image price and with live loading only. Owner and volunteer photos remain the goal.
- **Blocking competitors got in the way more than it protected.** With four admins, the competitor rule blocked routine work, like answering an hours report for a nearby shop, and routed everything to the one admin without shop ties. Decision 0007 replaced it with a heads-up and flagged log entries. The own-shop block, two-admin drastic actions, the hash-chained log and owner visibility remain.
- **Owner words make search work.** For a specific product, shops whose owners described what they carry win clearly. "Rock tumbler," "sari," "pressure cooker" and "vintage lamp" each land on exactly the right shop, while everything else matches only by category ("secondhand shops are a good bet"). That's a concrete pitch to owners: a few words in "known for" and the featured items make you the answer to searches. Category-only results are still useful, but broad. "Korean groceries" lists 31 shops, and only the hand-tagged Boo Han is clearly right.
- **Photos and illustrations mix well on the street.** A real storefront between illustrated neighbors reads naturally, which supports keeping illustrations as the fallback for unclaimed pages.
- **Phone layout holds at 400 px wide**, including the swipeable street. It was checked with screenshots in light and dark modes, not yet on a real device.
