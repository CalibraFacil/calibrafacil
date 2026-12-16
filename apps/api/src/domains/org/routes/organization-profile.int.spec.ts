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
      subdivision: "BR-SP",
      technicalManagerName: "Maria Responsável",
    });
    expect(body).not.toHaveProperty("cnpj");
    expect(body).not.toHaveProperty("permissionariaAuthorizationNumber");
    expect(body).not.toHaveProperty("accreditationNumber");

    const row = await profileOf(org.orgId);
    expect(row).toMatchObject({
      street: "Rua das Flores",
      subdivision: "BR-SP",
      email: "contato@lab.test",
    });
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
      fields: expect.arrayContaining(["street", "identifiers"]),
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
      ]),
    });
  });

  it("REQ-P01-PROF-1: an owner can write the profile too", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "owner" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await patch({ technicalManagerTitle: "Gerente técnica" });
    expect(res.status).toBe(200);
    expect((await profileOf(org.orgId)).technicalManagerTitle).toBe(
      "Gerente técnica",
    );
  });

  it("REQ-P01-PROF-2: absent fields stay, null and the empty string clear", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    expect((await patch(CLAIM)).status).toBe(200);

    const res = await patch({
      technicalManagerTitle: null,
      phone: "",
      website: "  https://lab.test  ",
    });
    expect(res.status).toBe(200);

    const row = await profileOf(org.orgId);
    expect(row.technicalManagerTitle).toBeNull();
    expect(row.phone).toBeNull();
    expect(row.website).toBe("https://lab.test");
    expect(row.technicalManagerName).toBe("Maria Responsável");
    expect(row.street).toBe("Rua das Flores");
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
          street: "Rua B",
          identifiers: [{ scheme: "BR_CNPJ", value: CNPJ }],
        });
        return `${role}:${res.status}`;
      },
    );
    expect(statuses).toEqual(["technician:403", "operator:403", "member:403"]);

    const row = await profileOf(org.orgId);
    expect(row.street).toBeNull();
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
    expect(rowA.street).toBe("Rua das Flores");
    expect(await labCnpjOf(b.orgId)).toBeNull();
    const rowB = await profileOf(b.orgId);
    expect(rowB).toMatchObject({
      slug: "org-b",
      street: null,
    });
  });

  it("REQ-P01-PROF-6: an invalid CNPJ, email or website is a 400 and writes nothing", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const refusals = await inSequence(
      [
        { identifiers: [{ scheme: "BR_CNPJ", value: "11.222.333/0001-82" }] },
        { email: "contato" },
        { website: "javascript:alert(1)" },
      ],
      async (bad) => (await patch(bad)).status,
    );
    expect(refusals).toEqual([400, 400, 400]);

    const row = await profileOf(org.orgId);
    expect(await labCnpjOf(org.orgId)).toBeNull();
    expect(row.email).toBeNull();
    expect(row.website).toBeNull();
  });

  it("REQ-P01-PROF-5: an invalid time zone, subdivision or flag is a 400 and writes nothing; unauthenticated is 401", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const refusals = await inSequence(
      [
        { timeZone: "Not/AZone" },
        { subdivision: "BR-SP-TOO-LONG-CODE" },
        { confirmCountry: "yes" },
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
});
