# 0033: An instance is a container, a database and a storage bucket

- Status: accepted as default
- Date: 2026-12-02
- Decided by: Eric (defaults proposed by Claude)
- Builds on: [decision 0029](0029-one-community-per-instance.md) (one community per instance, easy to redeploy) and [decision 0006](0006-stack-and-license.md) (Render, R2, Postmark, AGPL)
- Settles: the packaging and operations parts of T-26

## Context

Decision 0029 asks that any city can take the code and run its own instance with configuration and data, not code changes. That needs a defined unit to deploy, a way to provide settings, and a way for each instance to receive fixes.

## Decision

**What an instance is**

- One container image of the app (decision 0032), with the background worker as a second process from the same image.
- One Postgres database with PostGIS.
- One S3-compatible storage bucket for photos and log exports. Cloudflare R2 is the default; any S3-compatible service works.
- An email provider behind a small interface. Postmark is the default.
- Secrets and service addresses come from environment variables. Everything else is settings in the database (decision 0034).

**Ways to run it**

- **Default:** a one-click Render setup file in the repository that creates the web service, worker, database and scheduled jobs.
- **Self-hosting:** a docker-compose file with the app, worker and Postgres, for a city or organization with its own server.
- **First run:** a setup command creates the first super admins and settings, then imports districts, neighborhoods, boundaries, categories and seed files.

**Updates**

- Versioned releases with notes. Database changes ship as migrations that run automatically on start.
- Security fixes are announced through the repository's releases and security advisories, which instance admins can watch.
- A city that changes the code shares its changes, as the AGPL requires.

**Running costs and care**

- Target: under $50 a month for a city-sized instance on the default setup.
- Nightly database backups kept for 30 days, plus the storage bucket's own versioning.
- Each instance's home organization is responsible for its uptime, backups and admins. The project provides the software, the setup guide and the releases.

**License**

- The code stays AGPL-3.0 (decision 0006). Confirming it before accepting outside contributions remains a task (T-12).

## Consequences

- Another city's setup is: deploy, set environment variables, run setup, import seed files. The setup guide documents exactly that (T-26).
- The same image runs everywhere, so a fix is one release.
- A check in CI builds and starts a fresh instance with only sample data, to prove nothing Portland-specific is in the code.
