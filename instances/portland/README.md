# Portland

Browse Local's first real instance (TODO B-44): Portland, Oregon, across 81 neighborhoods in seven districts, from the shopper prototype's study area.

| File | What it is |
| --- | --- |
| [setup.json](setup.json) | Settings, the seven districts (with their coalitions' official names) and 81 neighborhoods, and the 15 categories, from the prototype |
| [neighborhoods.geojson](neighborhoods.geojson) | Official boundaries for those neighborhoods (City of Portland, PortlandMaps open data) |
| [seeds/](seeds/) | One `browse-local-seed/1` file per district, made by the [seed tool](../../tools/seed/) with [its Portland config](../../tools/seed/examples/portland/seed.config.json): OpenStreetMap shops (ODbL), checked against their own websites |

CI loads all of it into a fresh database on every push, so it stays importable.

## Before going live

1. **Super admins.** Replace the placeholder in `setup.json` with the home organization's super admins (their real email addresses), and add the first moderators and stewards under `admins`. Don't commit personal addresses to a public repository; keep a private copy of `setup.json` for the real load if needed.
2. **Check the registry link** (`registryUrl`) still goes to the Oregon Secretary of State's business search.
3. **Refresh the data** if it's more than a few weeks old: `fetch`, `enrich`, then `build` with the seed tool (see its README). `enrich` only re-checks sites older than 30 days.
4. **Deploy** as in [Running an instance](../../docs/operations/running-an-instance.md), with `SITE_URL`, `HASH_SALT`, Postmark, a photo bucket and the log export set.
5. **Load** it, as in [Setting up a city](../../docs/operations/setting-up-a-city.md):

   ```sh
   docker compose run --rm -v "$PWD/instances/portland:/app/instances/portland:ro" web setup instances/portland/setup.json \
     --boundaries instances/portland/neighborhoods.geojson \
     $(for f in instances/portland/seeds/*.json; do printf -- '--seed %s ' "$f"; done)
   ```

   Shops with two sources (OpenStreetMap and a reachable website) are listed at once; the rest wait unconfirmed in the admin queue for a person to check.
6. **First week:** intros, shopping block names, admins through governance, and owners invited (see the setup guide).
