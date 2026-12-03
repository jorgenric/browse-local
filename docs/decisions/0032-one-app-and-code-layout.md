# 0032: One app with a shared rules package, in one repository

- Status: accepted as default
- Date: 2026-12-02
- Decided by: Eric (defaults proposed by Claude)
- Changes: the separate Fastify API in [decision 0006](0006-stack-and-license.md)
- Settles: the code layout part of T-12

## Context

Decision 0006 planned an Astro site plus a separate Fastify API. The prototype showed that the site, the storefront builder and the admin pages all live comfortably in one Astro app. It also showed that the same rules run in several places: fit rules, seed screening, category resolution, the admin authorization checks and Featured places scoring ran in the browser, the admin page and scripts.

## Decision

- **One Astro app** serves the public pages, the storefront builder and the admin pages, with server routes for data and actions. No separate API service in Phase 1.
- **A shared rules package** holds the domain logic as plain TypeScript with no framework code: eligibility and fit, seed parsing and screening, categories, hours, admin authorization and conflict checks, featured scoring, region placement. The app, the background worker and the command-line tools all import it.
- **One repository**, organized as a workspace:
  - `apps/web`: the Astro app
  - `apps/worker`: background jobs (decision 0036)
  - `packages/rules`: the shared rules
  - `packages/db`: the schema, migrations and queries
  - `tools/seed`: the seed pipeline, producing `browse-local-seed/1` files
- The proofs of concept in `poc/` stay separate and aren't imported.
- A public API is split out only if a second client needs one, for example a mobile app or syndication partners; the rules package makes that a thin layer.

## Consequences

- Fewer moving parts to deploy and for another city to run (decision 0033).
- The rules are tested once and behave the same everywhere.
- The admin action service (one write path for admin changes) is a module in the app, backed by the rules package and the database's permissions.
