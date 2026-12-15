import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  calibrationRequest,
  customer,
  organization,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { loginAs, loginAsPortal } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { withoutDroppedTenantTables } from "@calibra-facil/db/rls-sql";
import { seedOrg, seedPortalContext } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { portalRequestsRouter } from "../../portal/routes/portal-requests";
import { serviceOrdersRouter } from "./service-orders";

const MIGRATION = new URL(
  "../../../../../../packages/db/drizzle/0155_lab_time_zone_followups.sql",
  import.meta.url,
);

const ZONES: Array<[string, string]> = [
  ["America/Sao_Paulo", "2026-03-10"],
  ["America/Montreal", "2026-03-10"],
  ["Asia/Kolkata", "2026-03-10"],
  ["Pacific/Auckland", "2026-03-11"],
];

async function setTimeZone(orgId: string, timeZone: string) {
  await db
    .update(organization)
    .set({ timeZone })
    .where(eq(organization.id, orgId));
}

async function assetTypeId(tag: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({ name: "Balança", slug: `balanca-${tag}`, definition: [] })
    .returning({ id: assetType.id });
  if (!row) throw new Error("asset type");
  return row.id;
}

async function seedAsset(unitId: number, customerId: number, tag: string) {
  const typeId = await assetTypeId(tag);
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId,
        customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${customerId})`,
        assetTypeId: typeId,
        name: "Balança",
        serialNumber: `SN-${tag}`,
        tag,
        status: "ACTIVE",
        metrologyRegime: "INDUSTRIAL",
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("asset");
  return row.id;
}

async function labOrder(orgId: string, timeZone: string) {
  const lab = await seedOrg({ orgId, role: "admin" });
  await setTimeZone(orgId, timeZone);
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: `${orgId}-client`,
      name: "Cliente",
      slug: `${orgId}-client`,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
  const [cust] = await db
    .insert(customer)
    .values({
      name: "Cliente",
      authOrganizationId: `${orgId}-client`,
      labOrganizationId: orgId,
    })
    .returning({ id: customer.id });
  if (!cust) throw new Error("customer");
  const assetId = await seedAsset(lab.unitId, cust.id, `NF-${orgId}`);
  const [order] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrder)
      .values({
        organizationId: orgId,
        unitId: lab.unitId,
        customerId: cust.id,
        assetId,
        openedByUserId: lab.userId,
        serviceOrderNumber: `OS-${orgId}`,
        status: "awaiting_tech_evaluation",
        claimedDefect: "Defeito",
        intakeCondition: "Bom",
        intakeType: "counter",
        deliveryMethod: "carrier",
        priority: "normal",
        totalQuotedCents: 0,
        totalApprovedCents: 0,
        evaluationFeeCents: 0,
        evaluationFeeApplied: false,
        isExternalService: false,
      })
      .returning({ id: serviceOrder.id }),
  );
  if (!order) throw new Error("order");
  loginAs({ userId: lab.userId, organizationId: orgId });
  return order.id;
}

async function patchOrder(orderId: number, body: Record<string, unknown>) {
  const res = await serviceOrdersRouter.request(`/${orderId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(res.status).toBe(200);
  const [row] = await db
    .select({
      issued: serviceOrder.invoiceRemittanceIssuedAt,
      warranty: serviceOrder.warrantyUntil,
    })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, orderId));
  return {
    issued: row?.issued?.toISOString().slice(0, 10) ?? null,
    warranty: row?.warranty?.toISOString().slice(0, 10) ?? null,
  };
}

