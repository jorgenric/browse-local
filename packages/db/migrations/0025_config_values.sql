CREATE TABLE "config_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"value_enc" text,
	"set_by_id" uuid,
	"set_by_name" text NOT NULL,
	"reason" text DEFAULT '' NOT NULL,
	"restored_from" uuid,
	"set_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "config_values" ADD CONSTRAINT "config_values_set_by_id_users_id_fk" FOREIGN KEY ("set_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "config_values_key_idx" ON "config_values" USING btree ("key","set_at");