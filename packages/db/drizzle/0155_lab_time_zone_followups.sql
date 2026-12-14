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
