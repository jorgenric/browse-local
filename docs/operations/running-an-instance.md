# Running an instance

Each Browse Local instance serves one community, no larger than a city ([decision 0029](../decisions/0029-one-community-per-instance.md)). An instance is one container image (the web app, plus the worker as a second process), a Postgres database with PostGIS, and a storage bucket for photos ([decision 0033](../decisions/0033-instance-packaging-and-operations.md)).

This page covers hosting one. To set one up for a new city (the setup file, boundaries, finding shops and the first week), see [Setting up a city](setting-up-a-city.md).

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

### Trying it on a Mac

`scripts/local.sh setup` does the steps above on a Mac for trying things out: it installs OrbStack if Docker is missing (after asking), makes `.env` with random keys, builds and starts everything, and loads the Riverton sample. Afterwards, `scripts/local.sh start` and `stop`; `scripts/local.sh signin <email>` prints the newest sign-in link, since email isn't sent until it's set up.

## Settings

The server needs only a few environment variables: `DATABASE_URL`, `HASH_SALT` and `SECRET_KEY` (keep both long random values for good: `SECRET_KEY` unlocks the settings and authenticator secrets stored in the database). Everything about the community itself (its name, districts, neighborhoods, categories) lives in the database and is edited on the admin pages ([decision 0034](../decisions/0034-settings-and-content-in-the-database.md)).

The outside services (email, phone codes, photo storage, street photos, address lookup, page cache, admin log backup) are set by super admins on **Instance settings** at `/admin/settings/` ([decision 0040](../decisions/0040-instance-settings-page.md)). Each can also be an environment variable of the same name ([.env.example](../../.env.example)); a value saved on the page always wins, and an empty one falls back to the environment. The web app and the worker pick up a change within 30 seconds.

Any super admin can change a setting, and every change is emailed to all super admins and logged (never the value). Each setting keeps its history, and any super admin can put an earlier value back with one click. New email settings are saved only after a test message reaches the admin saving them.

### Fixing a setting from the server

If a change stops sign-in emails arriving, nobody can sign in to fix it on the page. Anyone with access to the server can fix it there instead:

```sh
docker compose run --rm web config list                     # what each setting is, and where it comes from
docker compose run --rm web config restore POSTMARK_TOKEN   # put back the value before the current one
docker compose run --rm web config clear MAIL_FROM          # remove the page's value, so the server's is used
```

On Render, run the same commands from the web service's Shell tab as `browse-local config restore POSTMARK_TOKEN`. These changes are logged as made by "Server command". Super admins already signed in stay signed in throughout.

## Updates

Pull the new release and rebuild (`docker compose up -d --build`), or let Render redeploy. Database changes apply when the web process starts; the worker waits for it.

## Backups

Nightly backups kept for 30 days ([decision 0033](../decisions/0033-instance-packaging-and-operations.md)).

- **Render:** paid Postgres plans keep daily backups and point-in-time recovery; check your plan's retention in the database's Recovery tab. Free databases have no backups.
- **Your own server:** the `backup` service in [docker-compose.yml](../../docker-compose.yml) writes `backups/browse_local-YYYY-MM-DD.dump` every 24 hours and removes dumps older than 30 days. Copy that folder somewhere off the server, such as the instance's storage bucket: a backup on the same disk doesn't survive losing the disk.
- **Photos** live in the storage bucket (`S3_ENDPOINT` and `S3_BUCKET`); turn on the bucket's versioning so deleted photos can be recovered. Without a bucket, photos are saved on disk in the `storage` volume (or `STORAGE_DIR`), which you then back up yourself along with the database dumps. Render's disks are wiped on each deploy, so a Render instance needs a bucket.
- **The admin log** is also exported daily to the home organization's own storage (TODO B-38), so its history can't be quietly rewritten.

## Restoring (the restore drill)

Practice this once when you set up an instance, and again after major updates. CI runs the same steps on every change.

```sh
docker compose stop web worker
docker compose exec db createdb -U browse_local restored
docker compose run --rm --entrypoint sh backup -c 'pg_restore --dbname=restored --no-owner /backups/browse_local-2026-12-01.dump'
# Check the restored data, then point DATABASE_URL at "restored" (or rename the databases) and start web and worker again.
```

Restore into a new, empty database rather than over the old one: the admin log refuses changes, so restoring over existing rows fails by design.
