# 0034: Settings and content live in the database; files are only for setup and imports

- Status: accepted as default
- Date: 2026-12-02
- Decided by: Eric (defaults proposed by Claude)

## Context

The prototype keeps its settings and admin-edited content in data files: `instance.json`, `neighborhoods.json`, `categories.json`, `corridors.json`, `collections.json`, `intros.json`, `shop-fixes.json` and `added-shops.json`. Admins edit them in the browser, export them, and the site is rebuilt. With server-rendered pages ([decision 0031](0031-server-rendered-pages-with-cdn.md)), that round trip isn't needed.

## Decision

- The database is the source of truth for:
  - instance settings: name, address context, business registry, time zone, boundary source, other communities' sites (decision 0029), region settings
  - districts and neighborhoods, with aliases and boundaries (decisions 0018 and 0019)
  - categories (decision 0027)
  - named and hidden shopping blocks (decision 0028)
  - collections, intro text and district names
  - shops, shop fixes and added shops
  - admins, roles, affiliations and governance changes (decisions 0004, 0011, 0026)
- Admins edit all of it in the admin pages, through the admin action service, so every change is checked and logged as in the prototype.
- Files are for moving data in and out:
  - **first setup:** a settings file and the community's district and neighborhood list
  - **imports:** boundary files and `browse-local-seed/1` files (decision 0020)
  - **exports:** a full export of the instance's public data, so it can be moved, backed up or shared under its open license
- The prototype's file formats are the starting point for the import and export formats.

## Consequences

- Admin changes take effect at once; there are no "applies at rebuild" changes.
- An instance can be rebuilt from its export, which also serves a city moving hosts.
- Settings changes that were "drastic" under governance rules stay drastic: the admin action service applies the same waits and approvals.
