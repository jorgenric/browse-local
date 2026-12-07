# 0016: Project-based businesses aren't listed

- Status: accepted
- Date: 2026-11-28
- Decided by: Eric
- Builds on: [decision 0001](0001-eligibility-online-substitutable-goods.md) (eligibility: goods you could otherwise buy online)

## Context

Expanding the prototype to the outer east brought in kitchen remodelers, cabinet showrooms, countertop fabricators, a custom window-blind installer, an HVAC contractor and a flooring installer. The seed rules counted them as eligible, because OpenStreetMap files them as shops (kitchen, cabinets, flooring) next to furniture and housewares.

They don't fit the purpose. What they sell is a project, built or installed to order, not stock on a shelf that someone would go buy there instead of ordering online. They also crowded searches for ordinary goods: "canning jars" led with cabinet installers.

## Decision

- **Businesses whose work is built or installed to order aren't listed:**
  - kitchen remodeling and cabinet showrooms, cabinetmakers, countertop and granite fabricators
  - custom window blinds
  - heating and cooling contractors
  - flooring sales and installation
- **The seed rules exclude them two ways:** by category (shop=kitchen, cabinets, flooring, window_blind, hvac) and by name (cabinets, cabinetmakers, cabinetry, countertops, granite, remodeling), since some file themselves as building suppliers or carpenters.
- **Still listed:**
  - building and trade suppliers with stock you can carry out (lumber, plumbing, sheet metal, restaurant equipment), and hardware stores, which carry cabinet hardware and other small parts
  - fireplace shops stay "review," since many sell tools and accessories as well as installed stoves
  - maker crafts that sell finished goods (decision 0001's craft list), such as furniture makers with pieces for sale, judged case by case
- **Owners can still add a shop.** If an excluded business also keeps real retail stock, an admin can review it and decide; the rule is a default, not a ban.

## Consequences

- Ten shops leave the outer-east prototype (364 eligible in the seed data). Searches for kitchenware and home goods no longer surface remodelers.
- The rule is written down for the next expansion (the inner east), so these businesses don't come back.
- Borderline cases, such as tile or door stores with off-the-shelf stock, are judged by the same test: would someone buy it there instead of ordering it online?
