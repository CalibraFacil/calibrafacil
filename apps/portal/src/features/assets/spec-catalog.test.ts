import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { SPEC_CATALOG } from "./spec-catalog";

// The catalog is a copy of the lab's asset-type seed
// (`packages/db/src/seed-asset-types.ts`): the portal cannot import it (the
// seed pulls in the database client), so this guard reads the seed's source
// and checks every field it defines has a catalog entry. A new field on a type
// fails here instead of showing up in the rail as an unlabelled, unit-less row.

const seedPath = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../..",
  "packages/db/src/seed-asset-types.ts",
);

/** slug → field keys, read from the seed's `slug: "…"` and field `key: "…"` lines. */
function seedFieldKeys(): Map<string, Array<string>> {
  return new Map(
    [...seedFields()].map(([slug, fields]) => [slug, [...fields.keys()]]),
  );
}

/** slug → key → field type, read from the same lines plus each field's `type: "…"`. */
function seedFields(): Map<string, Map<string, string>> {
  const source = readFileSync(seedPath, "utf8");
  const types = new Map<string, Map<string, string>>();
  let current: Map<string, string> | null = null;
  let key: string | null = null;
  for (const line of source.split("\n")) {
    const slug = /^ {4}slug: "([a-z-]+)",$/.exec(line);
    if (slug?.[1]) {
      current = new Map();
      types.set(slug[1], current);
      continue;
    }
    const keyMatch = /^ {8}key: "(\w+)",$/.exec(line);
    if (keyMatch?.[1] && current) {
      key = keyMatch[1];
      current.set(key, "");
      continue;
    }
    const type = /^ {8}type: "(\w+)",$/.exec(line);
    if (type?.[1] && current && key) current.set(key, type[1]);
  }
  return types;
}

describe("SPEC_CATALOG", () => {
  const seed = seedFieldKeys();

  it("reads the seed (a format change must not turn this guard into a no-op)", () => {
    expect(seed.size).toBeGreaterThanOrEqual(25);
    for (const [slug, keys] of seed) {
      expect(keys.length, slug).toBeGreaterThan(0);
    }
  });

  it("has an entry for every field of every seeded instrument type", () => {
    const missing: Array<string> = [];
    for (const [slug, keys] of seed) {
      for (const key of keys) {
        if (!SPEC_CATALOG[slug]?.[key]) missing.push(`${slug}.${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has no entry for a field the seed no longer defines", () => {
    const stale: Array<string> = [];
    for (const [slug, fields] of Object.entries(SPEC_CATALOG)) {
      const keys = seed.get(slug);
      if (!keys) {
        stale.push(slug);
        continue;
      }
      for (const key of Object.keys(fields)) {
        if (!keys.includes(key)) stale.push(`${slug}.${key}`);
      }
    }
    expect(stale).toEqual([]);
  });

  it("declares the same field type as the seed (it decides how a value is formatted)", () => {
    const wrong: Array<string> = [];
    for (const [slug, fields] of seedFields()) {
      for (const [key, type] of fields) {
        const entry = SPEC_CATALOG[slug]?.[key];
        if (entry && entry.type !== type) {
          wrong.push(`${slug}.${key}: ${entry.type} != ${type}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("points every unitFrom at a sibling field of the same type", () => {
    for (const [slug, fields] of Object.entries(SPEC_CATALOG)) {
      for (const [key, field] of Object.entries(fields)) {
        if (field.unitFrom) {
          expect(fields[field.unitFrom], `${slug}.${key}`).toBeDefined();
          expect(field.unit, `${slug}.${key}`).toBeUndefined();
        }
      }
    }
  });
});
