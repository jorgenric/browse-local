ALTER TYPE "public"."member_status" ADD VALUE 'pending';--> statement-breakpoint
ALTER TYPE "public"."member_status" ADD VALUE 'removal-pending';--> statement-breakpoint
DROP INDEX "shop_members_one_owner";--> statement-breakpoint
ALTER TABLE "shop_members" ADD COLUMN "pending_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shop_members" ADD COLUMN "removal_by" uuid;--> statement-breakpoint
ALTER TABLE "shop_members" ADD COLUMN "dispute_kind" text;--> statement-breakpoint
ALTER TABLE "shop_members" ADD COLUMN "dispute_note" text;--> statement-breakpoint
ALTER TABLE "shop_members" ADD CONSTRAINT "shop_members_removal_by_users_id_fk" FOREIGN KEY ("removal_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shop_members_pending_idx" ON "shop_members" USING btree ("status","pending_until");