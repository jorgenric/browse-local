CREATE TABLE "action_undos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"log_seq" integer NOT NULL,
	"shop_id" uuid NOT NULL,
	"action" text NOT NULL,
	"by_user_id" uuid,
	"by_super_admin" boolean DEFAULT false NOT NULL,
	"category" text,
	"snapshot" jsonb NOT NULL,
	"reversed_at" timestamp with time zone,
	"reversed_by" uuid,
	"appeal_note" text,
	"appealed_at" timestamp with time zone,
	"appeal_decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "action_undos" ADD CONSTRAINT "action_undos_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_undos" ADD CONSTRAINT "action_undos_by_user_id_users_id_fk" FOREIGN KEY ("by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "action_undos" ADD CONSTRAINT "action_undos_reversed_by_users_id_fk" FOREIGN KEY ("reversed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "action_undos_shop_idx" ON "action_undos" USING btree ("shop_id");