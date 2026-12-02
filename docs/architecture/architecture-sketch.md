# Architecture sketch

A small TypeScript stack: one Node API and admin app on Render, Postgres with full-text, vector and geographic search, object storage for photos, and a mostly static public site rebuilt from the database. It fits a volunteer budget and a Phase 1 pilot, and grows into the later phases without a rewrite.

## Components

Choices are the defaults from [decision 0006](../decisions/0006-stack-and-license.md).

| Component | Role | Choice |
| --- | --- | --- |
| Public site | Shop pages, region pages, the street view, themes, featured-item feeds | Astro static pages, CDN-cached, rebuilt when data changes |
| Storefront builder | Owner interview, photo upload, claim flow | Same Astro app: server-rendered routes (Node adapter) with small interactive components; phone-first, autosave |
| Admin console | Moderation, eligibility, report queue, curation, exposure dashboard, admin log browser | Same Astro app, role-gated |
| API | Shops, products, reports, votes, follows, feeds, admin actions | Fastify + TypeScript on Render |
| Database | Structured shop and product data, regions, search | Postgres with full-text search, pgvector, PostGIS and `ltree`, on Render |
| Photo storage | Storefront, interior, owner, featured-item images | Cloudflare R2 (S3-compatible), resized on upload |
| Background jobs | Image tagging, embeddings, nudges, digests, OSM import, feed builds, log exports | A worker on Render plus a scheduled job runner |
| Email | Claim codes, vote confirmations, owner nudges, region digests | Postmark, behind a small interface so it can be swapped |

## Core data model

| Entity | Key fields | Notes |
| --- | --- | --- |
| Shop | name, slug, presence type, address or neighborhood, geo point, hours, phone, links, story fields, status, last confirmed date | Presence type: storefront, market, studio, online-first |
| Region | name, slug, level, kind (place or community area), parent, path, boundary geometry, stewards, status | Places form a strict tree; community areas can overlap it |
| Region membership | shop, region, is primary | Computed from shop location and region boundaries; recomputed when either changes |
| Featured street | street name, house-number range, name, blurb | Optional; street-view order is computed from street and house number ([decision 0008](../decisions/0008-neighborhoods-first-featured-streets.md)) |
| User | email, verified flag | Login by email magic link; no passwords; one account can be both owner and admin |
| Owner claim | user, shop, role (primary or editor), method, verified by, date, status | Edit rights for a shop; one primary, up to five editors |
| Admin role | user, region, role type, granted by, dates | Covers the region and everything below it |
| Affiliation | user, shop or organization, relationship, declared date | Drives conflict checks; visible to all admins |
| Admin action | sequence number, actor, role, region, action type, target, before, after, reason, timestamp, previous entry hash | Append-only, tamper-evident |
| Photo | shop, kind (storefront, interior, owner), date added, tags | Tags from image model, reviewed by owner |
| Shelf item | shop, photo, caption, highlight tag, tag expiry, date added | Featured items; "New" expires automatically |
| Carries | shop, category tags, known for, unexpected items, embedding | Powers "what we carry" search |
| Report | shop, type, note, reporter hash, status, routed to | Never public; escalation timestamps |
| Vote | shop, voter hash, period | Feeds the favorites pool; counts never shown |
| Exposure | shop, region, slot, date, impression count | Aggregated daily for fairness, per region |
| Follow | region, email, confirmed flag | Region digests only, double opt-in; shops link to their own channels instead of per-shop follows |
| Collection | title, curator, region, shops, start and end dates | Curated themes, scoped to a region |

## Key flows

1. **Seeding:** a job imports OSM shop tags for a neighborhood, cross-checks the Oregon registry, and creates unclaimed stub shops for volunteer review. After launch, shops are also added by owners (live once verified), from confirmed shopper suggestions, or by admins, each with a duplicate check ([decision 0013](../decisions/0013-adding-shops-after-launch.md)).
2. **Claiming:** an owner requests a claim, gets a code by mail, phone or association vouch, and gains edit rights.
3. **Publishing:** saving a page triggers jobs that resize photos, tag images, refresh embeddings, rebuild the page and feeds, and queue newly featured items for the next region digest.
4. **Discovery:** each region page request picks shops per slot by the rotation rules for that region, logging exposure against it.
5. **Search:** a query is embedded and matched against shop and shelf embeddings, blended with full-text scores and filtered to the chosen region and everything below it; results say "likely carries."
6. **Admin actions:** every admin write goes through one service that checks role scope and conflicts, applies the change and writes the log entry in the same transaction.
7. **Region registration:** a proposed region is checked for overlap and naming, approved by a parent-region admin, then shop memberships are computed and its pages go live.
8. **Freshness:** a scheduled job sends owner nudges, escalates stale reports to region stewards and admins, and expires "New" tags.

## Regions