describe("the remittance NF's issue date is a picked day", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it.each(ZONES)(
    "REQ-NF-DAY-1: in %s an order stores the day picked, and an old client's instant as its day in the lab",
    async (timeZone, instantDay) => {
      const orderId = await labOrder("lab-nf-so", timeZone);
      expect(
        await patchOrder(orderId, {
          invoiceRemittanceIssuedAt: "2026-03-10",
          warrantyUntil: "2026-09-30",
        }),
      ).toEqual({ issued: "2026-03-10", warranty: "2026-09-30" });
      expect(
        await patchOrder(orderId, {
          invoiceRemittanceIssuedAt: "2026-03-10T15:00:00.000Z",
          warrantyUntil: "2026-09-30T15:00:00.000Z",
        }),
      ).toEqual({
        issued: instantDay,
        warranty: instantDay === "2026-03-11" ? "2026-10-01" : "2026-09-30",
      });
      expect(
        await patchOrder(orderId, { carrierName: "Transportadora" }),
      ).toEqual({
        issued: instantDay,
        warranty: instantDay === "2026-03-11" ? "2026-10-01" : "2026-09-30",
      });
    },
  );

  it.each(ZONES)(
    "REQ-NF-DAY-2: in %s a portal request stores the issue day the customer picked",
    async (timeZone, instantDay) => {
      const ctx = await seedPortalContext({
        labOrgId: "lab-nf-portal",
        clientOrgId: "client-nf-portal",
        portalUserId: "portal-user-nf",
      });
      await setTimeZone(ctx.labOrgId, timeZone);
      loginAsPortal({
        userId: ctx.portalUserId,
        organizationId: ctx.clientOrgId,
      });

      const stored: Array<string | null> = [];
      for (const [index, issued] of [
        "2026-03-10",
        "2026-03-10T15:00:00.000Z",
      ].entries()) {
        const assetId = await seedAsset(
          ctx.labUnitId,
          ctx.customerId,
          `NF-P${index}`,
        );
        const res = await portalRequestsRouter.request("/", {
          method: "POST",
          headers: {
            origin: "http://localhost",
            "content-type": "application/json",
          },
          body: JSON.stringify({
            assetIds: [assetId],
            deliveryMethod: "carrier",
            invoiceRemittanceNumber: "123",
            invoiceRemittanceIssuedAt: issued,
          }),
        });
        expect(res.status).toBe(201);
        const created: unknown = await res.json();
        const id =
          typeof created === "object" && created !== null
            ? Reflect.get(created, "id")
            : null;
        if (typeof id !== "number") throw new Error("no request id");
        const [row] = await db
          .select({ issued: calibrationRequest.invoiceRemittanceIssuedAt })
          .from(calibrationRequest)
          .where(eq(calibrationRequest.id, id));
        stored.push(row?.issued?.toISOString().slice(0, 10) ?? null);
      }
      expect(stored).toEqual(["2026-03-10", instantDay]);
    },
  );

  it("REQ-NF-DAY-3: the migration keeps the day every São Paulo row named", async () => {
    const orderId = await labOrder("lab-nf-mig", "America/Sao_Paulo");
    const ctx = await seedPortalContext({
      labOrgId: "lab-nf-mig-portal",
      clientOrgId: "client-nf-mig",
      portalUserId: "portal-user-nf-mig",
    });
    await db.execute(
      sql.raw(
        `ALTER TABLE "service_order" ALTER COLUMN "invoice_remittance_issued_at" TYPE timestamp USING "invoice_remittance_issued_at"::timestamp`,
      ),
    );
    await db.execute(
      sql.raw(
        `ALTER TABLE "calibration_request" ALTER COLUMN "invoice_remittance_issued_at" TYPE timestamptz USING ("invoice_remittance_issued_at"::timestamp AT TIME ZONE 'UTC')`,
      ),
    );
    const rows: Array<[string, string]> = [
      ["2026-03-10 15:00:00", "2026-03-10"],
      ["2026-03-10 03:00:00", "2026-03-10"],
      ["2026-03-10 00:00:00", "2026-03-10"],
      ["2026-03-11 02:30:00", "2026-03-10"],
    ];

    const orderIds: number[] = [];
    const requestIds: number[] = [];
    for (const [index, [instant]] of rows.entries()) {
      const [order] = await withStatusRepair((tx) =>
        tx.execute<{ id: number }>(sql`
          insert into service_order
            (organization_id, unit_id, customer_id, asset_id, opened_by_user_id,
             service_order_number, status, claimed_defect, intake_condition, intake_type,
             delivery_method, priority, total_quoted_cents, total_approved_cents,
             evaluation_fee_cents, evaluation_fee_applied, is_external_service,
             invoice_remittance_issued_at)
          select organization_id, unit_id, customer_id, asset_id, opened_by_user_id,
             ${`OS-MIG-${index}`}, status, claimed_defect, intake_condition, intake_type,
             delivery_method, priority, total_quoted_cents, total_approved_cents,
             evaluation_fee_cents, evaluation_fee_applied, is_external_service,
             ${instant}::timestamp
          from service_order where id = ${orderId}
          returning id
        `),
      );
      if (!order) throw new Error("order");
      orderIds.push(order.id);
      const [request] = await withStatusRepair((tx) =>
        tx.execute<{ id: number }>(sql`
          insert into calibration_request
            (organization_id, unit_id, customer_id, auth_organization_id, submitted_by,
             status, delivery_method, invoice_remittance_issued_at)
          values (${ctx.labOrgId}, ${ctx.labUnitId}, ${ctx.customerId}, ${ctx.clientOrgId},
             ${ctx.portalUserId}, 'PENDING', 'carrier', (${instant}::timestamp AT TIME ZONE 'UTC'))
          returning id
        `),
      );
      if (!request) throw new Error("request");
      requestIds.push(request.id);
    }

    const statements = withoutDroppedTenantTables(
      readFileSync(MIGRATION, "utf8"),
    )
      .split("--> statement-breakpoint")
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    await db.transaction(async (tx) => {
      for (const statement of statements) {
        await tx.execute(sql.raw(statement));
      }
    });

    const orderDays: string[] = [];
    const requestDays: string[] = [];
    for (const id of orderIds) {
      const [order] = await db
        .select({ issued: serviceOrder.invoiceRemittanceIssuedAt })
        .from(serviceOrder)
        .where(eq(serviceOrder.id, id));
      orderDays.push(order?.issued?.toISOString().slice(0, 10) ?? "");
    }
    for (const id of requestIds) {
      const [stored] = await db
        .select({ issued: calibrationRequest.invoiceRemittanceIssuedAt })
        .from(calibrationRequest)
        .where(eq(calibrationRequest.id, id));
      requestDays.push(stored?.issued?.toISOString().slice(0, 10) ?? "");
    }

    expect(orderDays).toEqual(rows.map(([, day]) => day));
    expect(requestDays).toEqual(rows.map(([, day]) => day));
  });
});
