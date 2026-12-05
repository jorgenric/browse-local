# Sample communities

**Starter** ([starter/setup.json](starter/setup.json)) is the setup file to copy for a new city: placeholder settings and neighborhoods, and the 15 default categories. See [Setting up a city](../docs/operations/setting-up-a-city.md).

**Riverton** is a fictional town for tests, demos and trying out a new instance. Every place, shop, address and website in it is made up; websites use the reserved `example.org` domain.

- [setup.json](riverton/setup.json): settings, two districts with four neighborhoods, six categories and a sample super admin (`browse-local-setup/1`)
- [neighborhoods.geojson](riverton/neighborhoods.geojson): square boundaries for each neighborhood (one is matched by its alias, "Harbor Hill")
- [seed.json](riverton/seed.json): fourteen shops (`browse-local-seed/1`). Twelve have two sources and are listed; one has a single source and waits to be confirmed; one is a café, screened out as likely not a fit.

Load it into an instance:

```sh
npm run setup -w @browse-local/db -- ../../samples/riverton/setup.json \
  --boundaries ../../samples/riverton/neighborhoods.geojson --seed ../../samples/riverton/seed.json
# or in the container: browse-local setup samples/riverton/setup.json --boundaries ... --seed ...
```

CI loads Riverton before the browser tests, so every page is tested with real data from a community that isn't Portland.
