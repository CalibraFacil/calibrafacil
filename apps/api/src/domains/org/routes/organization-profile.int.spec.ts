import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  organization,
  organizationEventLog,
  partyIdentifier,
} from "@calibra-facil/db/schema";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { inSequence } from "../../../../test/integration/in-sequence";
import { seedExtraMember } from "../../../../test/integration/tenant-refs";
import { organizationProfileRouter } from "./organization-profile";

const JSON_HEADERS = { "content-type": "application/json" } as const;

function patch(body: unknown) {
  return organizationProfileRouter.request("/profile", {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

async function profileOf(orgId: string) {
  const [row] = await db
    .select()
    .from(organization)
    .where(eq(organization.id, orgId));
  if (!row) throw new Error(`organization ${orgId} vanished`);
  return row;
}

async function labCnpjOf(orgId: string) {
  const [row] = await db
    .select({ value: partyIdentifier.value })
    .from(partyIdentifier)
    .where(
      and(
        eq(partyIdentifier.organizationId, orgId),
        eq(partyIdentifier.ownerKind, "organization"),
        eq(partyIdentifier.scheme, "BR_CNPJ"),
      ),
    );
  return row?.value ?? null;
}

const CNPJ = "11222333000181";

const CLAIM = {
  identifiers: [{ scheme: "BR_CNPJ", value: "11.222.333/0001-81" }],
  accreditationNumber: "0123",
  accreditationBody: "Cgcre",
  accreditationActive: true,
  accreditationValidFrom: "2026-01-01T03:00:00.000Z",
  accreditationValidUntil: "2030-12-31T23:59:59.999Z",
  street: "Rua das Flores",
  city: "São Paulo",
  subdivision: "BR-SP",
  phone: "11999990000",
  email: "contato@lab.test",
  technicalManagerName: "Maria Responsável",
  technicalManagerTitle: "Gerente técnica",
};

describe("organizationProfileRouter (PATCH /profile)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-P01-PROF-1: an admin writes the profile; the row, the response and the audit event agree", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch(CLAIM);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      identifiers: [
        expect.objectContaining({
          scheme: "BR_CNPJ",
          value: CNPJ,
          display: "11.222.333/0001-81",
          isPrimary: true,
        }),
      ],
      accreditationNumber: "0123",
      accreditationBody: "Cgcre",
      accreditationActive: true,
      accreditationValidFrom: "2026-01-01T00:00:00.000Z",
      subdivision: "BR-SP",
      technicalManagerName: "Maria Responsável",
    });
    expect(body).not.toHaveProperty("cnpj");
    expect(body).not.toHaveProperty("permissionariaAuthorizationNumber");

    const row = await profileOf(org.orgId);
    expect(row).toMatchObject({
      accreditationNumber: "0123",
      accreditationBody: "Cgcre",
      accreditationActive: true,
      street: "Rua das Flores",
      subdivision: "BR-SP",
      email: "contato@lab.test",
    });
    expect(row.accreditationValidFrom?.toISOString().slice(0, 10)).toBe(
      "2026-01-01",
    );
    expect(await labCnpjOf(org.orgId)).toBe(CNPJ);

    const events = await db
      .select()
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, org.orgId));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      action: "organization.profile.updated",
      entityType: "organization",
      entityId: org.orgId,
      actorUserId: org.userId,
      actorMemberId: org.memberId,
    });
    expect(events[0]?.details).toMatchObject({
      fields: expect.arrayContaining(["accreditationActive", "identifiers"]),
      claims: expect.arrayContaining([
        {
          field: "identifiers",
          from: [],
          to: [
            {
              scheme: "BR_CNPJ",
              value: CNPJ,
              isPrimary: true,
              validationState: "valid",
            },
          ],
        },
        { field: "accreditationActive", from: false, to: true },
        { field: "accreditationNumber", from: null, to: "0123" },
      ]),
    });
  });

  it("REQ-P01-PROF-1: an owner can write the profile too", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "owner" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch({ accreditationBody: "Cgcre" });
    expect(res.status).toBe(200);
    expect((await profileOf(org.orgId)).accreditationBody).toBe("Cgcre");
  });

  it("REQ-P01-PROF-2: absent fields stay, null and the empty string clear", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect((await patch(CLAIM)).status).toBe(200);

    const res = await patch({
      accreditationBody: null,
      accreditationValidUntil: "",
      website: "  https://lab.test  ",
    });
    expect(res.status).toBe(200);

    const row = await profileOf(org.orgId);
    expect(row.accreditationBody).toBeNull();
    expect(row.accreditationValidUntil).toBeNull();
    expect(row.website).toBe("https://lab.test");
    expect(row.accreditationNumber).toBe("0123");
    expect(row.accreditationActive).toBe(true);
    expect(await labCnpjOf(org.orgId)).toBe(CNPJ);

    const events = await db.select().from(organizationEventLog);
    const before = events.length;
    expect((await patch({})).status).toBe(200);
    expect((await db.select().from(organizationEventLog)).length).toBe(before);
  });

  it("REQ-P01-PROF-3: technician, operator and member are refused and the row is unchanged", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const statuses = await inSequence(
      ["technician", "operator", "member"] as const,
      async (role) => {
        const extra = await seedExtraMember({
          orgId: org.orgId,
          userId: `user-${role}`,
          role,
        });
        loginAs({ userId: extra.userId, organizationId: org.orgId });
        const res = await patch({
          accreditationActive: true,
          identifiers: [{ scheme: "BR_CNPJ", value: CNPJ }],
        });
        return `${role}:${res.status}`;
      },
    );
    expect(statuses).toEqual(["technician:403", "operator:403", "member:403"]);

    const row = await profileOf(org.orgId);
    expect(row.accreditationActive).toBe(false);
    expect(await labCnpjOf(org.orgId)).toBeNull();
    expect(await db.select().from(organizationEventLog)).toHaveLength(0);
  });

  it("REQ-P01-PROF-4: only the caller's laboratory changes, and id and slug in the body are ignored", async () => {
    const a = await seedOrg({ orgId: "org-a", role: "admin" });
    const b = await seedOrg({ orgId: "org-b", role: "admin" });
    loginAs({ userId: a.userId, organizationId: a.orgId });

    const res = await patch({
      ...CLAIM,
      id: b.orgId,
      organizationId: b.orgId,
      slug: "tomada",
    });
    expect(res.status).toBe(200);

    const rowA = await profileOf(a.orgId);
    expect(rowA.slug).toBe("org-a");
    expect(rowA.accreditationActive).toBe(true);
    expect(await labCnpjOf(b.orgId)).toBeNull();
    const rowB = await profileOf(b.orgId);
    expect(rowB).toMatchObject({
      slug: "org-b",
      accreditationActive: false,
      accreditationNumber: null,
    });
  });

  it("REQ-P01-PROF-6: an invalid CNPJ, email, website or a vigência that ends before it starts is a 400, also against the stored bound", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const refusals = await inSequence(
      [
        { identifiers: [{ scheme: "BR_CNPJ", value: "11.222.333/0001-82" }] },
        { email: "contato" },
        { website: "javascript:alert(1)" },
        {
          accreditationValidFrom: "2027-01-01T00:00:00.000Z",
          accreditationValidUntil: "2026-01-01T00:00:00.000Z",
        },
      ],
      async (bad) => (await patch(bad)).status,
    );
    expect(refusals).toEqual([400, 400, 400, 400]);

    expect(
      (await patch({ accreditationValidUntil: "2026-06-30T00:00:00.000Z" }))
        .status,
    ).toBe(200);
    const merged = await patch({
      accreditationValidFrom: "2027-01-01T00:00:00.000Z",
    });
    expect(merged.status).toBe(400);
    expect((await merged.json()).code).toBe("invalid_request");
    const row = await profileOf(org.orgId);
    expect(row.accreditationValidFrom).toBeNull();
    expect(await labCnpjOf(org.orgId)).toBeNull();
    expect(row.email).toBeNull();
  });

  it("REQ-P01-PROF-5: an invalid date or subdivision is a 400 and writes nothing; unauthenticated is 401", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const refusals = await inSequence(
      [
        { accreditationValidFrom: "not-a-date" },
        { subdivision: "BR-SP-TOO-LONG-CODE" },
        { accreditationActive: "yes" },
      ],
      async (bad) =>
        (
          await patch({
            identifiers: [{ scheme: "BR_CNPJ", value: CNPJ }],
            ...bad,
          })
        ).status,
    );
    expect(refusals).toEqual([400, 400, 400]);
    expect(await labCnpjOf(org.orgId)).toBeNull();

    logout();
    expect((await patch({ city: "Curitiba" })).status).toBe(401);
  });

  it("REQ-P01-PROF-6 [HIGH RISK]: an A2LA laboratory stores 7486.01 as typed, and the body is on the compliance claim", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch({
      accreditationBodyCode: "a2la",
      accreditationNumber: " 7486.01 ",
      accreditationActive: true,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      accreditationBodyCode: "a2la",
      accreditationNumber: "7486.01",
    });
    const row = await profileOf(org.orgId);
    expect(row.accreditationBodyCode).toBe("a2la");
    expect(row.accreditationNumber).toBe("7486.01");

    const [event] = await db
      .select()
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, org.orgId));
    expect(event?.details).toMatchObject({
      claims: expect.arrayContaining([
        { field: "accreditationBodyCode", from: null, to: "a2la" },
        { field: "accreditationNumber", from: null, to: "7486.01" },
      ]),
    });
  });

  it("REQ-P01-PROF-6: an unknown body or a number with markup is a 400 and writes nothing", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const refusals = await inSequence(
      [
        { accreditationBodyCode: "inmetro" },
        { accreditationBodyCode: "A2LA" },
        { accreditationNumber: "<b>7486</b>" },
        { accreditationNumber: "1".repeat(65) },
      ],
      async (bad) => (await patch({ street: "Rua A", ...bad })).status,
    );
    expect(refusals).toEqual([400, 400, 400, 400]);
    const row = await profileOf(org.orgId);
    expect(row.street).toBeNull();
    expect(row.accreditationBodyCode).toBeNull();
    expect(row.accreditationNumber).toBeNull();
  });
});
