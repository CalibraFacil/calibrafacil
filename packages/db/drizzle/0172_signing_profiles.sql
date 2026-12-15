ALTER TABLE "organization" ADD COLUMN IF NOT EXISTS "signing_profile" text;
--> statement-breakpoint
ALTER TABLE "organization" ADD COLUMN IF NOT EXISTS "signing_tsa_url" text;
--> statement-breakpoint
ALTER TABLE "organization_signing_certificate" ADD COLUMN IF NOT EXISTS "signing_profile" text;
--> statement-breakpoint
ALTER TABLE "organization_signing_certificate" ADD COLUMN IF NOT EXISTS "qualified_service" jsonb;
--> statement-breakpoint
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_signing_profile_known;
--> statement-breakpoint
ALTER TABLE organization
  ADD CONSTRAINT organization_signing_profile_known CHECK (
    signing_profile IS NULL OR signing_profile IN (
      'icp_brasil', 'eu_seal_qualified_certificate', 'pades_advanced', 'named_release', 'esign_simple'
    )
  );
--> statement-breakpoint
ALTER TABLE organization DROP CONSTRAINT IF EXISTS organization_signing_tsa_url_http;
--> statement-breakpoint
ALTER TABLE organization
  ADD CONSTRAINT organization_signing_tsa_url_http CHECK (
    signing_tsa_url IS NULL OR (signing_tsa_url ~ '^https?://' AND length(signing_tsa_url) <= 500)
  );
--> statement-breakpoint
ALTER TABLE organization_signing_certificate DROP CONSTRAINT IF EXISTS organization_signing_certificate_profile_known;
--> statement-breakpoint
ALTER TABLE organization_signing_certificate
  ADD CONSTRAINT organization_signing_certificate_profile_known CHECK (
    signing_profile IS NULL OR signing_profile IN (
      'icp_brasil', 'eu_seal_qualified_certificate', 'pades_advanced'
    )
  );
