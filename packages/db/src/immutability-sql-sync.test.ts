import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function normalized(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8")
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .replace(/\s+/g, " ")
    .trim();
}

function appendOnlyFunction(sql: string): string {
  const start = sql.indexOf("CREATE OR REPLACE FUNCTION calibra_append_only");
  const body = sql.indexOf("AS $$", start);
  return sql.slice(start, sql.indexOf("$$;", body + 5) + 3);
}

function jobGuardFunction(sql: string): string {
  const start = sql.indexOf(
    "CREATE OR REPLACE FUNCTION calibra_calibration_job_guard",
  );
  const body = sql.indexOf("AS $$", start);
  return sql.slice(start, sql.indexOf("$$;", body + 5) + 3);
}

function platformTrigger(sql: string): string {
  const start = sql.indexOf(
    "DROP TRIGGER IF EXISTS platform_event_log_append_only",
  );
  return sql.slice(
    start,
    sql.indexOf(";", sql.indexOf("CREATE TRIGGER", start)) + 1,
  );
}

describe("immutability SQL: migration 0115 and schema-extras.sql", () => {
  it("schema-extras.sql repeats every function and trigger the migration creates", () => {
    const migration = normalized("../drizzle/0115_db_immutability.sql");
    const extras = normalized("../sql/schema-extras.sql");

    const later = normalized(
      "../drizzle/0142_platform_event_log_append_only.sql",
    );
    const methodColumns = normalized("../drizzle/0197_job_method_columns.sql");
    const replacements: ReadonlyArray<readonly [string, string]> = [
      [appendOnlyFunction(migration), appendOnlyFunction(later)],
      [jobGuardFunction(migration), jobGuardFunction(methodColumns)],
      [platformTrigger(migration), platformTrigger(later)],
    ];
    const shared = replacements.reduce(
      (text, [old, current]) => text.replace(old, () => current),
      migration.slice(
        migration.indexOf("CREATE OR REPLACE FUNCTION calibra_append_only"),
      ),
    );
    expect(shared).toContain("calibra_append_only");
    expect(shared).toContain("calibra_calibration_job_guard");
    expect(shared).not.toContain("signup_reservation");
    expect(extras).toContain(shared);
  });

  it("schema-extras.sql carries the owner-gated escape-hatch functions of migration 0130", () => {
    const migration = normalized(
      "../drizzle/0130_evidence_privileges_owner_hatch.sql",
    );
    const extras = normalized("../sql/schema-extras.sql");
    const hatch = migration.slice(
      migration.indexOf("CREATE OR REPLACE FUNCTION calibra_session_is_owner"),
      migration.indexOf(
        "CREATE OR REPLACE FUNCTION calibra_calibration_job_status_guard",
      ),
    );
    expect(hatch).toContain("calibra_history_rewrite_allowed");
    expect(hatch).toContain("calibra_org_purge_allowed");
    const statements = hatch.split(/(?=CREATE OR REPLACE FUNCTION)/);
    expect(statements).toHaveLength(3);
    for (const statement of statements) {
      expect(extras).toContain(statement.trim());
    }
  });
});
