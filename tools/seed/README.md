# @browse-local/seed

An offline command-line tool that turns OpenStreetMap shops, a city's neighborhood boundaries and checks of shops' own websites into `browse-local-seed/1` files, which an instance imports ([decision 0020](../../docs/decisions/0020-llm-assisted-seeding.md), [format](../../docs/architecture/llm-seed-format.md)). It isn't part of the running app ([decision 0036](../../docs/decisions/0036-build-defaults.md)).

Empty for now. It's ported from [poc/parkrose-seed-data](../../poc/parkrose-seed-data/) in TODO B-41, with the boundary source, area and business registry as settings so any city can run it.
