# Architecture sketch

A small TypeScript stack: one Astro app serving server-rendered pages behind a CDN, the storefront builder and the admin pages; a background worker; Postgres with PostGIS; and S3-compatible storage for photos. Each instance serves one community, no larger than a city, and is a container, a database and a storage bucket that another city can deploy with configuration and data only. Decisions [0031](../decisions/0031-server-rendered-pages-with-cdn.md) to [0036](../decisions/0036-build-defaults.md) set the build defaults; [0029](../decisions/0029-one-community-per-instance.md) sets the one-community scope.

## Components

| Component | Role | Choice |
| --- | --- | --- |
| Web app | Public pages, the street view, search, the storefront builder, claims, admin pages | One Astro app with the Node adapter: server-rendered pages cached at the CDN and cleared when data changes ([0031](../decisions/0031-server-rendered-pages-with-cdn.md), [0032](../decisions/0032-one-app-and-code-layout.md)) |
| Rules package | Fit and eligibility, seed screening, categories, hours, admin authorization and conflict checks, featured scoring, region placement | Plain TypeScript in `packages/rules`, shared by the app, worker and tools |
| Database | Shops, regions, settings, content, accounts, the admin log | Postgres with PostGIS and full-text search; Drizzle ORM and migrations ([0036](../decisions/0036-build-defaults.md)) |
| Photo storage | Storefront, interior, owner and featured-item photos; admin log exports | S3-compatible bucket, Cloudflare R2 by default; resized on upload with metadata stripped |
| Worker | 7-day waits, nudges, digests, lapsing roles, website checks, cache clearing, log exports | Second process from the same image, with a Postgres-backed job queue (pg-boss) |
| Email | Sign-in links, claim codes, owner nudges, region digests | Postmark by default, behind a small interface |
| Seed tool | OpenStreetMap, boundaries and website checks into `browse-local-seed/1` files | Offline command-line tool in `tools/seed` |
| Deployment | One instance per community | Container image plus Postgres plus bucket; a one-click Render setup by default, docker-compose for self-hosting ([0033](../decisions/0033-instance-packaging-and-operations.md)) |

Settings and admin-edited content live in the database; files are for first setup, imports and exports ([0034](../decisions/0034-settings-and-content-in-the-database.md)). Page addresses start below the city: `/southeast/montavilla/`, `/streets/se-stark/`, `/shop/<slug>/` ([0035](../decisions/0035-page-addresses-without-the-city.md)).

## Core data model

| Entity | Key fields | Notes |
| --- | --- | --- |
| Shop | name, slug, presence type, address or neighborhood, geo point, hours, phone, links, story fields, status, last confirmed date | Presence type: storefront, market, studio, online-first |
| Region | name, slug, level, kind (place or community area), parent, path, boundary geometry, stewards, status | Places form a strict tree; community areas can overlap it |
| Region membership | shop, region, is primary | Computed from shop location and region boundaries; recomputed when either changes |
| Shopping block | street, house-number range, name, blurb, hidden flag | Found in the shop data (about ten blocks with five or more shops); admins name, hide or add them ([decision 0028](../decisions/0028-featured-places-and-likes.md)) |
| User | email, verified flag | Login by email magic link; no passwords; one account can be both owner and admin |
| Owner claim | user, shop, role (primary or editor), method, verified by, date, status | Edit rights for a shop; one primary, up to five editors |
| Admin role | user, region, role type, granted by, dates | Covers the region and everything below it |
| Affiliation | user, shop or organization, relationship, declared date | Drives conflict checks; visible to all admins |
| Admin action | sequence number, actor, role, region, action type, target, before, after, reason, timestamp, previous entry hash | Append-only, tamper-evident |
| Photo | shop, kind (storefront, interior, owner), date added, tags | Tags from image model, reviewed by owner |
| Shelf item | shop, photo, caption, highlight tag, tag expiry, date added | Featured items; "New" expires automatically |
| Carries | shop, category tags, known for, unexpected items, embedding | Powers "what we carry" search |
| Report | shop, type, note, reporter hash, status, routed to | Never public; escalation timestamps |
| Like | shop, hashed device or network, date | Hidden popularity signal on a capped, diminishing scale; never confirmed, counts never shown, rate-limited ([decision 0028](../decisions/0028-featured-places-and-likes.md)) |
| Featured signals | region or block, shop count, recent adds and updates, capped like weight | Refreshed every few minutes for the browser's Featured places pick; replaces exposure counting ([decision 0028](../decisions/0028-featured-places-and-likes.md)) |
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

