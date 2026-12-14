ALTER TABLE "organization_success_profile"
  ADD COLUMN IF NOT EXISTS "organization_profile_completed_at" timestamp,
  ADD COLUMN IF NOT EXISTS "first_method_published_at" timestamp,
  ADD COLUMN IF NOT EXISTS "first_reference_standard_at" timestamp,
  ADD COLUMN IF NOT EXISTS "first_signing_certificate_at" timestamp,
  ADD COLUMN IF NOT EXISTS "first_customer_created_at" timestamp,
  ADD COLUMN IF NOT EXISTS "first_certificate_issued_at" timestamp;
