# Browse Local

A community-run service that helps residents discover, connect with and keep supporting local businesses that sell goods, starting in one Portland neighborhood. Browsing should feel like window shopping, with character over catalog.

The project is moving from planning into the production build. See the [concept](docs/concept/browse-local-concept.md) for the full picture, and [CONTRIBUTING.md](CONTRIBUTING.md) for working on the code.

## Repository layout

| Path | What lives there |
| --- | --- |
| [TODO.md](TODO.md) | The single list of open work, including the production build (B items) |
| `apps/web` | The production web app (Astro, server-rendered): public pages, storefront builder, admin pages |
| `apps/worker` | Background jobs |
| `packages/rules` | Domain rules shared by the apps and tools |
| `packages/db` | Database schema, migrations and queries |
| `tools/seed` | The offline seed tool |
| [docs/](docs/) | Research and planning documentation |
| [docs/concept/](docs/concept/) | What Browse Local is, who it serves, and how it should work |
| [docs/research/](docs/research/) | Landscape, past attempts, the Portland ecosystem, data sources, naming |
| [docs/architecture/](docs/architecture/) | Technical design: components, data model, key flows |
| [docs/decisions/](docs/decisions/) | Short records of decisions as open questions get settled |
| `poc/` | Proof-of-concept code: small, throwaway experiments that answer one question each, including a clickable shopper prototype built on real Portland shop data (see below) |

Production code lives in `apps/`, `packages/` and `tools/`, laid out as in [decision 0032](docs/decisions/0032-one-app-and-code-layout.md) and licensed under the [AGPL-3.0](LICENSE). Proofs of concept stay in `poc/` so experiments never get mixed up with what ships.

**About `poc/`:** the shopper prototype shows Google Street View storefronts only when you supply your own API key in `poc/shopper-prototype/.env` (never committed). Those images load live from Google each time a page is viewed, as Google's terms require, and are never saved to this repository. The stored photos in `poc/shopper-prototype/public/photos/` are openly licensed Wikimedia Commons images, credited on the prototype's Credits page.
