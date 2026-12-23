import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { calendarDate, calendarDateColumnType } from "./calendar-date";
import { getTableConfig, PgTable, pgTable, serial } from "drizzle-orm/pg-core";
import { getTableColumns, is } from "drizzle-orm";
import * as schema from "./schema";

describe("calendarDate column type (REQ-CAL-001)", () => {
  const { toDriver, fromDriver } = calendarDateColumnType;

  describe("toDriver: the day the value names", () => {
    it.each([
      ["2026-10-15T00:00:00.000Z", "2026-10-15"],
      ["2026-10-15T01:30:00.000Z", "2026-10-14"],
      ["2026-10-15T02:59:59.999Z", "2026-10-14"],
      ["2026-10-15T03:00:00.000Z", "2026-10-15"],
      ["2026-10-15T15:00:00.000Z", "2026-10-15"],
      ["2026-10-15T23:59:59.000Z", "2026-10-15"],
      ["2026-10-15T00:00:00.001Z", "2026-10-14"],
      ["2018-01-10T02:30:00.000Z", "2018-01-10"],
      ["2018-01-10T01:59:00.000Z", "2018-01-09"],
    ])("%s names %s", (iso, day) => {
      expect(toDriver(new Date(iso))).toBe(day);
    });
  });

  describe("fromDriver: UTC midnight of the stored day", () => {
    it("reads the string a driver returns", () => {
      expect(fromDriver("2026-10-15").toISOString()).toBe(
        "2026-10-15T00:00:00.000Z",
      );
    });

    it("reads a Date a driver returns (UTC midnight, or a date-only Date parsed in local time)", () => {
      expect(
        fromDriver(new Date("2026-10-15T00:00:00.000Z")).toISOString(),
      ).toBe("2026-10-15T00:00:00.000Z");
    });

    it("reads a timestamp-shaped string by the day it names", () => {
      expect(fromDriver("2026-10-15 00:00:00").toISOString()).toBe(
        "2026-10-15T00:00:00.000Z",
      );
    });

    it("round-trips every shape of input to the same stored day", () => {
      for (const iso of [
        "2026-10-15T00:00:00.000Z",
        "2026-10-15T15:00:00.000Z",
        "2026-10-15T03:00:00.000Z",
        "2026-10-15T23:59:59.000Z",
      ]) {
        expect(fromDriver(toDriver(new Date(iso))).toISOString()).toBe(
          "2026-10-15T00:00:00.000Z",
        );
      }
    });
  });

  it("is a Postgres date column whose TypeScript type stays Date", () => {
    const table = pgTable("calendar_probe", {
      id: serial("id").primaryKey(),
      due: calendarDate("due_day").notNull(),
    });
    const column = getTableColumns(table).due;
    expect(column.getSQLType()).toBe("date");
    expect(getTableConfig(table).columns.map((c) => c.name)).toContain(
      "due_day",
    );
    const selected: (typeof table.$inferSelect)["due"] = new Date(0);
    expect(selected).toBeInstanceOf(Date);
    const value = column.mapFromDriverValue("2026-10-15");
    expect(value).toEqual(new Date("2026-10-15T00:00:00.000Z"));
    expect(column.mapToDriverValue(new Date("2026-10-15T15:00:00.000Z"))).toBe(
      "2026-10-15",
    );
  });
});

