/**
 * picked-days.int.spec.ts: a day a person picks is the day stored and shown,
 * in every laboratory zone. Real middleware, real database.
 *
 *   REQ-DAY-1  a CAPA's detection and due dates sent as "YYYY-MM-DD" are stored
 *              as those `date`s, whatever the laboratory's zone (Montreal, UTC,
 *              Lisbon, Berlin, Kolkata, Auckland).
 *   REQ-DAY-2  an older client's local-midnight instant (the day before in UTC
 *              east of UTC) is stored as the day it named in the lab's zone.
 *   REQ-DAY-3  "overdue" flips at the laboratory's midnight: a CAPA due on the
 *              laboratory's today is not overdue, one due yesterday is.
 *   REQ-DAY-4  migration 0147 converts the picked-day timestamps to `date`
 *              keeping the day every existing (São Paulo) row named.
 */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { correctiveAction, organization } from "@calibra-facil/db/schema";
import {
  addCalendarDays,
  calendarDateKey,
  labToday,
  startOfLabDay,
} from "@calibra-facil/shared/calendar-date";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { capaRouter } from "./capa";

const ZONES = [
  "America/Toronto",
  "UTC",
  "Europe/Lisbon",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Pacific/Auckland",
] as const;

const MIGRATION = new URL(
  "../../../../../../packages/db/drizzle/0147_organization_time_zone.sql",
  import.meta.url,
);

function createCapa(body: Record<string, unknown>) {
  return capaRouter.request("/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      title: "Falha no procedimento de calibração",
      description: "Desvio identificado na verificação intermediária.",
      source: "nc_detection",
      sourceReference: null,
      type: "corrective",
      severity: "minor",
      category: "procedure",
      actionPlan: "Revisar o procedimento e retreinar a equipe.",
      rootCauseAnalysis: null,
      rootCauseAnalysisMethod: null,
      preventiveMeasures: null,
      ...body,
    }),
  });
}

async function storedDays(id: number) {
  const [row] = await db
    .select({
      detectionDate: correctiveAction.detectionDate,
      dueDate: correctiveAction.dueDate,
    })
    .from(correctiveAction)
    .where(eq(correctiveAction.id, id));
  if (!row) throw new Error("CAPA vanished");
  return {
    detectionDate: row.detectionDate?.toISOString().slice(0, 10) ?? null,
    dueDate: row.dueDate?.toISOString().slice(0, 10) ?? null,
  };
}

async function labIn(orgId: string, timeZone: string) {
  const lab = await seedOrg({ orgId, role: "admin" });
  await db
    .update(organization)
    .set({ timeZone })
    .where(eq(organization.id, orgId));
  loginAs({ userId: lab.userId, organizationId: lab.orgId });
  return lab;
}

async function idOf(res: Response): Promise<number> {
  expect(res.status).toBe(201);
  const body: unknown = await res.json();
  const id =
    typeof body === "object" && body !== null ? Reflect.get(body, "id") : null;
  if (typeof id !== "number") throw new Error("no CAPA id");
  return id;
}

