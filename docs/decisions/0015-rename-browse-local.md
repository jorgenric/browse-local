# 0015: Rename Window Walk to Browse Local

- Status: accepted; name clearance still to do (O-09)
- Date: 2026-11-28
- Decided by: Eric

## Context

"Window Walk," and the interface built around it ("Walk Montavilla," "Back to walking," "Step inside"), put physically strolling a street at the center. That's ableist, and it no longer matches what the service is. As the concept was refined, Window Walk became a way to **discover** independent shops nearby and decide how to reach them: in person, by phone, by sending someone, or by arranging pickup. The accessibility step in the storefront builder points the same way.

Names considered included Close to Home, Here First, Shopwindow, Storefront Commons, Peruse Local and Unhurried. Leisure words that are really walking words (stroll, amble, saunter, mosey, wander, meander) were ruled out for the same reason.

## Decision

- **The name is Browse Local.** It says what you do and why: browse the independent shops near you before ordering online. "Browse" is also the interface's main verb, so the name and the actions match.
- **Interface wording follows the verb:**
  - "Walk Montavilla" → **Browse Montavilla** (the street view)
  - "Back to walking Montavilla" → **Back to Montavilla**
  - "Step inside" → **See the shop**
  - "Start walking Portland" → **Start browsing Portland**
  - "worth a stroll" → **worth a look**
- **Volunteer work** says "visit" rather than "walk" (for example, visiting a neighborhood's shopping streets to confirm shops).
- **What stays:** "window shopping" (it's about looking), and the storefront and street-view imagery, which shows shops side by side without assuming anyone walks past them.
- **Not changed yet:** the repository and folder names (`window-walk`), the concept doc's file name, and decision records written before this one, which keep the old name as written.

## Consequences

- A first web search found no service called Browse Local; similar local-shopping apps exist under other names. Domains, USPTO trademarks and the Oregon business registry still need checking before launch (O-09). If "Browse Local" is crowded, a qualifier such as "Browse Local PDX" keeps the verb and the meaning.
- The phrase is plain and descriptive, which helps people understand it at a glance, but makes it harder to own exclusively.
- Renaming the repository and links can wait until the name is cleared.

## Status note, 2026-11-28

The repository (now `jorgenric/browse-local`; GitHub redirects the old URL), the local folder, the concept doc's file name and the prototype's code names (package name, the user-agent its data scripts send, browser storage for owner photos) were renamed to Browse Local. Decision records written before the rename keep the old name.
