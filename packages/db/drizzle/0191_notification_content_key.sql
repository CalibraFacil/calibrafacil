DELETE FROM "notification";
--> statement-breakpoint
ALTER TABLE "notification" DROP COLUMN "title";
--> statement-breakpoint
ALTER TABLE "notification" DROP COLUMN "message";
--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "content" jsonb NOT NULL;
