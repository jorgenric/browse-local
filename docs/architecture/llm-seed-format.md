# LLM seed file format (`browse-local-seed/1`)

Communities can seed Browse Local by running a generated prompt in an LLM of their choosing and importing the results on the admin page (Content › Seed with an LLM). See [decision 0020](../decisions/0020-llm-assisted-seeding.md).

The prompt and format live in the prototype's [src/lib/llm-seed.ts](../../poc/shopper-prototype/src/lib/llm-seed.ts). This page describes the format for anyone building their own tooling.

## Shape

```json
{
  "format": "browse-local-seed/1",
  "community": { "name": "Town or city", "region": "State or province", "notes": "How the research was approached" },
  "districts": [ { "name": "District name", "source": "https://..." } ],
  "neighborhoods": [ { "name": "Neighborhood name", "district": "District name, or omit", "source": "https://..." } ],
  "shops": [
    {
      "name": "Shop name",
      "address": "Street line (storefronts only)",
      "city": "City or town", "region": "State or province", "postcode": "Postal code",
      "place": "Where shoppers find a market stall or studio",
      "neighborhood": "One of the neighborhood names",
      "category": "books | tools | vintage | kids | kitchen | home | plants | crafts | style | outdoors | food | music | tech | pets | wellness",
      "kind": "Plain words, e.g. yarn shop",
      "presence": "storefront | market | studio",
      "website": "The shop's own site", "phone": "As published", "hours": "As published",
      "lat": 45.5, "lon": -122.6,
      "independent": true,
      "fit_reason": "Why it fits",
      "sources": ["https://...", "https://..."],
      "confidence": "high | medium | low",
      "notes": "Anything uncertain"
    }
  ]
}
```

## Rules

- `format`, `community.name`, `neighborhoods` and `shops` are required. `districts` can be empty or missing; districts are optional (decision 0019).
- Every shop needs a `name`, a `neighborhood` (from the file or the community's current list), a `category` from the list above, and at least one `sources` link. Two independent sources are expected for a shop to be listed without an individual check.
- Leave out any field that wasn't found. Never guess.
- Storefronts give a full address: the street line in `address`, plus `city`, `region` and `postcode`. A street line alone can be ambiguous, and the full address is what places a shop on a map.
- Studios and home-based sellers use `place`, never a home address.
- Several files can be imported together, for example one per batch of neighborhoods.

## What the import does

1. Validates the files and screens each shop as ready, a possible duplicate, likely not a fit, or missing details.
2. Offers to add new districts and neighborhoods to the community's list (region admins; applied at the next rebuild).
3. Imports selected shops as unconfirmed, or lists right away those with two or more sources. Unconfirmed shops wait for an admin to check them against their sources.
4. Logs every step.
