ALTER TABLE "shops" ADD COLUMN "website_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "website_status" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "website_failures" integer DEFAULT 0 NOT NULL;