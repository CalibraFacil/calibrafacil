import { describe, expect, it, vi } from "vitest";

vi.mock("@calibra-facil/db", () => ({ systemDb: {} }));

const { migrationsToDryRun } = await import("./portal-identity-dry-run");

const JOURNAL = [
  { tag: "0160_nfse", when: 100 },
  { tag: "0161_erp", when: 200 },
  { tag: "0162_portal_session_store", when: 300 },
  { tag: "0167_portal_identity", when: 400 },
  { tag: "0168_later", when: 500 },
];

describe("migrationsToDryRun", () => {
  it("runs every pending migration up to and including the portal identity one", () => {
    expect(migrationsToDryRun(JOURNAL, 100).map((entry) => entry.tag)).toEqual([
      "0161_erp",
      "0162_portal_session_store",
      "0167_portal_identity",
    ]);
  });

  it("runs only the portal identity migration when it is the one pending", () => {
    expect(migrationsToDryRun(JOURNAL, 300).map((entry) => entry.tag)).toEqual([
      "0167_portal_identity",
    ]);
  });

  it("runs nothing once the portal identity migration is applied", () => {
    expect(migrationsToDryRun(JOURNAL, 400)).toEqual([]);
    expect(migrationsToDryRun(JOURNAL, 500)).toEqual([]);
  });

  it("runs only the portal identity migration on a database without a migration record", () => {
    expect(migrationsToDryRun(JOURNAL, null).map((entry) => entry.tag)).toEqual(
      ["0167_portal_identity"],
    );
  });

  it("fails when the journal has no portal identity migration", () => {
    expect(() => migrationsToDryRun(JOURNAL.slice(0, 3), 100)).toThrow(
      "not in the journal",
    );
  });
});