describe("schema.ts and migrations 0116, 0149 and 0155 name the same calendar-date columns (REQ-CAL-002)", () => {
  function declaredCalendarColumns(): string[] {
    const found: string[] = [];
    for (const value of Object.values(schema)) {
      if (!is(value, PgTable)) continue;
      const config = getTableConfig(value);
      for (const column of config.columns) {
        if (column.getSQLType() === "date") {
          found.push(`${config.name}.${column.name}`);
        }
      }
    }
    return found.sort();
  }

  function read(file: string): string {
    return readFileSync(new URL(`../drizzle/${file}`, import.meta.url), "utf8");
  }

  function migratedColumns(): string[] {
    const timestamp =
      /ALTER TABLE "(\w+)" ALTER COLUMN "(\w+)" TYPE date USING \(CASE WHEN "\2" = date_trunc\('day', "\2"\) THEN "\2"::date ELSE \(\("\2" AT TIME ZONE 'UTC'\) AT TIME ZONE 'America\/Sao_Paulo'\)::date END\);/g;
    const timestamptz =
      /ALTER TABLE "(\w+)" ALTER COLUMN "(\w+)" TYPE date USING \(CASE WHEN \("\2" AT TIME ZONE 'UTC'\) = date_trunc\('day', "\2" AT TIME ZONE 'UTC'\) THEN \("\2" AT TIME ZONE 'UTC'\)::date ELSE \("\2" AT TIME ZONE 'America\/Sao_Paulo'\)::date END\);/g;
    const instant =
      /ALTER TABLE "(\w+)" ALTER COLUMN "(\w+)" TYPE date USING \(\(\("\2" AT TIME ZONE 'UTC'\) AT TIME ZONE 'America\/Sao_Paulo'\)::date\);/g;
    const sql = [
      read("0116_calendar_date_columns.sql"),
      read("0149_organization_time_zone.sql"),
      read("0155_lab_time_zone_followups.sql"),
    ].join("\n");
    return [
      ...Array.from(sql.matchAll(timestamp), (m) => `${m[1]}.${m[2]}`),
      ...Array.from(sql.matchAll(timestamptz), (m) => `${m[1]}.${m[2]}`),
      ...Array.from(sql.matchAll(instant), (m) => `${m[1]}.${m[2]}`),
    ].sort();
  }

  const CREATED_AS_DATE_AFTER_0116 = new Set([
    "billing_credit_note.issue_date",
    "mark.closed_on",
    "mark.held_since",
    "mark.sent_to_authority_on",
    "mark_accountability.due_on",
    "mark_accountability.service_date",
    "mark_lot.authority_request_date",
    "mark_lot.fee_paid_on",
    "mark_lot.handover_on",
    "mark_lot.invoice_date",
    "mark_lot.invoice_filed_with_authority_on",
    "mark_lot.received_on",
    "mark_lot.return_due_on",
    "mark_lot.valid_from",
    "mark_lot.valid_until",
    "mark_notice.communicated_on",
    "customer_tax_exemption.valid_from",
    "customer_tax_exemption.valid_until",
    "inmetro_type_approval.issued_on",
    "laboratory_accreditation.granted_at",
    "laboratory_accreditation.valid_from",
    "laboratory_accreditation.valid_until",
    "legal_metrology_authorization.valid_from",
    "legal_metrology_authorization.valid_until",
    "nfse_document.competence_date",
    "reference_standard_calibration.calibration_date",
    "reference_standard_calibration.next_calibration_date",
    "scheduled_email_run.local_day",
  ]);

  const DROPPED_AFTER_CONVERSION = [
    "organization.accreditation_valid_from",
    "organization.accreditation_valid_until",
  ];

  it("converts every date column schema.ts declares, with the display rule, and nothing else", () => {
    expect(
      migratedColumns().filter(
        (column) => !DROPPED_AFTER_CONVERSION.includes(column),
      ),
    ).toEqual(
      declaredCalendarColumns().filter(
        (column) => !CREATED_AS_DATE_AFTER_0116.has(column),
      ),
    );
    expect(migratedColumns()).toHaveLength(37);
    expect(migratedColumns()).toEqual(
      expect.arrayContaining(DROPPED_AFTER_CONVERSION),
    );
  });

  it("is journaled, with a `when` after the one before it", () => {
    const journal: { entries: Array<{ tag: string; when: number }> } =
      JSON.parse(
        readFileSync(
          new URL("../drizzle/meta/_journal.json", import.meta.url),
          "utf8",
        ),
      );
    const index = journal.entries.findIndex(
      (entry) => entry.tag === "0116_calendar_date_columns",
    );
    expect(index).toBeGreaterThan(0);
    const last = journal.entries[index];
    const previous = journal.entries[index - 1];
    expect(last?.tag).toBe("0116_calendar_date_columns");
    expect(last?.when).toBeGreaterThan(previous?.when ?? Infinity);
  });
});
