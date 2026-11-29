# 0022: A new shop's neighborhood is suggested from its address

- Status: accepted
- Date: 2026-11-28
- Decided by: Eric
- Builds on: [decision 0013](0013-adding-shops-after-launch.md) (adding shops) and [decision 0018](0018-communities-maintain-neighborhoods.md) (communities maintain their neighborhoods; boundaries are optional)

## Context

Adding or suggesting a shop asked people to pick a neighborhood from a list. Many owners and shoppers don't know Portland's official neighborhood names, or where one ends and the next begins. A wrong pick puts the shop on the wrong page. New shops were also placed at their neighborhood's center rather than at their real location, so maps and "nearby" were off until an admin fixed them.

## Decision

- **When someone finishes typing a storefront address,** the address is looked up once to get a map point. If that point is inside one of the community's neighborhood boundaries, that neighborhood is pre-selected, with the note "Looks like Lents, from the address. Change it if that's wrong."
- **The person always has the final say.** A neighborhood chosen by hand is never overwritten. If the address disagrees, the note says so.
- **The shop keeps the real map point,** not the neighborhood's center.
- **Only storefront addresses are looked up.** Studio and home addresses are never sent anywhere, and those sellers keep an approximate neighborhood point (as in the architecture sketch).
- **No boundaries, no harm:** a community without boundary files still gets the map point, and picks the neighborhood from the list. An address outside every listed neighborhood says so and asks for the closest one, for an admin to check.
- **The lookup runs on Add your shop, Suggest a shop and the admin's Add a shop.**
- **The geocoder is replaceable.** The prototype uses OpenStreetMap's public Nominatim service within its usage policy: one lookup per finished address, at most one a second, cached for the session, never as-you-type. Production should use the city's own address service (Portland's is on PortlandMaps) or a self-hosted geocoder (Nominatim, Pelias or Photon), so shop addresses don't go to a third party and the service stays self-hostable.
- **The community's place name** ("Portland, Oregon") is part of the admin-maintained list (`neighborhoods.json`) and is added to every lookup, so other communities can reuse the feature.

## Consequences

- Fewer shops land in the wrong neighborhood, and fewer need a "Neighborhood fix" in Shop fixes.
- New shops appear in the right place on maps and street views after a rebuild.
- The site serves a small simplified boundaries file (`/neighborhood-boundaries.json`, about 70 KB), loaded only when someone enters an address.
- Cross streets ("Stark and 80th") usually can't be placed, since the lookup doesn't handle intersections. Suggest a shop says so, and the neighborhood stays "Not sure" for a steward to set.
- Hosting a geocoder becomes part of a production deployment's setup.
