# @browse-local/seed

An offline command-line tool that turns a community's neighborhood boundaries, OpenStreetMap shops and checks of shops' own websites into `browse-local-seed/1` files ([decision 0020](../../docs/decisions/0020-llm-assisted-seeding.md), [format](../../docs/architecture/llm-seed-format.md)). It isn't part of the running app ([decision 0036](../../docs/decisions/0036-build-defaults.md)). It's the scripts from [poc/parkrose-seed-data](../../poc/parkrose-seed-data/) with everything about Portland moved into a config file, so any city can run it.

## Run it

```sh
npm run seed -w @browse-local/seed -- fetch  path/to/seed.config.json            # boundaries + OpenStreetMap → data/
npm run seed -w @browse-local/seed -- enrich path/to/seed.config.json            # facts from shops' own websites (slow, polite)
npm run seed -w @browse-local/seed -- build  path/to/seed.config.json out/       # seed files + boundaries.geojson
```

`data/` is created next to the config. `enrich` skips sites checked in the last 30 days (`--refresh` checks again) and can be stopped and restarted. `build` writes one seed file per district and a `boundaries.geojson` for the setup command:

```sh
npm run setup -w @browse-local/db -- setup.json --boundaries out/boundaries.geojson --seed out/east.json
```

Or import the seed files on an instance's admin page (Edit content › Seed with an LLM), where every shop arrives unconfirmed for an admin to check.

## The config

See [examples/portland/seed.config.json](examples/portland/seed.config.json).

| Setting | What it's for |
| --- | --- |
| `community` | `name`, `region`, and optionally `regionCode` and `city` for addresses |
| `boundaries` | A GeoJSON source (`url`, or `file`), the `nameField` with each neighborhood's name, an optional `districtField` and `districtNames` for grouping (with `districtByName` for exceptions), and a `source` link. `titleCase` tidies all-caps names; `sharedSeparator` handles layers with shared-area polygons such as "A/B" |
| `area` | Neighborhood names to cover, as the layer spells them. Leave it out for all of them |
| `registry` | The business registry admins use to confirm independence; noted in each file |
| `overrides` | Hand corrections by OpenStreetMap id: `{ "fit": "out", "reason": "…" }`, `{ "drop": true }`, or `{ "website": "…" }` |
| `phoneAreaCodes` | Lets a phone number written in a website's text count (North American numbers) |
| `categoryKinds` | The instance's categories as OpenStreetMap kinds, when they differ from the defaults (decision 0027) |
| `skipKinds` | OpenStreetMap kinds never written to seed files; by default tobacco, vape, liquor and adult shops, convenience stores, tyres, malls and opticians |
| `overpass` | Overpass servers to try, in order |

## The rules it follows

- Shops come from OpenStreetMap (ODbL: attribute it, and share corrections back) and are sorted into fit tiers by the same rules the app uses (`classifyOsm` in packages/rules). Chains, services and project work are left out; "review" shops are kept with low confidence for a person to decide.
- Websites give facts only: phone, hours and street address. No text or images are kept. robots.txt is respected, one request goes at a time, social platforms are never fetched, and a site taken over by spam is flagged and its link dropped.
- Each shop's sources are its OpenStreetMap entry and, when it was reached, its own website. Two sources make it "high" confidence.
