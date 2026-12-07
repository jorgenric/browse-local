# 0040: Super admins set the outside services on a settings page

- Status: accepted
- Date: 2026-12-06
- Decided by: Eric (design proposed by Claude)
- Builds on: [decision 0033](0033-instance-packaging-and-operations.md) (environment variables for secrets and service addresses), [decision 0034](0034-settings-and-content-in-the-database.md) (community settings in the database) and [decision 0026](0026-super-admins-and-emergency-actions.md) (super admins)

## Context

An instance's outside services (email, phone codes, photo storage, street photos, address lookup, the CDN, the admin log backup) were set only as server environment variables. That's hard for the people most likely to run an instance: a small local organization with limited technical help. Settings key to the system should be on an admin page, available only to the highest level of admin, and any of them should be able to fix a change, in every case.

## Decision

**Instance settings at `/admin/settings/`, for super admins only.** Other admins get "not found".

- **The page wins.** A value saved on the page always counts. An empty one falls back to the server's environment variable of the same name, so existing setups keep working and a server-only setup is still possible. The page shows where each value comes from.
- **On the page:** the services above, about twenty values in all (`packages/db/src/config.ts`). Staying on the server: the database address, `SECRET_KEY` and `HASH_SALT`, and server paths, since the page can't work without them.
- **Any super admin can change a setting at once.** There's no waiting period: a broken service needs fixing quickly, and a wait would leave a wrong value in place just as long.
- **Every change can be undone by any other super admin:**
  - Values are never overwritten. Each setting keeps its history, and any earlier value can be put back with one click.
  - Every change is emailed to all super admins with a link to the page, and goes in the admin log. The log records which setting changed, never the value.
  - New email settings are saved only after a test message reaches the admin saving them, so a mistyped token can't stop sign-in links. Other services have a *Test without saving* button.
  - If sign-in emails stop anyway, anyone with server access runs `config restore <SETTING>` or `config clear <SETTING>` to fix it without signing in. These changes are logged as "Server command". Sessions already open stay signed in.
- **Stored encrypted** with `SECRET_KEY` (AES-256-GCM), like super admins' authenticator secrets. Secrets are shown masked and never sent back to the browser.
- **The web app and the worker read the same values** through one lookup, refreshed every 30 seconds.

Considered:
- **A 7-day wait like other governance changes.** Rejected: settings fix outages, and the history plus notifications already let another super admin undo a bad change at once.
- **The environment winning over the page.** Rejected: it confuses people when a saved value has no effect.
- **The page only filling in missing values.** Rejected: it would leave server-only values that nobody can see or change.

## Consequences

- A new instance needs only the database, `SECRET_KEY` and `HASH_SALT` on the server. Everything else is entered on the page, with hints on where to find each value.
- Changing `SECRET_KEY` makes saved values unreadable. The server's values are used until someone saves them again, and the page says which ones can't be read.
- A super admin can change where email and photos go, and every other super admin hears about it at once. This is the same trust super admins already hold (decision 0026).
