CREATE TYPE "public"."claim_intent" AS ENUM('new', 'transfer', 'dispute');--> statement-breakpoint
ALTER TABLE "claims" ADD COLUMN "intent" "claim_intent" DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "claims" ADD COLUMN "target" text;