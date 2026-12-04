CREATE TYPE "public"."content_review" AS ENUM('pending', 'approved', 'returned');--> statement-breakpoint
ALTER TABLE "shop_content" ADD COLUMN "review" "content_review";--> statement-breakpoint
ALTER TABLE "shop_content" ADD COLUMN "review_note" text;