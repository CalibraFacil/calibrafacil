SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'authorized_signatory'
       AND c.column_name = 'expires_at'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "authorized_signatory" ALTER COLUMN "expires_at" TYPE date USING ((("expires_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'calibration_request'
       AND c.column_name = 'invoice_remittance_issued_at'
  ) = 'timestamp with time zone' THEN
    ALTER TABLE "calibration_request" ALTER COLUMN "invoice_remittance_issued_at" TYPE date USING (CASE WHEN ("invoice_remittance_issued_at" AT TIME ZONE 'UTC') = date_trunc('day', "invoice_remittance_issued_at" AT TIME ZONE 'UTC') THEN ("invoice_remittance_issued_at" AT TIME ZONE 'UTC')::date ELSE ("invoice_remittance_issued_at" AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  IF (
    SELECT c.data_type
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = 'service_order'
       AND c.column_name = 'invoice_remittance_issued_at'
  ) = 'timestamp without time zone' THEN
    ALTER TABLE "service_order" ALTER COLUMN "invoice_remittance_issued_at" TYPE date USING (CASE WHEN "invoice_remittance_issued_at" = date_trunc('day', "invoice_remittance_issued_at") THEN "invoice_remittance_issued_at"::date ELSE (("invoice_remittance_issued_at" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date END);
  END IF;
END $$;