- **Tree storage:** each region stores its parent and a materialized path, such as `portland.alberta-arts.alberta-st`, so "this region and everything below it" is one indexed query (Postgres `ltree`).
- **Boundary sources:** Portland neighborhoods from PortlandMaps `Public/Boundaries` layer 1 and city limits from layer 13, with OSM administrative boundaries elsewhere ([decision 0003](../decisions/0003-region-defaults.md)). Portland's shared-area polygons ("A/B") give a shop membership in both neighborhoods, with the first-named as primary. A working import is in [poc/parkrose-seed-data](../../poc/parkrose-seed-data/).
- **Neighborhood list:** each community's admins maintain its neighborhoods and sections as a list (decision 0018). Boundary files are optional; when present and matched by name, they place new shops automatically and draw maps.
- **Neighborhood from address:** when a storefront address is entered on Add your shop, Suggest a shop or an admin's Add a shop, it's geocoded once and checked against the boundaries, pre-selecting the neighborhood and keeping the real map point (decision 0022). Use the city's address service or a self-hosted geocoder (Nominatim, Pelias, Photon); the prototype uses public Nominatim within its usage policy. Studio and home addresses are never geocoded.
- **Activation:** a region gets its own page, slots and digest at five published shops; below that, the parent region's page shows its shops as a section.
- **Geometry:** region boundaries and shop points live in PostGIS. Membership is a point-in-polygon check, cached in the region membership table so page and search queries don't redo the geometry.
- **Roll-up:** a shop's primary region is the smallest place that contains it. Ancestor regions include it through the path, not through duplicate rows.
- **Routing:** URLs mirror the place path (`/portland/alberta-arts/alberta-st`). Each instance is one community, no larger than a city ([decision 0029](../decisions/0029-one-community-per-instance.md)), so there's no state or multi-city level. Community areas get their own path under the place that contains them, plus a short alias. Every listing, search, feed and API endpoint takes a region parameter.
- **Placement by presence type:** storefronts use their address point, studios and home-based sellers an approximate neighborhood point, market vendors their market's region plus dates, and online-first brands their home neighborhood.
- **Static builds:** each region page is generated like a shop page, and a shop change rebuilds its pages and its ancestor regions' feeds.

## Admin accountability

- **Single write path:** admin changes go only through an admin action service. Database permissions stop the app from touching moderated tables any other way.
- **Append-only log:** the app's database user can insert into the admin action table but not update or delete it, and a trigger rejects any attempt. Each entry stores a hash of the previous entry, so a missing or altered row breaks the chain.
- **Outside copies:** a scheduled job exports new log entries and the latest chain hash to storage controlled by the home organization, so a database admin couldn't quietly rewrite history.
- **Authorization check, in order:** (1) the role allows the action, (2) the role covers the target's region, (3) the actor isn't affiliated with the target shop, (4) drastic actions have a second approval from an admin not affiliated with the shop. Blocked actions are routed to eligible admins, and the block itself is logged.
- **Same-category heads-up:** when an admin acts on a shop with the same primary interest chip as one they're affiliated with, in the same neighborhood or within 1.6 km, the service returns a heads-up (offering recusal) and flags the log entry ([decision 0007](../decisions/0007-competitor-heads-up-not-block.md)). Computed on demand; no stored competitor links.
- **Second approvals:** drastic actions are stored as pending until a second unconflicted admin approves, and they expire after 7 days. Both the request and the approval are logged.
- **Role lifecycle:** roles carry a start and end date (one year), and a scheduled job lapses roles with no actions in six months.
- **Views:** a log browser for all admins, filterable by admin, shop, region, action and date; a per-shop history for owners; a periodic per-admin activity summary; and a public monthly summary per region with counts only.

## Claims

- **Verification methods:** phone or text code to the shop's number on record (15 minutes), email at the shop website's domain (7 days), association or market vouch, or a steward in person. Postcards, and registry plus video call, are arranged on request. Five attempts per claim. A verified claim goes live; an admin confirms independence afterward and can hide the shop if it can't be confirmed ([decision 0024](../decisions/0024-claim-flow.md)).
- **Data:** an owner claim records its method and verifier. Each shop has one primary owner and up to five editors.
- **Disputes and transfers:** a competing claim locks the page to its current content and opens a two-admin review. A transfer waits 14 days for the previous owner to object.
- **Full design:** screens, states, limits, editors, transfers, disputes and volunteer drafts are in [claim-flow.md](claim-flow.md) (T-13).
- **Stub pages:** a shop's status (stub, claimed, hidden) controls what the page renders and keeps stubs out of featured slots.

## Tunable settings

Featuring, voting and freshness values from [decision 0005](../decisions/0005-featuring-and-freshness-parameters.md) live in a settings table, scoped to a region with inheritance from the parent region. Changing a region's featuring settings is a drastic action, so it goes through the admin action service.

## Search and image tagging

- Embeddings for each shop's carries text and each shelf item caption, stored in pgvector
- Image tagging of interior and shelf photos with a vision model; tags shown to owners for approval before they affect search
- Hybrid ranking: semantic similarity plus keyword match plus distance; no ranking by votes or payment

## Open formats and integrations

- schema.org LocalBusiness and Product markup on every page
- RSS per shop, per neighborhood and for featured-item highlights; iCal for market dates and events
- OSM contribution workflow for corrected hours (manual review first)
- Google Business Profile sync in Phase 3, owner-authorized

## Privacy and security

- No shopper accounts for browsing; interest chips and passport stored in the browser only
- Voter and reporter identities stored as salted hashes; owners never see who reported
- Home-based sellers store a neighborhood and an approximate point, never a street address
- Owner login by email magic link with rate limiting; admin roles separate from owner roles

## Phase 1 build scope

Shop, region (with the place tree seeded for Portland and the pilot neighborhood), featured streets, user, claim, admin role, affiliation, admin action, photo, shelf item and report entities; region links and filters, builder, claim flow, shop pages, the street view, wildcard and curated slots, report queue, the admin action service with conflict checks and the log browser, region digest sign-up, schema.org markup, and the QR poster generator. Search, voting, digests, syncs and open region registration wait for Phases 2 and 3.