- **Tree storage:** each region stores its parent. The tree is only city → district → neighborhood, so a plain parent link is enough; no `ltree` ([0036](../decisions/0036-build-defaults.md)).
- **Boundary sources:** Portland neighborhoods from PortlandMaps `Public/Boundaries` layer 1 and city limits from layer 13, with OSM administrative boundaries elsewhere ([decision 0003](../decisions/0003-region-defaults.md)). Portland's shared-area polygons ("A/B") give a shop membership in both neighborhoods, with the first-named as primary. A working import is in [poc/parkrose-seed-data](../../poc/parkrose-seed-data/).
- **Neighborhood list:** each community's admins maintain its neighborhoods and sections as a list (decision 0018). Boundary files are optional; when present and matched by name, they place new shops automatically and draw maps.
- **Neighborhood from address:** when a storefront address is entered on Add your shop, Suggest a shop or an admin's Add a shop, it's geocoded once and checked against the boundaries, pre-selecting the neighborhood and keeping the real map point (decision 0022). Use the city's address service or a self-hosted geocoder (Nominatim, Pelias, Photon); the prototype uses public Nominatim within its usage policy. Studio and home addresses are never geocoded.
- **Activation:** a region gets its own page, slots and digest at five published shops; below that, the parent region's page shows its shops as a section.
- **Geometry:** region boundaries and shop points live in PostGIS. Membership is a point-in-polygon check, cached in the region membership table so page and search queries don't redo the geometry.
- **Roll-up:** a shop's primary region is the smallest place that contains it. Ancestor regions include it through the path, not through duplicate rows.
- **Routing:** URLs mirror the place path below the city (`/northeast/alberta-arts/`), since each site is one city ([0035](../decisions/0035-page-addresses-without-the-city.md)). Each instance is one community, no larger than a city ([decision 0029](../decisions/0029-one-community-per-instance.md)), so there's no state or multi-city level. Community areas get their own path under the place that contains them, plus a short alias. Every listing, search, feed and API endpoint takes a region parameter.
- **Placement by presence type:** storefronts use their address point, studios and home-based sellers an approximate neighborhood point, market vendors their market's region plus dates, and online-first brands their home neighborhood.
- **Caching:** region and shop pages are rendered on the server and cached at the CDN; a shop change clears its page and its ancestor regions' pages ([0031](../decisions/0031-server-rendered-pages-with-cdn.md)).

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

- Postgres full-text search over owner-entered "what we carry" plus the category vocabulary; shop names only as a fallback ([decision 0036](../decisions/0036-build-defaults.md))
- Optional, off by default: embeddings (pgvector) for each shop's carries text and featured items, and image tagging of interior and shelf photos with tags shown to owners for approval before they affect search
- Ranking: owner-entered stock first, then category examples, then names; no ranking by likes or payment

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

Shop, region (the place tree for Portland and the pilot neighborhood), shopping block, user, claim, admin role, affiliation, admin action, photo, featured item and report entities; region links and filters, the builder, the claim flow, shop pages, the street view, Featured places and Collections, the report queue, the admin action service with conflict checks and the log browser, region digest sign-up, schema.org markup, the QR poster generator, and the setup command and guide for new instances ([decision 0033](../decisions/0033-instance-packaging-and-operations.md)). Search embeddings, image tagging, digests, syncs and open region registration wait for Phases 2 and 3.
