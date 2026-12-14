import { beforeEach, describe, expect, it, vi } from "vitest";
import { signaturesRouter } from "./signatures";
import { db } from "@calibra-facil/db";
import { memberVisualSignature, member, user } from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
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

function makePngBuffer(width: number, height: number): Buffer {
  const buf = Buffer.alloc(25);
  buf[0] = 0x89;
  buf[1] = 0x50;
  buf[2] = 0x4e;
  buf[3] = 0x47;
  buf[4] = 0x0d;
  buf[5] = 0x0a;
  buf[6] = 0x1a;
  buf[7] = 0x0a;
  buf[8] = 0x00;
  buf[9] = 0x00;
  buf[10] = 0x00;
  buf[11] = 0x0d;
  buf[12] = 0x49;
  buf[13] = 0x48;
  buf[14] = 0x44;
  buf[15] = 0x52;
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function makePngFormData(buf: Buffer, contentType = "image/png"): FormData {
  const form = new FormData();
  const file = new File([buf], "sig.png", { type: contentType });
  form.append("signature", file);
  return form;
}

async function seedExtraMember(params: {
  orgId: string;
  userId: string;
  role?: "owner" | "admin" | "technician" | "operator" | "member";
}): Promise<string> {
  const memberId = `member-${params.orgId}-${params.userId}`;
  const now = new Date("2026-01-01T00:00:00.000Z");
  await db.insert(user).values({
    id: params.userId,
    name: `Extra User ${params.userId}`,
    email: `${params.userId}@lab.test`,
  });
  await db.insert(member).values({
    id: memberId,
    organizationId: params.orgId,
    userId: params.userId,
    role: params.role ?? "technician",
    createdAt: now,
  });
  return memberId;
}

async function seedSignature(params: {
  memberId: string;
  organizationId: string;
  width?: number;
  height?: number;
}): Promise<void> {
  await db.insert(memberVisualSignature).values({
    memberId: params.memberId,
    organizationId: params.organizationId,
    r2Key: `signatures/${params.organizationId}/${params.memberId}.png`,
    contentType: "image/png",
    width: params.width ?? 200,
    height: params.height ?? 100,
    fileSize: 1024,
  });
}

const unitHeader = (unitId: number): Record<string, string> => ({
  "x-active-unit-id": String(unitId),
});

describe("signaturesRouter -- real DB + real RBAC middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-VSIG-001: POST /my-signature as owner -> 200 and persists exactly one memberVisualSignature row scoped to (member, org) with correct dimensions", async () => {
    const org = await seedOrg({ orgId: "org-vsig-001", role: "owner" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const pngBuf = makePngBuffer(200, 100);
    const form = makePngFormData(pngBuf);

    const res = await signaturesRouter.request("/my-signature", {
      method: "POST",
      headers: unitHeader(org.unitId),
      body: form,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("message");
    expect(body.dimensions).toEqual({ width: 200, height: 100 });

    const rows = await db
      .select()
      .from(memberVisualSignature)
      .where(
        and(
          eq(memberVisualSignature.memberId, org.memberId),
          eq(memberVisualSignature.organizationId, org.orgId),
        ),
      );

    expect(rows).toHaveLength(1);
    const row = rows[0];
    if (!row) throw new Error("REQ-VSIG-001: expected persisted row");
    expect(row.memberId).toBe(org.memberId);
    expect(row.organizationId).toBe(org.orgId);
    expect(row.width).toBe(200);
    expect(row.height).toBe(100);
  });

  it("REQ-VSIG-002: GET /member/:memberId for a memberId belonging to org B -> 404 when called by org A admin; no cross-tenant signature data returned", async () => {
    const orgA = await seedOrg({ orgId: "org-vsig-002a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-vsig-002b", role: "admin" });

    await seedSignature({
      memberId: orgB.memberId,
      organizationId: orgB.orgId,
      width: 300,
      height: 150,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await signaturesRouter.request(`/member/${orgB.memberId}`, {
      headers: unitHeader(orgA.unitId),
    });

    expect(res.status).toBe(404);

    const body = await res.json();
    expect(body).not.toHaveProperty("url");
    const raw = JSON.stringify(body);
    expect(raw).not.toContain('"hasSignature":true');
    expect(raw).not.toContain("https://r2.test/signed");
  });

  it("REQ-VSIG-003: GET /member/:memberId -- technician (no calibration:approve) -> 403; same-org admin -> 200 proving the 403 is the RBAC gate", async () => {
    const orgAdmin = await seedOrg({ orgId: "org-vsig-003", role: "admin" });

    const techUserId = "user-vsig-003-tech";
    const techMemberId = await seedExtraMember({
      orgId: orgAdmin.orgId,
      userId: techUserId,
      role: "technician",
    });

    await seedSignature({
      memberId: orgAdmin.memberId,
      organizationId: orgAdmin.orgId,
      width: 400,
      height: 200,
    });

    loginAs({ userId: techUserId, organizationId: orgAdmin.orgId });
    const techRes = await signaturesRouter.request(
      `/member/${orgAdmin.memberId}`,
      { headers: unitHeader(orgAdmin.unitId) },
    );
    expect(techRes.status).toBe(403);

    loginAs({ userId: orgAdmin.userId, organizationId: orgAdmin.orgId });
    const adminRes = await signaturesRouter.request(
      `/member/${orgAdmin.memberId}`,
      { headers: unitHeader(orgAdmin.unitId) },
    );
    expect(adminRes.status).toBe(200);
    const adminBody = await adminRes.json();
    expect(adminBody.hasSignature).toBe(true);
    expect(adminBody.url).toBe("https://r2.test/signed");

    expect(techMemberId).toBeDefined();
  });

  it("REQ-VSIG-004: POST /my-signature with content-type text/plain -> 400 and no memberVisualSignature row persisted", async () => {
    const org = await seedOrg({ orgId: "org-vsig-004", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const badBuf = Buffer.from("not a png at all");
    const form = makePngFormData(badBuf, "text/plain");

    const res = await signaturesRouter.request("/my-signature", {
      method: "POST",
      headers: unitHeader(org.unitId),
      body: form,
    });

    expect(res.status).toBe(400);

    const rows = await db
      .select({ id: memberVisualSignature.id })
      .from(memberVisualSignature)
      .where(
        and(
          eq(memberVisualSignature.memberId, org.memberId),
          eq(memberVisualSignature.organizationId, org.orgId),
        ),
      );
    expect(rows).toHaveLength(0);
  });

  it("REQ-VSIG-004b: POST /my-signature with correct content-type but bad PNG magic -> 400 and no memberVisualSignature row persisted", async () => {
    const org = await seedOrg({ orgId: "org-vsig-004b", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const badMagic = Buffer.from("NOTPNG this is junk 1234567890");
    const form = makePngFormData(badMagic, "image/png");

    const res = await signaturesRouter.request("/my-signature", {
      method: "POST",
      headers: unitHeader(org.unitId),
      body: form,
    });

    expect(res.status).toBe(400);

    const rows = await db
      .select({ id: memberVisualSignature.id })
      .from(memberVisualSignature)
      .where(
        and(
          eq(memberVisualSignature.memberId, org.memberId),
          eq(memberVisualSignature.organizationId, org.orgId),
        ),
      );
    expect(rows).toHaveLength(0);
  });

  const KB = 1024;
  const padded = (width: number, height: number, bytes: number) =>
    Buffer.concat([
      makePngBuffer(width, height),
      Buffer.alloc(Math.max(0, bytes - 25)),
    ]);

  it.each([
    ["exactly 500KB", 200, 100, 500 * KB, 200],
    ["501KB", 200, 100, 501 * KB, 400],
    ["the minimum 100x50", 100, 50, KB, 200],
    ["width 99", 99, 50, KB, 400],
    ["height 49", 100, 49, KB, 400],
    ["the maximum 800x400", 800, 400, KB, 200],
    ["width 801", 801, 400, KB, 400],
    ["height 401", 800, 401, KB, 400],
  ])(
    "REQ-VSIG-004c: POST /my-signature with %s is accepted or refused by the limits",
    async (_label, width, height, bytes, expected) => {
      const org = await seedOrg({ orgId: "org-vsig-004c", role: "admin" });
      loginAs({ userId: org.userId, organizationId: org.orgId });

      const res = await signaturesRouter.request("/my-signature", {
        method: "POST",
        headers: unitHeader(org.unitId),
        body: makePngFormData(padded(width, height, bytes)),
      });

      expect(res.status).toBe(expected);
      const rows = await db
        .select({
          width: memberVisualSignature.width,
          height: memberVisualSignature.height,
        })
        .from(memberVisualSignature)
        .where(eq(memberVisualSignature.memberId, org.memberId));
      expect(rows).toEqual(expected === 200 ? [{ width, height }] : []);
    },
  );

  it("REQ-VSIG-005: GET /my-signature without authentication -> 401 (requireLabAuth fires before handler)", async () => {
    logout();
    const res = await signaturesRouter.request("/my-signature");
    expect(res.status).toBe(401);
  });
});
