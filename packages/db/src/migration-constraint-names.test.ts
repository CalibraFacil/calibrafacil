import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DRIZZLE_DIR = new URL("../drizzle/", import.meta.url);
const FIRST_CHECKED_MIGRATION = 158;

function statementsOf(sql: string): string[] {
  return sql
    .split(/;\s*(?:--> statement-breakpoint)?\s*\n/)
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
}

function lineWith(clause: string, pattern: RegExp): string {
  return (
    clause.split("\n").find((line) => pattern.test(line)) ?? clause
  ).trim();
}

function clausesOf(statement: string): string[] {
  return statement.split(/,\s*\n/).map((clause) => clause.trim());
}

export function unnamedConstraints(sql: string): string[] {
  const found: string[] = [];
  for (const statement of statementsOf(sql)) {
    if (/^CREATE\s+(UNIQUE\s+)?INDEX/i.test(statement)) continue;
    for (const clause of clausesOf(statement)) {
      const named = /\bCONSTRAINT\s+"[^"]+"/i.test(clause);
      if (named) continue;
      if (/\bREFERENCES\b/i.test(clause))
        found.push(lineWith(clause, /\bREFERENCES\b/i));
      else if (/\bUNIQUE\b/i.test(clause) && !/\bNULLS\b/i.test(clause))
        found.push(lineWith(clause, /\bUNIQUE\b/i));
    }
  }
  return found;
}

describe("new migrations name their constraints like schema.ts", () => {
  it("flags an unnamed foreign key or unique constraint, and accepts named ones", () => {
    expect(
      unnamedConstraints(
        'CREATE TABLE "a" (\n  "b_id" text REFERENCES "b"("id"),\n  "c" text UNIQUE\n);\n',
      ),
    ).toEqual(['"b_id" text REFERENCES "b"("id")', '"c" text UNIQUE']);
    expect(
      unnamedConstraints(
        'CREATE TABLE "a" (\n  "b_id" text CONSTRAINT "a_b_id_b_id_fk" REFERENCES "b"("id"),\n  CONSTRAINT "a_c_unique" UNIQUE ("c")\n);\nCREATE UNIQUE INDEX "a_d_uidx" ON "a" ("d");\nALTER TABLE "a" ADD CONSTRAINT "a_e_e_id_fk" FOREIGN KEY ("e") REFERENCES "e"("id");\n',
      ),
    ).toEqual([]);
  });

  it("every migration from the first checked one names each foreign key and unique constraint", () => {
    const offenders: string[] = [];
    for (const file of readdirSync(DRIZZLE_DIR)) {
      const match = /^(\d{4})_.*\.sql$/.exec(file);
      if (!match || Number(match[1]) < FIRST_CHECKED_MIGRATION) continue;
      const sql = readFileSync(new URL(file, DRIZZLE_DIR), "utf8");
      for (const clause of unnamedConstraints(sql)) {
        offenders.push(`${file}: ${clause}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
