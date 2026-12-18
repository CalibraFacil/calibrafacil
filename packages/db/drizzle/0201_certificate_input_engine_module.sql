ALTER TABLE "certificate_input" ADD COLUMN "engine_module_sha256" text;
--> statement-breakpoint
ALTER TABLE "certificate_input" ADD COLUMN "engine_module_verified" boolean;
