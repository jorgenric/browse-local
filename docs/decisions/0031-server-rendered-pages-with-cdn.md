# 0031: Pages are server-rendered and cached at the CDN, not rebuilt as a static site

- Status: accepted as default
- Date: 2026-12-02
- Decided by: Eric (defaults proposed by Claude)
- Changes: "Astro static pages, rebuilt when data changes" in [decision 0006](0006-stack-and-license.md) and the architecture sketch

## Context

The prototype is a static site: every page is generated from data files, and admin changes that alter which pages exist wait for a rebuild. The production service has owners editing their pages, admins moderating, and Featured places changing on every visit. Owners expect to see their edits right away. With one community per instance ([decision 0029](0029-one-community-per-instance.md)), sites stay city-sized, so there's no scale reason to pre-build everything.

## Decision

- Pages are rendered on the server from the database (Astro with the Node adapter) and cached at the CDN.
- A change clears the cache for the pages it affects: a shop edit clears the shop's page and its neighborhood, district, city and shopping-block pages. Clearing follows the region tree, so it's predictable.
- Pages carry short cache lifetimes as a backstop, so a missed clear corrects itself within minutes.
- Per-visitor pieces stay in the browser, as in the prototype: Featured places picked from a small signals file ([decision 0028](0028-featured-places-and-likes.md)), likes, open-now badges, remembered filters and sort.
- Big lists load on demand. A page doesn't carry every shop it could show: the city's street view and search fetch their data in pages, and storefront drawings are drawn in the browser from a small description instead of repeated in the HTML.

## Consequences

- An owner's edit shows as soon as it's saved, and no rebuild step exists for admins to wait on. The prototype's "applies when the site is rebuilt" notes go away.
- The site needs a running server, not just file hosting. Hosting stays cheap at city size (decision 0033).
- Cache clearing is a piece of code to get right and test: each kind of change lists the pages it affects.
- A page-size budget is part of the build checks (decision 0036), so a city page can't grow to the prototype's 7MB again.
