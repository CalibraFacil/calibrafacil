import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { organizationSigningCertificate } from "@calibra-facil/db/schema";
import { signingRouter } from "./signing";
import { logout, loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";

async function twoLabs() {
  const a = await seedOrg({ orgId: "org-a", role: "admin" });
  const b = await seedOrg({ orgId: "org-b", role: "admin" });
  return { a, b };
}

beforeEach(async () => {
  await truncateAll();
  logout();
});

async function seedCert(params: {
  organizationId: string;
  unitId: number;
  createdBy: string;
  serialNumber: string;
  isDefault: boolean;
}): Promise<number> {
  const [row] = await db
    .insert(organizationSigningCertificate)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      name: `Certificado ${params.serialNumber}`,
      serialNumber: params.serialNumber,
      issuerCn: "AC Test",
      subjectCn: "LAB",
      subjectIdentifier: {
        scheme: "BR_CPF",
        value: "00000000000",
        country: "BR",
      },
      validFrom: new Date("2026-01-01T00:00:00.000Z"),
      validUntil: new Date("2027-01-01T00:00:00.000Z"),
      encryptedP12: "SENTINEL_P12",
      kekId: "k1",
      encryptedPassword: "SENTINEL_PW",
      passwordIv: "SENTINEL_IV",
      isActive: true,
      isDefault: params.isDefault,
      createdBy: params.createdBy,
    })
    .returning({ id: organizationSigningCertificate.id });
  if (!row) throw new Error("seedCert: insert failed");
  return row.id;
}

async function isDefault(id: number) {
  const [row] = await db
    .select({ isDefault: organizationSigningCertificate.isDefault })
    .from(organizationSigningCertificate)
    .where(and(eq(organizationSigningCertificate.id, id)));
  return row?.isDefault;
}

describe("signing router: default certificate (P2-18e)", () => {
  it("REQ-18E-CERT-1: set-default moves the unit default and leaves lab B's default alone", async () => {
    const { a, b } = await twoLabs();
    const current = await seedCert({
      organizationId: a.orgId,
      unitId: a.unitId,
      createdBy: a.userId,
      serialNumber: "SN-A-1",
      isDefault: true,
    });
    const next = await seedCert({
      organizationId: a.orgId,
      unitId: a.unitId,
      createdBy: a.userId,
      serialNumber: "SN-A-2",
      isDefault: false,
    });
    const foreignDefault = await seedCert({
      organizationId: b.orgId,
      unitId: b.unitId,
      createdBy: b.userId,
      serialNumber: "SN-B-1",
      isDefault: true,
    });
    loginAs({ userId: a.userId, organizationId: a.orgId });
    const headers = { "x-active-unit-id": String(a.unitId) };

    const res = await signingRouter.request(
      `/certificates/${next}/set-default`,
      {
        method: "POST",
        headers,
      },
    );
    expect(res.status).toBe(200);
    expect(await isDefault(next)).toBe(true);
    expect(await isDefault(current)).toBe(false);
    expect(await isDefault(foreignDefault)).toBe(true);

    const refused = await signingRouter.request(
      `/certificates/${foreignDefault}/set-default`,
      { method: "POST", headers },
    );
    expect(refused.status).toBe(404);
    expect(await isDefault(next)).toBe(true);
    expect(await isDefault(foreignDefault)).toBe(true);
  });
});
