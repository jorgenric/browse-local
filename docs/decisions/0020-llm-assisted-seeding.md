# 0020: Seeding a community with an LLM of the admins' choosing

- Status: accepted
- Date: 2026-11-28
- Decided by: Eric
- Builds on: seeding in the concept doc, stub pages in [decision 0002](0002-independence-stub-pages-and-claims.md), adding shops in [decision 0013](0013-adding-shops-after-launch.md), and community-maintained neighborhoods in [decisions 0018](0018-communities-maintain-neighborhoods.md) and [0019](0019-districts.md)

## Context

Some jobs in running Browse Local are research tasks that an LLM handles well, with people checking the results. The biggest is seeding a new community: working out its districts and neighborhoods and finding the shops that fit. Portland's prototype was seeded with custom scripts (OpenStreetMap, the city's boundary layer, shop websites). Another community wanting to self-host shouldn't need to write or run those.

LLMs also get things wrong: they can invent shops, addresses and phone numbers, or miss closures. And the concept's data rules apply whatever tool does the research.

## Decision

- **The admin page offers "Seed with an LLM"** (Content tab), in three steps:
  1. **Describe the area:** community, state or region, the area to cover, and anything already known.
  2. **Copy the prompt.** It works with any LLM and is generated from the same definitions as the "Who it's for" guide. It covers:
     - Browse Local's purpose and eligibility (independence, what fits, what doesn't, nonprofits, case by case)
     - finding districts (optional) and neighborhoods from official sources first
     - finding shops neighborhood by neighborhood, in batches for large areas
     - the data rules: facts only, a source link for every shop and two where possible; OpenStreetMap, official data, shops' own websites and business directories as sources; nothing copied from Google, Yelp or social media; never guess an address, phone number or hours; flag possible closures; never include a home address
     - the output format
  3. **Import the results:** one or more files in the `browse-local-seed/1` format, uploaded or pasted (code fences are tolerated). The import is validated and screened before anything is saved: ready, possible duplicates, likely not a fit (services, restaurants, project work, tobacco and cannabis, marked not independent), and missing details.
- **Nothing an LLM finds goes live unchecked.**
  - New districts and neighborhoods go into the Districts & neighborhoods list as a saved change, applied at the next rebuild (region admins).
  - Imported shops arrive **unconfirmed**. An admin checks each against its sources and lists or dismisses it. Shops with two or more sources can be listed together, the same bar decision 0002 sets for stub pages.
  - Importing and listing are done by moderators and region admins. Everything is logged.
- **The format is documented** in `docs/architecture/llm-seed-format.md`, with an example downloadable from the admin page.

## Consequences

- A new community can seed itself with only the admin page and an LLM, which supports the self-hosting goal (decision 0006).
- The quality of a seed depends on the LLM and on the admins' checks. Requiring sources and keeping imports unconfirmed until checked limits the damage from mistakes.
- Other LLM-suited tasks could follow the same pattern (a generated prompt, a defined output, a checked import): triaging eligibility reviews, suggesting categories, checking for closures, or drafting neighborhood intros.
