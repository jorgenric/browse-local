ALTER TABLE "governance_proposals" ADD COLUMN "reason" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "governance_proposals" ADD COLUMN "summary" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "instance_settings" ADD COLUMN "region_settings" jsonb DEFAULT '{}'::jsonb NOT NULL;