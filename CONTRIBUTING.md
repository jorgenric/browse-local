# Contributing to Browse Local

Browse Local is a community-run guide to independent local shops. Each city runs its own copy ([decision 0029](docs/decisions/0029-one-community-per-instance.md)), so changes should work for any community, not just Portland.

## Before you start

- Open work is in the [to-do list](TODO.md). Production code items are **B-01** onward; name the item in your pull request, as in "B-14."
- Decisions are in [docs/decisions](docs/decisions/). If a change needs a new decision, propose a decision record with it.
- The code is licensed under the [GNU AGPL-3.0](LICENSE). The license is still to be confirmed before outside contributions are accepted ([decision 0006](docs/decisions/0006-stack-and-license.md), T-12), so please ask before starting a large change.

## Layout

| Folder | What's there |
| --- | --- |
| `apps/web` | The Astro app: public pages, the storefront builder and the admin pages |
| `apps/worker` | Background jobs |
| `packages/rules` | Domain rules as plain TypeScript, shared by everything else |
| `packages/db` | Database schema, migrations and queries |
| `tools/seed` | The offline seed tool |
| `poc/` | Proofs of concept: throwaway, not imported, not linted |

See [decision 0032](docs/decisions/0032-one-app-and-code-layout.md).

## Working on the code

Requires Node 22.23 or later (the repository pins 24 in `.nvmrc`).

```sh
npm install
npm run dev          # the web app at http://localhost:4321
npm run check        # lint, formatting, types and unit tests
npm run test:e2e     # build, start, browser tests, accessibility and page size
```

To run the whole thing on a Mac as an instance would (database, web app and worker in Docker, with the Riverton sample loaded):

```sh
scripts/local.sh setup   # first time: installs OrbStack if needed, makes .env, builds, starts, loads Riverton
scripts/local.sh start   # later: start again (rebuilding after code changes) and open it
scripts/local.sh signin admin@riverton.example   # print the newest sign-in link (email isn't sent locally)
scripts/local.sh stop
```

Add `--portland` to `setup` or `start` to run Portland's data (`instances/portland`) instead. It has its own database, so Riverton's is kept.

Browser tests download Playwright's Chromium the first time (`npx playwright install chromium` in `apps/web`), or use an installed Chrome with `PW_CHANNEL=chrome npm run test:e2e`.

## Rules of the road

- **Nothing community-specific in code.** Names, places, settings and categories come from the database or setup files ([decision 0034](docs/decisions/0034-settings-and-content-in-the-database.md)).
- **Rules live in `packages/rules`,** with unit tests. Apps call them; they don't reimplement them.
- **Admin changes go through the admin action service,** never straight to the database.
- **Every page type is checked** for accessibility and page size: add new pages to `apps/web/page-budgets.json`.
- **Every form field explains itself** with an example placeholder, hint or tooltip.
- **No tracking or analytics** ([decision 0036](docs/decisions/0036-build-defaults.md)).
- **Interface text goes in message files,** so cities can translate it.
