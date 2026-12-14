CREATE INDEX IF NOT EXISTS "asset_legal_verification_due_idx"
  ON "asset" ("next_legal_verification_date")
  WHERE "metrology_regime" = 'LEGAL';
