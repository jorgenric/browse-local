ALTER TABLE "reports" ADD COLUMN "escalated_at" timestamp with time zone;--> statement-breakpoint
-- Reports filed before owners saw them first were already in the admin queue; keep them there.
UPDATE "reports" SET "escalated_at" = "created_at" WHERE "status" IN ('open', 'routed');
