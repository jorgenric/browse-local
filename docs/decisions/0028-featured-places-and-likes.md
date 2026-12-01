# 0028: Featured places are picked by the numbers, and likes are a hidden, capped signal

- Status: accepted
- Date: 2026-11-30
- Decided by: Eric
- Changes: featured streets in [decision 0008](0008-neighborhoods-first-featured-streets.md) (now found in the data, and featured by a calculation rather than by admins); the favorites votes in [decision 0005](0005-featuring-and-freshness-parameters.md) (likes are never confirmed and level off instead)

## Context

Featured streets were set by admins, and neighborhoods weren't featured at all. That puts a lot on volunteers, favors the places they know, and stays the same from visit to visit. Decision 0005 planned favorites votes confirmed by email, which adds friction to a small gesture.

## Decision

**Featured places**

- Neighborhoods and **shopping blocks** are featured side by side. "Shopping block" is the shopper-facing name for what were called featured streets: a stretch of street with shops close together, which can cross neighborhood lines.
- **Shopping blocks are found in the shop data:** on each street, the stretch of about ten blocks with the most shops, when it has at least five.
- **Admins tidy them up rather than set them.** The admin page's Content › Shopping blocks lists every block, marked as found in the shop data or named by an admin. On a found block an admin can:
  - **Name it:** give it their own name and blurb. The named block then replaces the found one.
  - **Hide it:** take it off Featured places, search and every page, when it doesn't make sense as a place to browse (for example, shops far apart that happen to share a street). Hiding needs a reason, is logged, and can be undone. A moderator or region admin hides; a steward can't.
  - Admins can also add a block the data misses.
- **Picked on every page load.** Each place gets a score:
  - its number of shops, counted so each extra shop adds a little less
  - shops added in the last 30 days, and owner updates and page edits in the last 30 days, together capped
  - likes on its shops, capped (below)
- The pick is random, weighted by score, so stronger places come up more often but not every time.
- **The quiet pool:** about 1 pick in 10 comes from the quarter of places with the lowest scores, chosen evenly. Small, quiet or rarely updated places still get seen.
- Shown as a carousel of eight (four neighborhoods and four shopping blocks, alternating) on the home page ("Featured today"), the city page and each district page ("Featured in …"), with a short public explanation of how places are picked. Shopping blocks are also reachable from a list on each district and neighborhood page, from the Search page's block filter, and from the street views.
- Nobody can pay to be featured.

**Collections replace Highlights**

- Featured places take over most of what the Highlights section did, so Highlights is gone. Its random "wildcard" shop and its "Fresh from owners" list go with it; owner updates still show on the shop's page and count toward Featured places.
- Curated collections get their own **Collections** section on city, district and neighborhood pages (not on shopping block pages: a block is too small a place for a theme): one collection at a time, picked at random on every visit from those with at least three eligible shops there, with up to four of its shops. Eligibility is unchanged (claimed shops, unless a region setting allows unclaimed ones; closed shops left out).

**Likes**

- Shops have a **Like this store** button. A like counts at once, with no confirmation and no account.
- Counts are **never shown**.
- Likes help on a scale with **diminishing returns that levels off**: each like adds less than the one before, and beyond roughly 90 likes they add almost nothing. A shop that's clearly popular doesn't need more help, and someone pressing the button over and over can't push a shop far.
- The real platform adds **rate limiting** (per person, device and network).

## Consequences

- Featuring needs no admin work: admins only step in to name or hide a block, and changes on every visit, while still favoring places where something is happening.
- Popular places don't snowball: the shop-count scale, the cap on likes and the quiet pool all work against it.
- Owners can't buy their way in, but they can earn more appearances by keeping their page up to date.
- Starting values (ten blocks, five shops, 30 days, the like curve, the quarter and the 1 in 10) are guesses to review with pilot data (C-16).
- In the prototype, likes are saved in the browser on top of a made-up hidden starting count per shop, and the calculation runs in the browser.
