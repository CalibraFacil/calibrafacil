/**
 * lab-currency.int.spec.ts: the laboratory's currency (GitHub discussion #416),
 * against real Postgres, every request as `calibra_app` under row-level
 * security.
 *
 *   REQ-CUR-010  GET /api/finance/currency answers BRL for a laboratory that
 *                never chose, to any member.
 *   REQ-CUR-011  Only an owner or admin changes it; an invalid code is refused;
 *                the change is audited with its before and after.
 *   REQ-CUR-012  [HIGH RISK] A service, material, agreement (and its terms) and
 *                service order created after the change take the new currency;
 *                the ones created before keep theirs (nothing is converted).
 *   REQ-CUR-013  Migration 0148 is idempotent on a database that holds rows:
 *                they read BRL, and the CHECK refuses a non-ISO code.
 */
import { readFileSync } from "node:fs";

import { beforeEach, describe, expect, it } from "vitest";
import { financeEndpoints } from "@calibra-facil/contracts";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  commercialAgreementServiceTerm,
  material,
  organization,
  organizationEventLog,
  service,
  serviceOrder,
} from "@calibra-facil/db/schema";
import { and, eq, sql } from "drizzle-orm";

import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedCustomer,
  seedOrg,
  seedService,
} from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { withOrg } from "../../../lib/org-context";
import { materialsRouter } from "../../catalog/routes/materials";
import { servicesRouter } from "../../catalog/routes/services";
import { createInitialServiceOrderRecords } from "../../service-orders/service-order-workflow";
import { financeRouter } from "./index";

const JSON_HEADERS = { "content-type": "application/json" };

async function readCurrency() {
  const res = await financeRouter.request("/currency", {
    headers: JSON_HEADERS,
  });
  const body: unknown = await res.json();
  expect(res.status, JSON.stringify(body)).toBe(200);
  return financeEndpoints.getLabCurrency.response.parse(body);
}

function putCurrency(currency: string) {
  return financeRouter.request("/currency", {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ currency }),
  });
}

async function seedAsset(orgId: string, unitId: number, customerId: number) {
  const [type] = await db
    .insert(assetType)
    .values({ name: "Balança", slug: `balanca-${orgId}`, definition: [] })
    .returning({ id: assetType.id });
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId,
        customerId,
        labOrganizationId: orgId,
        assetTypeId: type!.id,
        name: "Balança 30 kg",
        serialNumber: "SN-CUR-1",
        tag: "TAG-CUR-1",
        status: "ACTIVE",
        metrologyRegime: "INDUSTRIAL",
      })
      .returning({ id: asset.id }),
  );
  return row!.id;
}

