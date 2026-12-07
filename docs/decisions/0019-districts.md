# 0019: "Districts" for the layer between city and neighborhood; set up districts first, then their neighborhoods

- Status: accepted
- Date: 2026-11-28
- Decided by: Eric
- Supersedes: the name "sections" in [decision 0009](0009-areas-from-district-coalitions.md), and the single-list editor in [decision 0018](0018-communities-maintain-neighborhoods.md)

## Context

Decision 0009 added a layer between the city and its neighborhoods, following Portland's district coalitions, and called it "sections." It ruled out "districts" because of Portland's city council districts and business districts. Decision 0018 then made the neighborhood list community data, edited as one text box with headings for sections.

Two things changed:
- **Portability:** for larger communities the middle layer matters, but it has to be each community's own, not Portland's coalitions under another name. It should be flexible, optional and admin-editable.
- **Naming:** "districts" is the word most people would reach for. The collisions are manageable: council districts aren't shown anywhere, and featured streets' "business district" field can be renamed.

## Decision

- **The layer is called "districts"** everywhere people see it: breadcrumbs, the city page's Districts tab, district page labels, search scopes and maps. Code may still call it an "area."
- **Districts are optional.** Larger communities use them; a small town can leave them out, and its neighborhoods are listed together.
- **Districts come first, then their neighborhoods.** The admin editor (Content › Districts & neighborhoods) has two steps:
  1. **Districts:** one per line, or none.
  2. **Neighborhoods:** choose a district, then list its neighborhoods one per line. Every neighborhood belongs to a district when there are districts.
- **Changes are explicit:**
  - Moving a neighborhood means taking it out of one district's list and adding it to another's; the preview shows it as a move.
  - A district that's no longer listed but still has neighborhoods must be marked as renamed (to a listed district with no neighborhoods yet), or emptied first. A rename carries its neighborhoods.
  - Clearing all districts lists every neighborhood together; adding districts later moves that list into the first one.
  - Renamed neighborhoods keep their old names as aliases (decision 0018).
- **Featured streets' optional "business district" field is now "business area,"** so it doesn't read as one of these districts.
- **Unchanged from 0018:** region admins only, a reason and a log entry, applied at the next rebuild through the exported `neighborhoods.json`, and optional boundaries.

## Consequences

- A community can start with only neighborhoods and add districts when it grows, without a code change.
- Renaming a district changes its page address. Old addresses aren't redirected yet.
- Portland keeps its coalition-based districts (East Portland, Central Northeast, Southeast); their names remain editable (C-19).
