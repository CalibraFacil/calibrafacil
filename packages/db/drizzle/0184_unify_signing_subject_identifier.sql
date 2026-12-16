SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER TABLE "organization_signing_certificate" DROP COLUMN IF EXISTS "subject_cpf_cnpj";
