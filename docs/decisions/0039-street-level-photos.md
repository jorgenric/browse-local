# 0039: Street-level photos come from Mapillary; Google Street View is shown live, never stored

- Status: accepted
- Date: 2026-12-05
- Decided by: Eric (terms reviewed by Claude)
- Settles: T-16 (B-47)
- Builds on: [decision 0036](0036-build-defaults.md) (Street View off by default, per instance), and the standing rule that Google Maps and Street View imagery stays off the main branch

## Context

Unclaimed shops have no photos. We reviewed whether street-level imagery could fill the gap, and whether any of it can be stored ("scraped") legally.

**Google Street View.** Google Maps Platform's terms (section 3.2.3, as quoted in its Street View Static API policies) don't allow caching or storing Content except as the Service Specific Terms permit, nor exporting, extracting or scraping it for use outside the Services. The policies give examples: pre-fetching, storing, or bulk-downloading Street View images. Only the panorama ID may be stored. What is allowed: live Street View Static API images with Google's attribution (paid), and the Maps Embed API's Street View viewer, which is free and has no usage limits, with an API key. Storing Street View images isn't allowed, so we don't.

**Mapillary.** Contributors' photos are licensed CC BY-SA 4.0 (Terms, section 3(b)). The developer terms (section 11) require a registered app that adds to Mapillary rather than merely redistributing it. They expect sites to download individual images and serve them from their own servers: in that case, "visibly displaying the Mapillary logo and linking back" to Mapillary or the image's page. Access must go through the published API (section 5). Section 12 limits commercial use to listed purposes. A nonprofit directory isn't commercial in the usual sense, though the terms don't define it.

## Decision

- **Stored photos come from Mapillary** (when an instance sets `MAPILLARY_TOKEN`). For an unclaimed shop without a storefront photo, the admin's shop-fix page finds photos within 50 m. They're ranked by whether the camera faces the shop, then by distance and age. An admin picks one that clearly shows the shop. It's downloaded once through the API, processed like any upload, and stored with its credit (photographer, CC BY-SA 4.0, link to the image). The shop page shows the credit with a link to Mapillary and to the license. An owner's own photo always replaces it.
- **Google Street View is never stored.** An optional embedded viewer (Maps Embed API) is kept on its own branch, off main. It loads only when a visitor asks for it, so nobody is sent to Google unprompted.

## Consequences

- Each instance registers its own Mapillary app (a client token). Before going live, add Mapillary's logo next to the credit, as section 11 asks; the build credits Mapillary in text and links to it.
- Our resized copies are derivatives, so they stay CC BY-SA 4.0, which the credit says.
- Mapillary blurs faces and plates; admins should skip any photo that's unblurred, and flag it to Mapillary.
- Because a person picks each photo, a wrong storefront is never shown automatically.
