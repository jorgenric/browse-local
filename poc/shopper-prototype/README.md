# Shopper prototype

A clickable, phone-first prototype of the shopper side of Window Walk, built with Astro on real East Portland shop data. This is T-01 in the [to-do list](../../TODO.md).

**Question:** Does browsing feel like window shopping when it's built on real, thin public data, and does the region structure (state › city › neighborhood › corridor) work as navigation?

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
| City | `/or/portland/` | Map of the 14 neighborhoods, featured slots, the three corridors, neighborhoods with pages, "smaller areas" below the five-shop minimum, and every shop with interest-chip filters |
| Neighborhood | `/or/portland/montavilla/` etc. | Map, featured slots, corridors, all shops, follow form. Generated only for neighborhoods with five or more shops ([decision 0003](../../docs/decisions/0003-region-defaults.md)) |
| Corridor | `/or/portland/montavilla/se-stark/`, `/roseway/ne-sandy/`, `/hazelwood/ne-halsey/` | **Walk-a-street**: swipe storefront to storefront in address order, with cross-street signs. `?at=<shop-slug>` starts at a shop |
| Shop | `/shop/<slug>/` | **Claimed** (Storied Vintage, Ed's House of Gems, Namaste Indian Bazaar): story, Hometown Shelf, known for, how to visit. **Unclaimed** (everyone else): facts only, "likely carries," claim box. A **walk bar** pinned to the bottom of the screen returns to the street view at this shop, and steps to the previous and next shops on the corridor |

| Search | `/search/?q=…&in=…`, plus a search box on city, neighborhood and corridor pages, and in the header | **"What we carry" search** for a thing, not a store. Results are shop cards labeled **Likely carries**, each with its reasons, such as "Known for: Art Deco lamps," "On their Hometown Shelf: Starter rock tumbler," "Their website lists: Bedroom Furniture" or "Hardware stores often carry paint." A search can be limited to a neighborhood or a corridor, and offers to widen to all of Portland when results there run thin. Includes example searches |
| Storefront builder | `/shop/<slug>/build/` (from "Claim this shop," or "Edit it in the storefront builder" on claimed shops) | **Claim:** pick a verification method from decision 0002; verification is pretended. **Six skippable steps:** basics, front door, inside, who we are, what we carry (with the Hometown Shelf), and how to visit. A **progress meter** lists what's missing, and a **live preview** sits beside the form, or behind a Preview tab on phones. **Publish** shows the owner's page in place of the listing, and puts their storefront photo, "Owner page" badge and tagline on cards and in the street walk |

**Behavior:**

- **Open now** is computed in the browser from OSM opening hours, in Portland time.
- **Interest chips** filter any shop grid, and choices are saved in this browser only.
- **Featured slots** reshuffle on every visit, following the rules in decision 0002: unclaimed pages stay out of slots.
- **Prototype controls** in the header can let unclaimed shops into slots, light every window to preview a fully claimed street, or switch to illustrations only.
- **Appearance:** the prototype controls set Light, Dark or Auto (match the device). The choice is remembered, and `?theme=light` or `?theme=dark` in an address sets it too.
- **Color palettes:** the prototype controls switch between Original, Porch Light, Rose City, Market Day, and Evergreen & Brass. Each has light and dark versions and its own category colors. The choice is remembered in the browser. Adding `?palette=porch` (or `rose`, `market`, `evergreen`, `original`) to any address selects a palette, which is handy for sharing a specific look. The colors are defined in [src/layouts/Base.astro](src/layouts/Base.astro).
- **Follow and report** forms explain what would happen instead of sending anything.
- **Search runs in the browser** ([src/lib/search.ts](src/lib/search.ts)) over an index built into the search page. It matches what each shop is known for, its Hometown Shelf, website product labels, name and category. A hand-made vocabulary links everyday products to the kinds of shops likely to carry them ("canning jars" → kitchen, housewares, hardware and grocers), and two-word products such as "board game" are treated as one term. The last word is what's being searched for and must match; earlier words refine it, so "rock tumbler" doesn't return a record shop's "Alt Rock" section. Pages published in the builder are searchable in the browser that built them. A few grocers have hand-added cuisine keywords (`HINTS`) because their names don't say what's special about them. In the real service, owners would supply this, and meaning-based search would replace the vocabulary.
- **The storefront builder saves everything in the browser.** Answers go to localStorage. Photos are shrunk on the device (longest side 1,200 px) and kept in IndexedDB. Nothing is uploaded, and "Start over" clears it all. The code is in [src/lib/builder-store.ts](src/lib/builder-store.ts). One renderer, [src/lib/render-owner-page.ts](src/lib/render-owner-page.ts), draws both the live preview and the published page, and it escapes everything the owner types.

## Content and data

- **Shop facts:** name, category, address, hours, phone and website come from [poc/parkrose-seed-data](../parkrose-seed-data/), copied into `src/data/` so this PoC stays self-contained. To refresh, rebuild the seed data and copy `data/shops.json` and `data/neighborhoods.geojson` here.
- **Display filter:** core and review shops are shown, except categories a person would most likely leave out (convenience stores, tobacco, alcohol and similar). See `HIDE_CATEGORIES` in [src/lib/data.ts](src/lib/data.ts).
- **Hand fixes:** two addresses (Milwaukie Lumber's Stark Street yard, and Cosmic Monkey Comics, which has no address in OSM) are fixed in `ADDRESS_FIXES`.
- **Sample content:** the stories, owner quotes, Hometown Shelf items and prices for the three claimed shops are **invented**, in [src/lib/sample-content.ts](src/lib/sample-content.ts).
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
- **Not included:** admin tools and voting. They are separate proofs of concept.

## What we learned (2026-11-26)

- **Corridors cross neighborhood lines.** Two of the three do: NE Sandy runs from Rose City Park into Roseway, and NE Halsey from Hazelwood into Parkrose Heights. Decision 0003 makes corridors children of one neighborhood. The prototype uses a primary neighborhood plus "crosses into," which works for links but means a corridor's shops don't all roll up to its parent. This needs a rule (C-17).
- **Strict slot rules leave early pages bare.** With unclaimed pages kept out of featured slots, a neighborhood with one claimed shop has a one-card wildcard, no collection and one update. With 25 claimed shops, the Phase 1 gate, that eases, but launch-day pages look empty. Letting unclaimed shops into the wildcard slot only is worth considering (C-18). Try it with the prototype controls.
- **Illustrated storefronts carry the window-shopping feel surprisingly well**, and the lit-window effect makes claiming visible on the street. Generated facades could be a lasting feature for unclaimed pages, not just a prototype stand-in.
- **The five-shop minimum works as navigation.** Seven of the 14 neighborhoods fall below it and show as sections on the city page, which reads naturally. Russell, Wilkes and Woodland Park have no qualifying shops mapped at all.
- **Openly licensed storefront photos barely exist for these streets.** Wikimedia Commons has about 2,000 geotagged files across the 14 neighborhoods, but only three shops matched, and only two are in the prototype's display set (Hungry Heart Bakery on SE Stark, and King's Bakery). Four street scenes cover SE Stark; NE Sandy and NE Halsey have none. For real photos at scale, the options are:
  - Mapillary, which is openly licensed and needs a free access key
  - Google Street View, shown at view time through the official API with your own key
  - a volunteer photo walk, which the concept's seeding plan (O-07) already calls for
- **Street View gives near-complete coverage once it's aimed from the right street.** Its default "nearest panorama" logic showed business interior tours, alleys and parking lots behind shops. Aiming from the point on the shop's address street, and keeping only dated Google imagery, gives recognizable shopfronts along all three corridors (KB Custom Frames, Storied Vintage, Nam Phuong and Field Day on Sandy, and the Halsey shops). Images are one to four years old, and some show a neighbor when a shop's map point is off. In the real service, Street View could be a fallback for unclaimed pages, at Google's per-image price and with live loading only. Owner and volunteer photos remain the goal.
- **Owner words make search work.** For a specific product, shops whose owners described what they carry win clearly. "Rock tumbler," "sari," "pressure cooker" and "vintage lamp" each land on exactly the right shop, while everything else matches only by category ("secondhand shops are a good bet"). That's a concrete pitch to owners: a few words in "known for" and the Hometown Shelf make you the answer to searches. Category-only results are still useful, but broad. "Korean groceries" lists 31 shops, and only the hand-tagged Boo Han is clearly right.
- **Photos and illustrations mix well on the street.** A real storefront between illustrated neighbors reads naturally, which supports keeping illustrations as the fallback for unclaimed pages.
- **Phone layout holds at 400 px wide**, including the swipeable street. It was checked with screenshots in light and dark modes, not yet on a real device.