describe("the laboratory currency setting", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-CUR-010: a laboratory that never chose reads BRL, for any member", async () => {
    const lab = await seedOrg({ orgId: "org-cur-read", role: "technician" });
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    expect(await readCurrency()).toEqual({
      currency: "BRL",
      erpSupported: true,
    });
  });

  it("REQ-CUR-011: only an owner or admin changes it, to a valid ISO code, and the change is audited", async () => {
    const technician = await seedOrg({
      orgId: "org-cur-tech",
      role: "technician",
    });
    loginAs({ userId: technician.userId, organizationId: technician.orgId });
    expect((await putCurrency("CAD")).status).toBe(403);

    const admin = await seedOrg({ orgId: "org-cur-admin", role: "admin" });
    loginAs({ userId: admin.userId, organizationId: admin.orgId });
    expect((await putCurrency("XYZ")).status).toBe(400);
    expect((await putCurrency("R$")).status).toBe(400);

    const saved = await putCurrency("cad");
    const body: unknown = await saved.json();
    expect(saved.status, JSON.stringify(body)).toBe(200);
    expect(financeEndpoints.updateLabCurrency.response.parse(body)).toEqual({
      currency: "CAD",
      erpSupported: false,
    });
    expect(await readCurrency()).toEqual({
      currency: "CAD",
      erpSupported: false,
    });

    const events = await db
      .select({
        action: organizationEventLog.action,
        details: organizationEventLog.details,
      })
      .from(organizationEventLog)
      .where(
        and(
          eq(organizationEventLog.organizationId, admin.orgId),
          eq(organizationEventLog.action, "organization.currency.updated"),
        ),
      );
    expect(events).toEqual([
      {
        action: "organization.currency.updated",
        details: { from: "BRL", to: "CAD" },
      },
    ]);

    // The technician's laboratory was never touched.
    const [other] = await db
      .select({ currency: organization.currency })
      .from(organization)
      .where(eq(organization.id, technician.orgId));
    expect(other?.currency).toBe("BRL");
  });

  it("REQ-CUR-012 [HIGH RISK]: records created after the change take the new currency; those created before keep theirs", async () => {
    const lab = await seedOrg({ orgId: "org-cur-new", role: "admin" });
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const headers = {
      ...JSON_HEADERS,
      "x-active-unit-id": String(lab.unitId),
    };
    const customerId = await seedCustomer({
      labOrganizationId: lab.orgId,
      name: "Cliente Montreal",
    });
    const before = await seedService({
      organizationId: lab.orgId,
      unitId: lab.unitId,
      name: "Calibração antiga",
    });
    const materialBefore = await materialsRouter.request("/", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Célula antiga", unitPriceCents: 10_000 }),
    });
    expect(materialBefore.status).toBe(201);
    const oldMaterial: { id: number; currency: string } =
      await materialBefore.json();
    expect(oldMaterial.currency).toBe("BRL");

    expect((await putCurrency("CAD")).status).toBe(200);

    // A new service without a currency takes the laboratory's.
    const createdService = await servicesRouter.request("/", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Calibração nova", price: 15_000 }),
    });
    expect(createdService.status).toBe(201);
    const newService: { id: number; currency: string } =
      await createdService.json();
    expect(newService.currency).toBe("CAD");

    // A service that names its currency keeps it.
    const named = await servicesRouter.request("/", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Serviço em euros", currency: "eur" }),
    });
    const namedBody: { currency: string } = await named.json();
    expect(namedBody.currency).toBe("EUR");

    const createdMaterial = await materialsRouter.request("/", {
      method: "POST",
      headers,
      body: JSON.stringify({ name: "Célula nova", unitPriceCents: 12_000 }),
    });
    expect(createdMaterial.status).toBe(201);
    const newMaterial: { currency: string } = await createdMaterial.json();
    expect(newMaterial.currency).toBe("CAD");

    const contract = await financeRouter.request("/contracts", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        customerId,
        title: "Contrato Montreal",
        effectiveFrom: "2026-01-01T00:00:00.000Z",
        serviceTerms: [{ serviceId: newService.id, priceCents: 14_000 }],
      }),
    });
    const contractBody: { data: { id: number } } = await contract.json();
    expect(contract.status, JSON.stringify(contractBody)).toBe(201);
    const detail = await financeRouter.request(
      `/contracts/${contractBody.data.id}`,
      { headers: JSON_HEADERS },
    );
    const detailBody: { data: { currency: string } } = await detail.json();
    expect(detailBody.data.currency).toBe("CAD");
    const terms = await db
      .select({ currency: commercialAgreementServiceTerm.currency })
      .from(commercialAgreementServiceTerm)
      .where(
        eq(commercialAgreementServiceTerm.agreementId, contractBody.data.id),
      );
    expect(terms.map((term) => term.currency)).toEqual(["CAD"]);

    const assetId = await seedAsset(lab.orgId, lab.unitId, customerId);
    const order = await withOrg(
      lab.orgId,
      { userId: lab.userId, ipAddress: null },
      async (ctx) =>
        createInitialServiceOrderRecords(
          {
            assetId,
            customerId,
            organizationId: lab.orgId,
            unitId: lab.unitId,
            userId: lab.userId,
            values: {
              claimedDefect: "Não estabiliza",
              intakeCondition: "Bom estado",
              intakeType: "counter",
              deliveryMethod: "pickup_at_lab",
              priority: "normal",
            },
          },
          ctx.o,
        ),
    );
    const [orderRow] = await db
      .select({ currency: serviceOrder.currency })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, order.id));
    expect(orderRow?.currency).toBe("CAD");

    // What existed before the change is untouched, amounts included.
    const [oldService] = await db
      .select({ currency: service.currency })
      .from(service)
      .where(eq(service.id, before));
    expect(oldService?.currency).toBe("BRL");
    const [oldMaterialRow] = await db
      .select({
        currency: material.currency,
        unitPriceCents: material.unitPriceCents,
      })
      .from(material)
      .where(eq(material.id, oldMaterial.id));
    expect(oldMaterialRow).toEqual({ currency: "BRL", unitPriceCents: 10_000 });

    // Editing the old service does not move it into the new currency.
    const edited = await servicesRouter.request(`/${before}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ tat: 3 }),
    });
    expect(edited.status).toBe(200);
    const editedBody: { currency: string } = await edited.json();
    expect(editedBody.currency).toBe("BRL");
  });

  it("REQ-CUR-013: migration 0148 runs again on a database with rows, which keep BRL; the CHECK refuses a non-ISO code", async () => {
    const lab = await seedOrg({ orgId: "org-cur-migration", role: "admin" });
    await db.insert(material).values({
      organizationId: lab.orgId,
      unitId: lab.unitId,
      name: "Peça legada",
      unit: "un",
      unitPriceCents: 5_000,
    });

    const migration = readFileSync(
      new URL(
        "../../../../../../packages/db/drizzle/0148_lab_currency.sql",
        import.meta.url,
      ),
      "utf8",
    );
    await db.transaction(async (tx) => {
      for (const statement of migration.split("--> statement-breakpoint")) {
        // oxlint-disable-next-line no-await-in-loop -- the migration's statements run in order, as the migrator runs them
        if (statement.trim()) await tx.execute(sql.raw(statement));
      }
    });

    const [labRow] = await db
      .select({ currency: organization.currency })
      .from(organization)
      .where(eq(organization.id, lab.orgId));
    expect(labRow?.currency).toBe("BRL");
    const [materialRow] = await db
      .select({ currency: material.currency })
      .from(material)
      .where(eq(material.organizationId, lab.orgId));
    expect(materialRow?.currency).toBe("BRL");

    await expect(
      db
        .update(organization)
        .set({ currency: "cad" })
        .where(eq(organization.id, lab.orgId)),
    ).rejects.toThrow();
  });
});
