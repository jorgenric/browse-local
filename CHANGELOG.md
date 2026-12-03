# Changelog

Notable changes to Browse Local, newest first. Each release is a version tag (`v0.1.0`) whose GitHub release lists every change; this file keeps the ones instance admins should read before updating. Database changes apply on start ([decision 0033](docs/decisions/0033-instance-packaging-and-operations.md)).

## Releasing

1. Update `version` in `package.json` and add a section here.
2. Commit, then tag and push: `git tag v0.2.0 && git push origin v0.2.0`.
3. The [release workflow](.github/workflows/release.yml) publishes `ghcr.io/<owner>/browse-local:0.2.0` and creates the GitHub release.

## Unreleased

- The production workspace: web app, worker, rules, database and seed tool packages; CI; the container image; Render and docker compose setups.
- Rules ported from the prototype with tests: hours, seed screening, search ranking and categories, places and shopping blocks, Featured places, fit, and admin authorization.
- Database schema for places, shops, accounts, roles, the append-only admin log and activity.
