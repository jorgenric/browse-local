# Parkrose seed data

Real shop data for Portland's outer east: Parkrose and two rings of surrounding neighborhoods, extended on 2026-11-28 to all of East Portland and Central Northeast and outer Southeast (29 neighborhoods, 374 fitting shops), and then to the inner east (ring 4: Northeast and inner Southeast, 25 more neighborhoods; `node to-seed-file.mjs 4 <dir>` writes it as `browse-local-seed/1` files for the prototype's admin import), to use as base material for look-and-feel prototypes. This completes T-02 and feeds T-01 and C-01 in the [to-do list](../../TODO.md).

**Question:** How much usable material do public sources give us for real East Portland neighborhoods, and what does it look like once it's filtered to the shops Browse Local is for?

## Study area

Built in rings out from Parkrose, using adjacency in the city's official neighborhood layer (computed by [adjacent.mjs](adjacent.mjs)):

| Ring | Neighborhoods |
| --- | --- |
| 0 | Parkrose |
| 1 | Parkrose Heights, Argay Terrace, Sumner, Madison South |
| 2 | Hazelwood (including Gateway), Montavilla, Rose City Park, Roseway, Cully, Russell, Wilkes, Woodland Park, North Tabor |
| 3 (added 2026-11-28) | The rest of the outer east: Lents, Mill Park, Powellhurst-Gilbert, Pleasant Valley, Glenfair, Centennial (East Portland); Hollywood, Grant Park, Beaumont-Wilshire, Sunderland (Central Northeast); Mt. Tabor, South Tabor, Foster-Powell, Mt. Scott-Arleta, Brentwood-Darlington (Southeast, east of about SE 50th) |
| 4 (added 2026-11-28) | The inner east: Woodstock, Reed, Eastmoreland, Ardenwald-Johnson Creek, Sellwood-Moreland, Brooklyn, Hosford-Abernethy, Buckman, Kerns, Laurelhurst, Sunnyside, Richmond, Creston-Kenilworth (Southeast); Boise, Humboldt, Eliot, Lloyd, King, Woodlawn, Vernon, Sabin, Irvington, Sullivan's Gulch, Alameda, Concordia (Northeast) |
| 5 (added 2026-12-01) | Downtown, across the river: Portland Downtown, Old Town, Pearl District (three of Neighbors West/Northwest's neighborhoods; `node to-seed-file.mjs 5 <dir>` writes `downtown-downtown.json`) |
| 6 (added 2026-12-01) | The rest of the west side: Goose Hollow, Northwest District, Hillside, Northwest Heights, Arlington Heights, Sylvan-Highlands, Forest Park, Linnton, Southwest Hills (Neighbors West/Northwest); Arnold Creek, Ashcreek-Crestwood, Bridlemile, Collins View, Far Southwest, Hayhurst, Hillsdale, Homestead, Maplewood, Markham, Marshall Park, Multnomah, South Burlingame, South Portland, West Portland Park (Southwest, `SWCS` in the city layer). Healy Heights is only an area shared with Southwest Hills. `node to-seed-file.mjs 6 <dir>` writes `west-northwest.json` and `west-southwest.json` |

The city's shared-area polygons, such as Roseway/Madison South, are included when both parts are in the study area. Maywood Park, a separate small city, isn't in the city layer. The list is in [study-area.mjs](study-area.mjs).

## Sources

Only sources the concept's data rules allow:

| Source | Used for | License or terms |
| --- | --- | --- |
| OpenStreetMap, via the Overpass API | Shops, crafts and markets with name, category, address, hours, phone, website | ODbL 1.0; attribution required, and improvements are shared back |
| PortlandMaps `Public/Boundaries` layer 1 | Official neighborhood boundaries | City of Portland open data (terms to confirm, O-10) |
| Shops' own websites | Facts only: phone, hours, address, links to other channels, product-category labels from menus | Facts aren't copyrightable; no text or images are stored |
| Web search | Finding the own website of shops that OSM lists without one | Only the shop's own domain is recorded; directory listings aren't used as a data source |

Nothing comes from Google, Yelp or social media. When fetching websites, the scripts respect robots.txt, send one request at a time, and link to social platforms without ever fetching them. Photos and stories must come from owners, so prototypes use placeholders for them.

## How to run

Requires Node 18 or later. No packages to install.

```sh
node fetch.mjs     # boundaries + OSM shops → data/raw/ (gitignored)
node build.mjs     # first pass: places, fit tiers, CSV/JSON/GeoJSON
node enrich.mjs    # facts from shops' own websites → data/enrichment.json (skips sites checked in the last 30 days; --refresh re-checks)
node build.mjs     # second pass: merges website facts in
```

The public Overpass servers are often at capacity. `fetch.mjs` tries several of them and retries with increasing waits.

## Files

| File | Contents |
| --- | --- |
| [rules.mjs](rules.mjs) | Fit rules implementing [decision 0001](../../docs/decisions/0001-eligibility-online-substitutable-goods.md), plus interest chips |
| [overrides.json](overrides.json) | Hand corrections: chains without brand tags, mis-tags, closed or moved shops, duplicates, and websites found by search |
| `data/shops.json`, `.geojson`, `.csv` | Every place in the study area with fit tier, reason, chip, neighborhood, ring, contact facts, product labels, and where each fact came from (`sources`) |
| `data/neighborhoods.geojson` | Study-area boundaries with ring numbers, for maps and region views |
| `data/enrichment.json` | What each website check found, with status and pages fetched |

**Fit tiers:**

- **core:** an independent shop selling household goods also sold by online retailers
- **review:** a person decides; mostly fresh food, restricted goods (tobacco, alcohol), service-led shops, makers and markets
- **out:** chains, services, cannabis, and closed or mis-tagged places

## What we learned (2026-11-26)

**Coverage**

- **411 places, 140 candidates (68 core, 72 review).** Most are in ring 2: Hazelwood and Montavilla have 37 each, while Parkrose itself has 11.
- **Corridors with the most shops:**
  - SE Stark in Montavilla: 12 candidates, 10 core
  - NE Sandy through Rose City Park and Roseway: 13 candidates
  - NE Halsey in Gateway: 10 candidates
  These form the shortlist for C-01.

**Contact details for the 140 candidates**

| Fact | From OSM only | After website check |
| --- | --- | --- |
| Hours | 34% | 44% |
| Phone | 26% | 45% |
| Website | 40% | 52% |
| Product labels | 0% | 23% |

**Data quality**

- **OSM is out of date in places.** Searching for websites found:
  - a shop that has closed (Mac Pac)
  - shops that have moved (Flooring Depot, Kim's Kreations)
  - a class studio now elsewhere in the city (Fuzzy Space)
  - a dog rescue tagged as a pet shop, and a café tagged as a coffee seller
  - chains without brand tags (Fred Meyer, Lumber Liquidators, Parr)
- **Dead websites are a warning sign.** About a quarter of website checks failed. Some domains no longer exist (Hồng Phát, Mount Tabor Roastery, The Service Center), which can mean a shop has closed. One smoke shop's domain has been taken over by gambling spam, so its link is dropped.
- **Product labels from site menus are rough.** They're good for specialist shops (City Noise Records lists genres; Mr. Plywood lists product lines) but noisy elsewhere. Treat them as suggestions for a person or owner to confirm, not finished "what we carry" content.

**What this means for the concept**

- Public data plus a website check makes a solid starting list, but a volunteer visit is still needed to confirm which shops are open.
- Verified corrections should go back to OSM (T-14).

## Using it in prototypes

- Use **core** and **review** shops for real names, categories, locations, neighborhoods, hours and phone numbers.
- Use placeholder photos, stories and featured items, clearly marked as sample content.
- Show the attribution on any page that uses the data. The text is in the `attribution` field of each output file.
- Keep prototypes with real shop names internal until owners have agreed, in line with the stub-page rules in [decision 0002](../../docs/decisions/0002-independence-stub-pages-and-claims.md).
