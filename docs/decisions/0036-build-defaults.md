# 0036: Build defaults for data, images, search, accounts, jobs and engineering practice

- Status: accepted as default; each item can be revisited with its own record
- Date: 2026-12-02
- Decided by: Eric (defaults proposed by Claude)
- Builds on: decisions [0006](0006-stack-and-license.md) and [0031](0031-server-rendered-pages-with-cdn.md) to [0035](0035-page-addresses-without-the-city.md)
- Settles: T-16 (by default), parts of T-06, T-07, T-12, T-14 and T-25

## Context

With the foundations set in decisions 0031 to 0035, a set of smaller build choices remained. These are working defaults so the build can start; any of them can change with its own record.

## Decision

**Data**

- **Database tooling:** Drizzle ORM with drizzle-kit migrations, in `packages/db`.
- **Regions:** a plain parent link (city → district → neighborhood), without `ltree`; the tree is too shallow to need it. PostGIS places shops in neighborhoods (point in polygon), cached on the shop.
- **Open data:** shop facts from OpenStreetMap stay under ODbL, with attribution on every page, as in the prototype. Owner content (photos, stories, featured items) stays the owner's, kept apart from the facts so the licenses don't mix (decision 0006). Verified corrections go back to OpenStreetMap by hand at first (T-14).
- **Seed pipeline:** an offline command-line tool in `tools/seed` that writes `browse-local-seed/1` files for import (decision 0020); not part of the running app.
- **Geocoding:** an instance setting. The default is public Nominatim within its usage policy, with results cached; a city can point it at its own address service or a self-hosted geocoder (decision 0022).

**Images**

- **Uploads:** resized on the server into a few fixed sizes, with location and camera metadata stripped, a size limit, and a "report this photo" link for shoppers.
- **Street View** (T-16): not part of the default build. An instance may turn it on with its own key, after reviewing Google's terms, as an optional fallback for pages without photos.

**Search and AI**

- **Search:** Postgres full-text search plus the category vocabulary, as in the prototype's ranking (owner-entered stock first, names only as a fallback).
- **Embeddings and image tagging** (T-06, T-07): optional modules, off by default, so an instance never needs a paid AI service to run.

**Accounts, safety and accountability**

- **Sign-in:** emailed one-time links, with our own small implementation on database sessions (hashed tokens, short expiry, one use), reviewed before launch. Super admins add a second factor with an authenticator app (TOTP) (decision 0026).
- **Rate limiting:** counters in Postgres per email, per device and per hashed network address, for likes, suggestions, reports, claims and sign-in links (T-25).
- **Admin log:** the database user can insert into the log but not change it, a trigger rejects updates and deletes, and each entry carries the previous entry's hash. A daily job exports new entries and the latest hash to the home organization's storage bucket (decision 0033).
- **Privacy:** no analytics service and no tracking. The server keeps only aggregate counts it needs, such as Featured places signals. The only cookie is the session for signed-in owners and admins, so no cookie banner is needed.

**Background work**

- **Jobs:** a Postgres-backed job queue (pg-boss) run by the worker process: 7-day waits, owner nudges, digests, lapsing roles, website checks, cache clearing and log exports. The platform's scheduler only starts the recurring ones.
- **Featured places:** picked in the browser from a signals file the server refreshes every few minutes (decisions 0028 and 0031).

**Engineering practice**

- **Code layout:** one repository as a workspace (decision 0032).
- **Tests and checks in CI:**
  - unit tests (Vitest) for the rules package
  - browser tests (Playwright) for the key flows: browse, search, claim, build a page, admin actions
  - accessibility checks (axe) on every page type
  - a page-size budget per page type
  - building and starting a fresh instance with sample data only (decision 0033)
- **Languages:** English at launch, with every interface string kept in message files from the start, so a city can add translations without code changes. Owner content is in whatever language the owner writes.

## Consequences

- The build can start on Phase 1 without further stack decisions.
- Nothing in the default build depends on a paid service beyond hosting and email, which keeps instances cheap and portable.
- Street View, embeddings and image tagging become per-instance choices rather than project-wide ones.
