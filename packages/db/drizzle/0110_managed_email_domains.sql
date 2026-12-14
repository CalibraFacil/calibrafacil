ALTER TABLE "organization_email_domain"
  ALTER COLUMN "resend_api_key_encrypted" DROP NOT NULL,
  ALTER COLUMN "resend_api_key_iv" DROP NOT NULL,
  ALTER COLUMN "resend_api_key_last4" DROP NOT NULL;

ALTER TABLE "organization_email_domain"
  ALTER COLUMN "mode" SET DEFAULT 'managed';

ALTER TABLE "organization_email_domain"
  DROP CONSTRAINT IF EXISTS "organization_email_domain_mode_key_custody";

ALTER TABLE "organization_email_domain"
  ADD CONSTRAINT "organization_email_domain_mode_key_custody" CHECK (
    (
      "mode" = 'byok'
      AND "resend_api_key_encrypted" IS NOT NULL
      AND "resend_api_key_iv" IS NOT NULL
      AND "resend_api_key_last4" IS NOT NULL
    )
    OR (
      "mode" = 'managed'
      AND "resend_api_key_encrypted" IS NULL
      AND "resend_api_key_iv" IS NULL
      AND "resend_api_key_last4" IS NULL
    )
  );
