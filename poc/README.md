# Proofs of concept

Small experiments that test an idea before it goes into the real build. Each one answers a single question, such as "can we get a usable shop list for a corridor from OSM?" or "does walk-a-street feel good on a phone?"

## Conventions

- **One folder per experiment**, named for what it tests: `poc/osm-corridor-import/`, `poc/shop-page-prototype/`.
- **Self-contained.** Each folder has its own dependencies and setup, and nothing imports from another proof of concept.
- **A README in every folder** that covers:
  - the question being tested and why it matters
  - how to run it
  - what was learned: the result, surprises, and whether to carry the idea forward
- **Throwaway by default.** Code here isn't production quality and doesn't need to be. When an idea proves out, rebuild it properly in the main codebase instead of promoting the PoC as-is.
- **Record what you learned.** Findings that affect the plan go into [docs/research/](../docs/research/) or a [decision record](../docs/decisions/).
- **No secrets or real personal data.** Keep API keys in a local `.env` (gitignored), and use sample or public data.

## Candidate experiments

Planned experiments are tracked as T-01 to T-07 in the [to-do list](../TODO.md). Mention the item ID in each PoC's README.
