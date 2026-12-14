CREATE TABLE "email_suppression" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"scope" text DEFAULT 'all' NOT NULL,
	"reason" text NOT NULL,
	"source" text NOT NULL,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_webhook_event" (
	"id" serial PRIMARY KEY NOT NULL,
	"svix_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"received_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "email_webhook_event_svix_id_unique" UNIQUE("svix_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "email_suppression_email_scope_uidx" ON "email_suppression" USING btree ("email","scope");--> statement-breakpoint
CREATE INDEX "email_suppression_email_idx" ON "email_suppression" USING btree ("email");
