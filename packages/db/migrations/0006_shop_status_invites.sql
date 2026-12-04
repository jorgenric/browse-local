CREATE TYPE "public"."shop_status" AS ENUM('open', 'temporarily-closed', 'closing', 'moved');--> statement-breakpoint
CREATE TABLE "shop_invites" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"shop_id" uuid NOT NULL,
	"email" text NOT NULL,
	"invited_by" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "status" "shop_status" DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "status_until" date;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "status_note" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "status_next" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "closing_code_hash" text;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "closing_code_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shop_invites" ADD CONSTRAINT "shop_invites_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_invites" ADD CONSTRAINT "shop_invites_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shop_invites_shop_idx" ON "shop_invites" USING btree ("shop_id");