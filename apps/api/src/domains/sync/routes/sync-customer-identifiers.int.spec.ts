import { beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@calibra-facil/db";
import { customer, partyIdentifier } from "@calibra-facil/db/schema";
import {
  syncBootstrapPageResponseSchema,
  syncPullResponseSchema,
} from "@calibra-facil/contracts";
import { PartyIdentifierSchema } from "@calibra-facil/schemas";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";
import { executeRows } from "../../../lib/db";
import { syncRouter } from "./";

const ORG = "org-sync-ids";

type Org = Awaited<ReturnType<typeof seedOrg>>;

const customerPayloadSchema = z.object({
  id: z.number(),
  country: z.string().nullable(),
  identifiers: z.array(PartyIdentifierSchema),
});

function headers(org: Org) {
  return {
    "content-type": "application/json",
    "x-active-unit-id": String(org.unitId),
  };
}

async function bootstrap(org: Org) {
  loginAs({ userId: org.userId, organizationId: org.orgId });
  const response = await syncRouter.request("/bootstrap", {
    method: "POST",
    headers: headers(org),
    body: JSON.stringify({ protocolVersion: 3 }),
  });
  expect(response.status).toBe(200);
  return syncBootstrapPageResponseSchema.parse(await response.json());
}

async function waitUntilServable(organizationId: string) {
  for (let attempt = 0; attempt < 600; attempt += 1) {
    const rows = executeRows(
      // eslint-disable-next-line no-await-in-loop
      await db.execute(sql`
        SELECT coalesce(
          (SELECT xid FROM sync_change_log WHERE organization_id = ${organizationId}
           ORDER BY xid DESC LIMIT 1) < pg_snapshot_xmin(pg_current_snapshot()),
          true) AS ready`),
      z.object({ ready: z.boolean() }),
    );
    if (rows[0]?.ready) return;
    // eslint-disable-next-line no-await-in-loop
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("the change log did not become servable");
}

async function pull(org: Org, cursor: string) {
  await waitUntilServable(org.orgId);
  loginAs({ userId: org.userId, organizationId: org.orgId });
  const query = new URLSearchParams({ protocolVersion: "3", cursor });
  const response = await syncRouter.request(`/pull?${query.toString()}`, {
    headers: headers(org),
  });
  expect(response.status).toBe(200);
  return syncPullResponseSchema.parse(await response.json());
}

async function addIdentifier(
  organizationId: string,
  customerId: number,
  values: {
    scheme: string;
    value: string;
    display: string;
    isPrimary: boolean;
  },
) {
  const [row] = await db
    .insert(partyIdentifier)
    .values({
      organizationId,
      ownerKind: "customer",
      customerId,
      issuingCountry: "FR",
      validationState: "valid",
      ...values,
    })
    .returning({ id: partyIdentifier.id });
  if (!row) throw new Error("identifier not inserted");
  return row.id;
}

describe("sync: customer country and identifiers", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("the bootstrap sends each customer's country and identifiers, primary first, and none of another customer's", async () => {
    const org = await seedOrg({ orgId: ORG, role: "admin" });
    const french = await seedCustomer({
      labOrganizationId: org.orgId,
      name: "Métrologie Lyon",
    });
    const brazilian = await seedCustomer({
      labOrganizationId: org.orgId,
      name: "Balanças Sul",
      taxId: "12345678000195",
    });
    await db
      .update(customer)
      .set({ country: "FR" })
      .where(eq(customer.id, french));
    const vatId = await addIdentifier(org.orgId, french, {
      scheme: "EU_VAT",
      value: "FR44732829320",
      display: "FR 44 732829320",
      isPrimary: false,
    });
    const siretId = await addIdentifier(org.orgId, french, {
      scheme: "FR_SIRET",
      value: "73282932000074",
      display: "732 829 320 00074",
      isPrimary: true,
    });

    const page = await bootstrap(org);
    const customers = page.customers.map((row) =>
      customerPayloadSchema.parse(row),
    );
    const frenchRow = customers.find((row) => row.id === french);
    expect(frenchRow?.country).toBe("FR");
    expect(frenchRow?.identifiers.map((identifier) => identifier.id)).toEqual([
      siretId,
      vatId,
    ]);
    expect(frenchRow?.identifiers[0]).toMatchObject({
      scheme: "FR_SIRET",
      value: "73282932000074",
      display: "732 829 320 00074",
      issuingCountry: "FR",
      isPrimary: true,
      validationState: "valid",
    });
    expect(customers.find((row) => row.id === brazilian)).toMatchObject({
      country: null,
      identifiers: [
        expect.objectContaining({ scheme: "BR_CNPJ", value: "12345678000195" }),
      ],
    });
    expect(
      page.customers.every(
        (row) => typeof row === "object" && row !== null && !("taxId" in row),
      ),
    ).toBe(true);
  });

  it("a pull reads the customer's identifiers as they are when it is served, not as they were when the row changed", async () => {
    const org = await seedOrg({ orgId: ORG, role: "admin" });
    const start = (await bootstrap(org)).syncCursor;
    const id = await seedCustomer({
      labOrganizationId: org.orgId,
      name: "Métrologie Lyon",
    });
    await addIdentifier(org.orgId, id, {
      scheme: "FR_SIRET",
      value: "73282932000074",
      display: "732 829 320 00074",
      isPrimary: true,
    });
    await db
      .update(customer)
      .set({ country: "FR" })
      .where(eq(customer.id, id));

    const body = await pull(org, start);
    const events = body.events.filter(
      (event) => event.entityType === "customer",
    );
    expect(events).toHaveLength(1);
    expect(customerPayloadSchema.parse(events[0]?.payload)).toMatchObject({
      id,
      country: "FR",
      identifiers: [
        expect.objectContaining({ scheme: "FR_SIRET", isPrimary: true }),
      ],
    });
  });
});
