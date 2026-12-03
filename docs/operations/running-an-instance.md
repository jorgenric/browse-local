# Running an instance

Each Browse Local instance serves one community, no larger than a city ([decision 0029](../decisions/0029-one-community-per-instance.md)). An instance is one container image (the web app, plus the worker as a second process), a Postgres database with PostGIS, and a storage bucket for photos ([decision 0033](../decisions/0033-instance-packaging-and-operations.md)).

This page covers starting one. The full setup guide for a new city, including first super admins and importing neighborhoods and shops, comes with TODO B-42 and B-43.

## On Render (default)

1. Copy this repository (fork it, or push it to your own GitHub account).
2. In Render, choose **New > Blueprint** and point it at your copy. [render.yaml](../../render.yaml) creates the web service, the worker and the database.
3. When the web service is live, its `/health` page should say `"database":"ok"`.

Render's managed Postgres has daily backups on paid plans; see [Backups](#backups).

## On your own server

Requires Docker with Compose.

```sh
cp .env.example .env        # set POSTGRES_PASSWORD
docker compose up -d --build
curl http://localhost:8080/health
```

[docker-compose.yml](../../docker-compose.yml) runs the database, the web app (published on `WEB_PORT`, 8080 by default) and the worker. Put a reverse proxy with HTTPS in front of the web app, and a CDN if you have one ([decision 0031](../decisions/0031-server-rendered-pages-with-cdn.md)).

## Settings

Secrets and service addresses are environment variables, listed in [.env.example](../../.env.example). Everything about the community itself (its name, districts, neighborhoods, categories) lives in the database and is edited on the admin pages ([decision 0034](../decisions/0034-settings-and-content-in-the-database.md)).

## Updates

Pull the new release and rebuild (`docker compose up -d --build`), or let Render redeploy. Database changes apply when the web process starts; the worker waits for it.

## Backups

Nightly backups kept for 30 days are the target ([decision 0033](../decisions/0033-instance-packaging-and-operations.md)). The backup job and a restore drill are TODO B-06.