describe("days a person picks", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it.each(ZONES)(
    "REQ-DAY-1/2: in %s the day picked is the day stored",
    async (timeZone) => {
      const lab = await labIn(`lab-day-${ZONES.indexOf(timeZone)}`, timeZone);

      const asDays = await idOf(
        await createCapa({
          responsibleId: lab.userId,
          detectionDate: "2026-10-15",
          dueDate: "2026-11-30",
        }),
      );
      expect(await storedDays(asDays)).toEqual({
        detectionDate: "2026-10-15",
        dueDate: "2026-11-30",
      });

      // An older client: the picker's local midnight as an instant.
      const asInstants = await idOf(
        await createCapa({
          responsibleId: lab.userId,
          detectionDate: startOfLabDay(2026, 10, 15, timeZone).toISOString(),
          dueDate: startOfLabDay(2026, 11, 30, timeZone).toISOString(),
        }),
      );
      expect(await storedDays(asInstants)).toEqual({
        detectionDate: "2026-10-15",
        dueDate: "2026-11-30",
      });
    },
  );

  it.each(ZONES)(
    "REQ-DAY-3: in %s overdue flips at the laboratory's midnight",
    async (timeZone) => {
      const lab = await labIn(`lab-due-${ZONES.indexOf(timeZone)}`, timeZone);
      const today = labToday(new Date(), timeZone);
      const yesterday = addCalendarDays(today, -1, timeZone);

      const dueToday = await idOf(
        await createCapa({
          responsibleId: lab.userId,
          title: "Vence hoje",
          detectionDate: calendarDateKey(yesterday, timeZone),
          dueDate: calendarDateKey(today, timeZone),
        }),
      );
      const dueYesterday = await idOf(
        await createCapa({
          responsibleId: lab.userId,
          title: "Venceu ontem",
          detectionDate: calendarDateKey(yesterday, timeZone),
          dueDate: calendarDateKey(yesterday, timeZone),
        }),
      );

      const res = await capaRouter.request("/?overdue=true");
      expect(res.status).toBe(200);
      const body: unknown = await res.json();
      const data =
        typeof body === "object" && body !== null
          ? Reflect.get(body, "data")
          : null;
      const ids = Array.isArray(data)
        ? data.map((row: unknown) =>
            typeof row === "object" && row !== null
              ? Reflect.get(row, "id")
              : null,
          )
        : [];
      expect(ids).toContain(dueYesterday);
      expect(ids).not.toContain(dueToday);
    },
  );

  it("REQ-DAY-4: migration 0147 keeps the day every São Paulo row named", async () => {
    const lab = await seedOrg({ orgId: "lab-day-mig", role: "admin" });
    // The test database is built from schema.ts (already `date`): put the
    // columns back as the timestamps they were, holding what browsers sent.
    await db.execute(
      sql.raw(
        `ALTER TABLE "corrective_action" ALTER COLUMN "detection_date" TYPE timestamp USING "detection_date"::timestamp, ALTER COLUMN "due_date" TYPE timestamp USING "due_date"::timestamp`,
      ),
    );
    const rows: Array<[string, string, string]> = [
      // [stored instant (UTC wall clock), expected detection day, label]
      ["2026-10-15 03:00:00", "2026-10-15", "picker's local midnight in SP"],
      ["2026-10-15 15:00:00", "2026-10-15", "local noon in SP"],
      ["2026-10-15 00:00:00", "2026-10-15", "a day typed at UTC midnight"],
      ["2026-10-16 02:30:00", "2026-10-15", "23:30 in SP, next day in UTC"],
    ];
    let n = 0;
    for (const [instant] of rows) {
      n += 1;
      await db.execute(sql`
        insert into corrective_action
          (capa_number, organization_id, source, title, description,
           detection_date, due_date, type, severity, category, status, created_by)
        values (${`CAPA-MIG-${n}`}, ${lab.orgId}, 'nc_detection', 'Migração', 'Linha antiga',
           ${instant}::timestamp, ${instant}::timestamp, 'corrective', 'minor',
           'procedure', 'OPEN', ${lab.userId})
      `);
    }

    const statements = readFileSync(MIGRATION, "utf8")
      .split("--> statement-breakpoint")
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    await db.transaction(async (tx) => {
      for (const statement of statements) {
        await tx.execute(sql.raw(statement));
      }
    });

    const converted = await db
      .select({
        number: correctiveAction.capaNumber,
        detectionDate: correctiveAction.detectionDate,
        dueDate: correctiveAction.dueDate,
      })
      .from(correctiveAction)
      .where(eq(correctiveAction.organizationId, lab.orgId))
      .orderBy(correctiveAction.capaNumber);
    expect(
      converted.map((row) => [
        row.detectionDate?.toISOString().slice(0, 10),
        row.dueDate?.toISOString().slice(0, 10),
      ]),
    ).toEqual(rows.map(([, day]) => [day, day]));

    const [type] = await db.execute<{ data_type: string }>(
      sql`select data_type from information_schema.columns where table_name = 'corrective_action' and column_name = 'due_date'`,
    );
    expect(type?.data_type).toBe("date");
  });
});
