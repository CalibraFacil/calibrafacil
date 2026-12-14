import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  customer,
  customerAuditLog,
  organization,
  partyIdentifier,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { customersRouter } from "./customers";

const portalService = vi.hoisted(() => ({
  createClientOrganizationAsServiceOwner: vi.fn(),
  createPortalInvitationAsService: vi.fn(async () => ({ id: "inv-1" })),
  cancelPortalInvitationAsService: vi.fn(async () => ({ success: true })),
  removePortalMemberAsService: vi.fn(async () => ({ success: true })),
  enforceClientPortalMembershipBoundary: vi.fn(async () => undefined),
}));
vi.mock("../portal-service-account", () => portalService);

const JSON_HEADERS = { "content-type": "application/json" };

function post(body: unknown) {
  return customersRouter.request("/", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

function put(id: number, body: unknown) {
  return customersRouter.request(`/${id}`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

async function list(query?: string) {
  const res = await customersRouter.request(
    query ? `/?query=${encodeURIComponent(query)}` : "/",
  );
  expect(res.status).toBe(200);
  const body = await res.json();
  return body.data;
}

const GERMAN_CUSTOMER = {
  name: "Muster Messtechnik GmbH",
  country: "DE",
  identifiers: [
    { scheme: "EU_VAT", value: "DE136695976", isPrimary: true },
    { scheme: "DE_HR", value: "HRB 12345" },
  ],
  address: {
    country: "DE",
    street: "Industriestraße",
    number: "5",
    postalCode: "38116",
    city: "Braunschweig",
  },
};

const US_CUSTOMER = {
  name: "Acme Gauges Inc.",
  country: "US",
  identifiers: [{ scheme: "US_EIN", value: "12-3456789" }],
  address: {
    country: "US",
    street: "W Madison St",
    number: "100",
    city: "Chicago",
    subdivision: "US-IL",
    postalCode: "60601",
  },
};

describe("customers: country and identifiers", () => {
  beforeEach(async () => {
    await truncateAll();
    let next = 0;
    portalService.createClientOrganizationAsServiceOwner.mockImplementation(
      async () => {
        next += 1;
        const id = `client-intl-${next}`;
        await withStatusRepair((tx) =>
          tx.insert(organization).values({
            id,
            name: id,
            slug: id,
            type: "CLIENT",
            status: "ACTIVE",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
          }),
        );
        return { id };
      },
    );
  });

  it("creates a German and a US customer and reads them back with country, identifiers and address", async () => {
    const org = await seedOrg({ orgId: "lab-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const german = await post(GERMAN_CUSTOMER);
    expect(german.status).toBe(201);
    const germanBody = await german.json();
    expect(germanBody).toMatchObject({
      country: "DE",
      taxId: "DE136695976",
      address: {
        country: "DE",
        street: "Industriestraße",
        number: "5",
        postalCode: "38116",
        cep: "38116",
        city: "Braunschweig",
      },
      identifiers: [
        expect.objectContaining({
          scheme: "EU_VAT",
          value: "DE136695976",
          isPrimary: true,
          validationState: "valid",
          issuingCountry: "DE",
        }),
        expect.objectContaining({
          scheme: "DE_HR",
          value: "HRB 12345",
          isPrimary: false,
        }),
      ],
    });
    expect(germanBody.address.subdivision).toBeUndefined();

    const us = await post(US_CUSTOMER);
    expect(us.status).toBe(201);
    const usBody = await us.json();

    const readGerman = await customersRouter.request(`/${germanBody.id}`);
    expect(readGerman.status).toBe(200);
    expect(await readGerman.json()).toMatchObject({
      country: "DE",
      identifiers: [
        expect.objectContaining({ scheme: "EU_VAT" }),
        expect.objectContaining({ scheme: "DE_HR" }),
      ],
    });

    const readUs = await customersRouter.request(`/${usBody.id}`);
    expect(await readUs.json()).toMatchObject({
      country: "US",
      taxId: "12-3456789",
      address: {
        subdivision: "US-IL",
        state: "IL",
        postalCode: "60601",
        cep: "60601",
        city: "Chicago",
      },
      identifiers: [
        expect.objectContaining({
          scheme: "US_EIN",
          value: "123456789",
          display: "12-3456789",
          isPrimary: true,
        }),
      ],
    });

    const rows = await list();
    expect(rows.map((row: { country: string }) => row.country).sort()).toEqual([
      "DE",
      "US",
    ]);
    expect(
      rows.every(
        (row: { identifiers: unknown[] }) => row.identifiers.length > 0,
      ),
    ).toBe(true);

    const [audit] = await db
      .select()
      .from(customerAuditLog)
      .where(eq(customerAuditLog.customerId, germanBody.id));
    expect(audit?.changes).toMatchObject({
      identifiers: {
        old: [],
        new: [
          expect.objectContaining({ scheme: "EU_VAT", value: "DE136695976" }),
          expect.objectContaining({ scheme: "DE_HR" }),
        ],
      },
    });
  });

  it("refuses a German VAT number with a wrong check digit", async () => {
    const org = await seedOrg({ orgId: "lab-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await post({
      ...GERMAN_CUSTOMER,
      identifiers: [{ scheme: "EU_VAT", value: "DE136695978" }],
    });
    expect(res.status).toBe(400);
    expect(await db.select().from(customer)).toHaveLength(0);
  });

  it("a Brazilian legacy create with only taxId keeps tax_id and gets a BR_CNPJ identifier and country BR", async () => {
    const org = await seedOrg({ orgId: "lab-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await post({
      name: "Metalúrgica Paulista",
      taxId: "11.222.333/0001-81",
      address: { cep: "01310-100", state: "SP", neighbourhood: "Bela Vista" },
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toMatchObject({
      taxId: "11.222.333/0001-81",
      country: "BR",
      address: {
        cep: "01310-100",
        state: "SP",
        neighbourhood: "Bela Vista",
        postalCode: "01310-100",
        locality: "Bela Vista",
        subdivision: "BR-SP",
        country: "BR",
      },
    });

    const [row] = await db
      .select()
      .from(customer)
      .where(eq(customer.id, body.id));
    expect(row?.taxId).toBe("11.222.333/0001-81");
    const identifiers = await db
      .select()
      .from(partyIdentifier)
      .where(eq(partyIdentifier.customerId, body.id));
    expect(identifiers).toEqual([
      expect.objectContaining({
        organizationId: org.orgId,
        ownerKind: "customer",
        scheme: "BR_CNPJ",
        value: "11222333000181",
        isPrimary: true,
        validationState: "valid",
      }),
    ]);
  });

  it("never guesses a country from a foreign tax ID", async () => {
    const org = await seedOrg({ orgId: "lab-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await post({ name: "Unknown Ltd", taxId: "ABC-123" });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.country).toBeNull();
    expect(body.identifiers).toEqual([
      expect.objectContaining({
        scheme: "UNSPECIFIED",
        validationState: "unchecked",
      }),
    ]);
  });

  it("an update with identifiers rewrites tax_id from the primary and audits the change", async () => {
    const org = await seedOrg({ orgId: "lab-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const created = await (
      await post({ name: "Cliente", taxId: "11.222.333/0001-81" })
    ).json();

    const res = await put(created.id, {
      country: "DE",
      identifiers: [{ scheme: "EU_VAT", value: "DE 136 695 976" }],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      country: "DE",
      taxId: "DE136695976",
      identifiers: [expect.objectContaining({ scheme: "EU_VAT" })],
    });

    const audits = await db
      .select()
      .from(customerAuditLog)
      .where(eq(customerAuditLog.customerId, created.id));
    const update = audits.find((entry) => entry.action === "update");
    expect(update?.changes).toMatchObject({
      taxId: { old: "11.222.333/0001-81", new: "DE136695976" },
      country: { old: "BR", new: "DE" },
      identifiers: {
        old: [expect.objectContaining({ scheme: "BR_CNPJ" })],
        new: [expect.objectContaining({ scheme: "EU_VAT" })],
      },
    });
  });

  it("an old-shape update of taxId keeps the identifier rows in step", async () => {
    const org = await seedOrg({ orgId: "lab-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const created = await (
      await post({ name: "Cliente", taxId: "11.222.333/0001-81" })
    ).json();

    const res = await put(created.id, { taxId: "529.982.247-25" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.taxId).toBe("529.982.247-25");
    expect(body.identifiers).toEqual([
      expect.objectContaining({
        scheme: "BR_CPF",
        value: "52998224725",
        isPrimary: true,
      }),
    ]);
  });

  it("search finds customers by identifier value, by tax_id, and never across laboratories", async () => {
    const a = await seedOrg({ orgId: "lab-a", role: "admin" });
    const b = await seedOrg({
      orgId: "lab-b",
      userId: "user-b",
      role: "admin",
    });

    loginAs({ userId: a.userId, organizationId: a.orgId });
    const german = await post(GERMAN_CUSTOMER);
    expect(german.status).toBe(201);
    const germanId: number = (await german.json()).id;
    expect((await post(US_CUSTOMER)).status).toBe(201);
    expect(
      (await post({ name: "Paulista", taxId: "11.222.333/0001-81" })).status,
    ).toBe(201);

    expect(
      (await list("136695976")).map((row: { name: string }) => row.name),
    ).toEqual(["Muster Messtechnik GmbH"]);
    expect(
      (await list("12-3456789")).map((row: { name: string }) => row.name),
    ).toEqual(["Acme Gauges Inc."]);
    expect(
      (await list("11222333000181")).map((row: { name: string }) => row.name),
    ).toEqual(["Paulista"]);
    expect(
      (await list("11.222.333")).map((row: { name: string }) => row.name),
    ).toEqual(["Paulista"]);

    loginAs({ userId: b.userId, organizationId: b.orgId });
    expect(await list()).toEqual([]);
    expect(await list("136695976")).toEqual([]);
    const other = await customersRouter.request(`/${germanId}`);
    expect([400, 404]).toContain(other.status);
    expect(
      await db
        .select()
        .from(partyIdentifier)
        .where(eq(partyIdentifier.organizationId, b.orgId)),
    ).toEqual([]);
  });
});
