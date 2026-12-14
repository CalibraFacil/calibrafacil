import { beforeEach, describe, expect, it, vi } from "vitest";
import { organizationMediaRouter } from "./organization-media";
import { db } from "@calibra-facil/db";
import { organization } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";

vi.mock("../../../lib/storage", () => ({
  createR2Client: () => ({}),
  uploadToR2: () => Promise.resolve(),
  deleteFromR2: () => Promise.resolve(),
  generatePresignedUrl: () => Promise.resolve("https://r2.test/signed"),
  resolveBucketName: () => "media-test",
  resolveReadBucketName: () => Promise.resolve("media-test"),
}));

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function pngBytes(length: number) {
  const bytes = new Uint8Array(Math.max(length, PNG_SIGNATURE.length));
  bytes.set(PNG_SIGNATURE);
  return bytes;
}

function makeLogoFormData(contentType = "image/png", bytes = 64): FormData {
  const form = new FormData();
  const file = new File([pngBytes(bytes)], "logo.png", {
    type: contentType,
  });
  form.append("logo", file);
  return form;
}

const unitHeader = (unitId: number): Record<string, string> => ({
  "x-active-unit-id": String(unitId),
});

async function readLogo(orgId: string): Promise<string | null> {
  const [row] = await db
    .select({ logo: organization.logo })
    .from(organization)
    .where(eq(organization.id, orgId))
    .limit(1);
  return row?.logo ?? null;
}

async function setLogo(orgId: string, value: string | null): Promise<void> {
  await db
    .update(organization)
    .set({ logo: value })
    .where(eq(organization.id, orgId));
}

describe("organizationMediaRouter -- real DB + real RBAC middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-OM-001: org-A admin upload + delete never reads or affects org-B's logo (organizationId is the sole discriminator)", async () => {
    const orgA = await seedOrg({ orgId: "org-om-001a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-om-001b", role: "admin" });

    const ORG_B_LOGO = "https://orgB.example/secret-logo.png";
    await setLogo(orgB.orgId, ORG_B_LOGO);

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const uploadRes = await organizationMediaRouter.request("/logo", {
      method: "POST",
      headers: unitHeader(orgA.unitId),
      body: makeLogoFormData(),
    });
    expect(uploadRes.status).toBe(200);

    const uploadBody = await uploadRes.json();
    expect(typeof uploadBody.logoUrl).toBe("string");
    expect(uploadBody.logoUrl).not.toBe(ORG_B_LOGO);

    const orgALogoAfterUpload = await readLogo(orgA.orgId);
    expect(orgALogoAfterUpload).toBe(uploadBody.logoUrl);
    expect(orgALogoAfterUpload).not.toBe(ORG_B_LOGO);
    expect(await readLogo(orgB.orgId)).toBe(ORG_B_LOGO);

    const deleteRes = await organizationMediaRouter.request("/logo", {
      method: "DELETE",
      headers: unitHeader(orgA.unitId),
    });
    expect(deleteRes.status).toBe(200);
    const deleteBody = await deleteRes.json();
    expect(deleteBody.logoUrl).toBeNull();

    expect(await readLogo(orgA.orgId)).toBeNull();
    expect(await readLogo(orgB.orgId)).toBe(ORG_B_LOGO);
  });

  it("REQ-OM-002: member & operator (no organization:update) -> 403 on upload & delete; admin -> 200 + persisted", async () => {
    const memberOrg = await seedOrg({ orgId: "org-om-002m", role: "member" });
    loginAs({ userId: memberOrg.userId, organizationId: memberOrg.orgId });

    const memberUpload = await organizationMediaRouter.request("/logo", {
      method: "POST",
      headers: unitHeader(memberOrg.unitId),
      body: makeLogoFormData(),
    });
    expect(memberUpload.status).toBe(403);

    const memberDelete = await organizationMediaRouter.request("/logo", {
      method: "DELETE",
      headers: unitHeader(memberOrg.unitId),
    });
    expect(memberDelete.status).toBe(403);

    expect(await readLogo(memberOrg.orgId)).toBeNull();

    const opOrg = await seedOrg({ orgId: "org-om-002o", role: "operator" });
    loginAs({ userId: opOrg.userId, organizationId: opOrg.orgId });

    const opUpload = await organizationMediaRouter.request("/logo", {
      method: "POST",
      headers: unitHeader(opOrg.unitId),
      body: makeLogoFormData(),
    });
    expect(opUpload.status).toBe(403);
    expect(await readLogo(opOrg.orgId)).toBeNull();

    const adminOrg = await seedOrg({ orgId: "org-om-002a", role: "admin" });
    loginAs({ userId: adminOrg.userId, organizationId: adminOrg.orgId });

    const adminUpload = await organizationMediaRouter.request("/logo", {
      method: "POST",
      headers: unitHeader(adminOrg.unitId),
      body: makeLogoFormData(),
    });
    expect(adminUpload.status).toBe(200);
    const adminBody = await adminUpload.json();
    expect(typeof adminBody.logoUrl).toBe("string");
    expect(await readLogo(adminOrg.orgId)).toBe(adminBody.logoUrl);
  });

  it("REQ-OM-005 (roadmap 2 D3): an SVG, even declared as image/png, is refused and nothing is stored", async () => {
    const org = await seedOrg({ orgId: "org-om-005", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const form = new FormData();
    form.append(
      "logo",
      new File(
        [
          '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
        ],
        "logo.png",
        { type: "image/png" },
      ),
    );

    const res = await organizationMediaRouter.request("/logo", {
      method: "POST",
      headers: unitHeader(org.unitId),
      body: form,
    });

    expect(res.status).toBe(400);
    const [row] = await db
      .select({ logo: organization.logo })
      .from(organization)
      .where(eq(organization.id, org.orgId));
    expect(row?.logo ?? null).toBeNull();
  });

  it("REQ-OM-003: POST /logo without authentication -> 401", async () => {
    logout();
    const res = await organizationMediaRouter.request("/logo", {
      method: "POST",
      body: makeLogoFormData(),
    });
    expect(res.status).toBe(401);
  });

  it("REQ-OM-004: admin upload -> read-back -> delete round-trip persists then clears the org-scoped logo", async () => {
    const org = await seedOrg({ orgId: "org-om-004", role: "owner" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    await setLogo(
      org.orgId,
      "http://localhost/api/organization-media/logo/" +
        Buffer.from("organization-logos/old/key", "utf8").toString("base64url"),
    );

    const uploadRes = await organizationMediaRouter.request("/logo", {
      method: "POST",
      headers: unitHeader(org.unitId),
      body: makeLogoFormData("image/webp"),
    });
    expect(uploadRes.status).toBe(200);
    const uploadBody = await uploadRes.json();
    expect(typeof uploadBody.logoUrl).toBe("string");
    expect(uploadBody.logoUrl).toContain("/api/organization-media/logo/");

    const persisted = await readLogo(org.orgId);
    expect(persisted).toBe(uploadBody.logoUrl);

    const deleteRes = await organizationMediaRouter.request("/logo", {
      method: "DELETE",
      headers: unitHeader(org.unitId),
    });
    expect(deleteRes.status).toBe(200);
    expect((await deleteRes.json()).logoUrl).toBeNull();
    expect(await readLogo(org.orgId)).toBeNull();
  });
});
