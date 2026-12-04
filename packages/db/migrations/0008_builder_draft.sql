ALTER TABLE "shop_content" ADD COLUMN "freeform" text;--> statement-breakpoint
ALTER TABLE "shop_content" ADD COLUMN "draft" jsonb;--> statement-breakpoint
ALTER TABLE "shop_content" ADD COLUMN "draft_saved_at" timestamp with time zone;