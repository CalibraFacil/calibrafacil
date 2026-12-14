CREATE INDEX IF NOT EXISTS "accredited_scope_line_valid_until_idx"
  ON "accredited_scope_line" ("valid_until")
  WHERE "valid_until" IS NOT NULL;
