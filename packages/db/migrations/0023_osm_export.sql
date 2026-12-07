ALTER TABLE "shops" ADD COLUMN "osm_exported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "osm_exported" jsonb;--> statement-breakpoint
-- Shops imported before osm_url was filled in: take it from their seed sources.
UPDATE "shops" SET "osm_url" = (SELECT s FROM unnest("seed_sources") s WHERE s ~ 'openstreetmap\.org/(node|way|relation)/[0-9]+' LIMIT 1) WHERE "osm_url" IS NULL;
