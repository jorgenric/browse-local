# Setting up Browse Local for a new city

Browse Local runs one instance per community, no larger than a city ([decision 0029](../decisions/0029-one-community-per-instance.md)). Nothing in the code is about any particular place: your community's name, neighborhoods, categories and shops all live in its own database ([decision 0034](../decisions/0034-settings-and-content-in-the-database.md)). This guide goes from nothing to a live site with real shops. [Running an instance](running-an-instance.md) covers hosting, backups and updates.

It takes a few evenings, mostly spent checking shops.

## 1. Before you start

- **A home organization** (a nonprofit, a business association, a library) that holds the instance: it pays the small hosting bill, keeps a copy of the admin log, and settles anything admins can't (decisions [0004](../decisions/0004-administration-defaults.md), [0026](../decisions/0026-super-admins-and-emergency-actions.md)).
- **One or two super admins** from that organization. They need an authenticator app for their second sign-in step.
- **A few volunteers** to be moderators and stewards: people who know the neighborhoods.
- **The area.** Start with a part of the city you know well; you can add neighborhoods later.

## 2. Write your setup file

Copy [samples/starter/setup.json](../../samples/starter/setup.json) and fill it in. It's the instance's starting point, in the `browse-local-setup/1` format; everything in it can be edited on the admin pages later.

| Part | What to put |
| --- | --- |
| `settings.communityName`, `region`, `regionCode` | Your city, and its state or province, as they appear in addresses |
| `settings.country` | A two-letter code; `us` turns on the US holiday-hours reminders for owners |
| `settings.timeZone` | Your time zone, e.g. `America/Denver`. Opening hours and "open now" use it |
| `settings.registryName`, `registryUrl` | Where admins check that a business is independent |
| `settings.boundarySource` | Where your neighborhood boundaries come from; shown in every page's footer |
| `settings.otherCommunities` | Links to other Browse Local sites, if any |
| `districts` | Districts in order, each with its neighborhoods ([decision 0019](../decisions/0019-districts.md)). If your city doesn't group neighborhoods, use one district with `"named": false`. Give a neighborhood `aliases` for other names people use |
| `categories` | The starter has 15 that suit most places. Rename, recolor or remove any; keep ids short and lowercase. Every shop needs one |
| `superAdmins` | The super admins' email addresses |
| `admins` | Your first moderators and stewards, with a `role` and optionally a `home` (a district or neighborhood name). After launch, the roster changes through governance |

## 3. Get your neighborhood boundaries (optional, recommended)

A GeoJSON file of neighborhood shapes lets the site draw maps, place new shops from their address, and show the street walk in the right places ([decision 0018](../decisions/0018-communities-maintain-neighborhoods.md)). Most cities publish one on their open data portal, often as an ArcGIS layer (add `?where=1%3D1&outFields=*&outSR=4326&f=geojson` to its query URL).

Each feature needs a name that matches a neighborhood or alias in your setup file. The match ignores capitals and punctuation, so `OLD MILL` matches `Old Mill`. The setup command tells you which names it couldn't match.

## 4. Find your shops

Two ways, and they combine well. Either way, nothing goes live until someone has checked it.

**The seed tool** ([tools/seed](../../tools/seed/)) pulls shops from OpenStreetMap and facts from their own websites into seed files. Write a small config ([the Portland example](../../tools/seed/examples/portland/seed.config.json) shows every setting), then:

```sh
npm run seed -w @browse-local/seed -- fetch  my-city/seed.config.json
npm run seed -w @browse-local/seed -- enrich my-city/seed.config.json      # optional, slow, worth it
npm run seed -w @browse-local/seed -- build  my-city/seed.config.json my-city/out
```

It also writes `boundaries.geojson`, ready for step 5.

**An LLM**, through the admin page's *Edit content › Seed with an LLM* after launch: describe an area, copy the prompt into any LLM, and import what it returns ([decision 0020](../decisions/0020-llm-assisted-seeding.md)). Good for filling gaps in OpenStreetMap.

## 5. Deploy and load your data

Deploy as in [Running an instance](running-an-instance.md) (Render, or Docker Compose on your own server). On the server you only need the database and two long random values, `HASH_SALT` and `SECRET_KEY`; Render makes these for you.

The outside services are entered later by a super admin on **Instance settings** (`/admin/settings/`), with where to find each value written beside it ([decision 0040](../decisions/0040-instance-settings-page.md)): email (Postmark), phone codes (Twilio Verify, so shops can be claimed by a code to their phone; [decision 0038](../decisions/0038-phone-codes-twilio-verify.md)), photo storage, street photos, the address lookup, the page cache and the admin log backup (from your home organization). Until email is set, sign-in links are written to the server's log, so the first super admin signs in by copying the link from there. If you prefer, every setting can still be set as a server environment variable ([.env.example](../../.env.example)); a value on the page wins.

Then load your setup file, boundaries and seed files with the setup command. Running it again updates rather than duplicates:

```sh
# On your own server, from the repository folder (the -v flag lets the container read your files):
docker compose run --rm -v "$PWD/my-city:/app/my-city:ro" web setup my-city/setup.json \
  --boundaries my-city/out/boundaries.geojson --seed my-city/out/north-side.json

# Or locally against the instance's database:
DATABASE_URL=postgres://… npm run setup -w @browse-local/db -- ../../my-city/setup.json \
  --boundaries ../../my-city/out/boundaries.geojson --seed ../../my-city/out/north-side.json
```

The setup command lists shops with two independent sources straight away (decision 0002) and keeps the rest unconfirmed. Seed files imported later on the admin page arrive unconfirmed for checking.

To try everything first without your own data, load the fictional [Riverton](../../samples/README.md) sample instead.

## 6. Your first week

1. **Super admins sign in** at `/signin/` with their email, then set up their authenticator app.
2. **Fill in Instance settings** (`/admin/settings/`): email first (it sends you a test message before saving), then phone codes and photo storage. Use *Test without saving* on each group.
3. **Check the queue** (`/admin/`): confirm or dismiss unconfirmed shops against their sources, and list the ones with two sources together from *Edit content › Seed with an LLM*.
4. **Write intros** for the city page and each district and neighborhood (*Edit content › Intro text*), and **name your best shopping blocks** (*Shopping blocks*).
5. **Add admins** through *Governance*. Everyone declares their own shop and organization ties there before acting on shops.
6. **Invite owners.** Every shop page has "Is this your shop? Claim this page". Owners verify through their shop's own phone or website, then set up their page in the storefront builder. A window poster with a QR code is at `/shop/<name>/poster/`.
7. **Watch `/activity/`**, the public monthly summary of what admins did.

## What's community-specific, and what isn't

Everything about your community is data: the setup file, boundaries, seed files and what admins edit. The code, the rules about who fits, and the admin and owner processes are the same for every instance, decided in [docs/decisions](../decisions/README.md). CI builds and tests every change against Riverton, a made-up town, so a fresh instance always works with only its own data.
