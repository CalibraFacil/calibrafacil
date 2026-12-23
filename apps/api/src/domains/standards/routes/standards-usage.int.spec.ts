import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  calibrationJob,
  jobStandard,
  standardRecall,
} from "@calibra-facil/db/schema";
import { standardsRouter } from "./standards";
import { nonConformancesRouter } from "../../quality/routes/non-conformances";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg, seedStandard } from "../../../../test/integration/seed";
import {
  seedExtraMember,
  seedJobForOrg,
} from "../../../../test/integration/tenant-refs";
import { executableMethodSnapshot } from "../../../../test/integration/executable-method";
import { insertJobs } from "../../../../test/integration/job-fixtures";

vi.mock("../../../lib/background-jobs", () => ({
  enqueueBackgroundJob: vi.fn().mockResolvedValue({ messageId: "test-noop" }),
}));

vi.mock("../../../lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../lib/storage")>();
  return {
    ...actual,
    createR2Client: vi.fn(() => ({ send: vi.fn() })),
    uploadToR2: vi.fn().mockResolvedValue(undefined),
    generatePresignedUrl: vi
      .fn()
      .mockResolvedValue("https://storage.example.test/signed.pdf"),
  };
});

vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../quality/scope-compliance", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../quality/scope-compliance")>();
  return {
    ...actual,
    classifyJobScopeCompliance: vi.fn(async () => ({
      compliance: null,
      enforcementMode: "warn",
    })),
  };
});

const JSON_HEADERS = { "content-type": "application/json" } as const;

type Usage = {
  data: {
    inUse: Array<{
      id: number;
      publicId: string;
      jobId: string;
      status: string;
      assetName: string | null;
      technicianName: string | null;
    }>;
    inUseTotal: number;
    issuedCount: number;
  };
};

function standards(path: string, method: string, body?: unknown) {
  return standardsRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function seedWorld() {
  const a = await seedOrg({ orgId: "org-a", userId: "user-a", role: "admin" });
  await seedExtraMember({ orgId: "org-a", userId: "user-a2", role: "admin" });
  const b = await seedOrg({ orgId: "org-b", userId: "user-b", role: "admin" });
  const standardA = await seedStandard({
    organizationId: a.orgId,
    unitId: a.unitId,
    createdBy: a.userId,
    name: "Massa padrão A",
  });
  const standardB = await seedStandard({
    organizationId: b.orgId,
    unitId: b.unitId,
    createdBy: b.userId,
    name: "Massa padrão B",
  });
  const refsA = await seedJobForOrg({
    orgId: a.orgId,
    unitId: a.unitId,
    createdBy: a.userId,
  });
  const refsB = await seedJobForOrg({
    orgId: b.orgId,
    unitId: b.unitId,
    createdBy: b.userId,
  });
  const [templateA] = await db
    .select({ customerId: calibrationJob.customerId })
    .from(calibrationJob)
    .where(eq(calibrationJob.id, refsA.jobId));
  const [templateB] = await db
    .select({ customerId: calibrationJob.customerId })
    .from(calibrationJob)
    .where(eq(calibrationJob.id, refsB.jobId));
  if (!templateA || !templateB) throw new Error("template jobs missing");
  return {
    a,
    b,
    standardA,
    standardB,
    refsA: { ...refsA, customerId: templateA.customerId },
    refsB: { ...refsB, customerId: templateB.customerId },
  };
}

type World = Awaited<ReturnType<typeof seedWorld>>;

let counter = 0;
async function jobUsing(
  world: World,
  lab: "a" | "b",
  standardId: number,
  status: typeof calibrationJob.$inferInsert.status,
) {
  counter += 1;
  const org = lab === "a" ? world.a : world.b;
  const refs = lab === "a" ? world.refsA : world.refsB;
  const [row] = await insertJobs({
    jobId: `CAL-USAGE-${counter}`,
    organizationId: org.orgId,
    unitId: org.unitId,
    customerId: refs.customerId,
    assetId: refs.assetId,
    serviceId: refs.serviceId,
    createdBy: org.userId,
    technicianId: org.userId,
    submittedBy: status === "REVIEW" ? org.userId : null,
    performedAt: new Date(),
    status,
    methodSnapshot: executableMethodSnapshot(),
    certificateName: "cert",
    ...(status === "APPROVED" || status === "GENERATING_PDF"
      ? { approvedAt: new Date() }
      : {}),
  });
  if (!row) throw new Error("job insert failed");
  await db.insert(jobStandard).values({
    organizationId: org.orgId,
    jobId: row.id,
    standardId,
    usedAt: new Date(),
  });
  return row.id;
}

describe("calibrations using a standard", () => {
  let world: World;

  beforeEach(async () => {
    await truncateAll();
    world = await seedWorld();
    loginAs({ userId: world.a.userId, organizationId: world.a.orgId });
  });

  it("lists the open calibrations that use the standard and counts the certificates it signed", async () => {
    await jobUsing(world, "a", world.standardA, "APPROVED");
    await jobUsing(world, "a", world.standardA, "APPROVED");
    const inProgress = await jobUsing(
      world,
      "a",
      world.standardA,
      "IN_PROGRESS",
    );
    const review = await jobUsing(world, "a", world.standardA, "REVIEW");
    await jobUsing(world, "a", world.standardA, "CANCELED");
    await jobUsing(world, "b", world.standardB, "REVIEW");

    const res = await standards(`/${world.standardA}/usage`, "GET");

    expect(res.status).toBe(200);
    const body: Usage = await res.json();
    expect(body.data.inUse.map((row) => row.id).toSorted()).toEqual(
      [inProgress, review].toSorted(),
    );
    expect(body.data.inUseTotal).toBe(2);
    expect(body.data.issuedCount).toBe(2);
    expect(body.data.inUse[0]).toMatchObject({
      publicId: expect.any(String),
      jobId: expect.stringMatching(/^CAL-USAGE-/),
      assetName: expect.any(String),
    });
  });

  it("another laboratory's standard is a 404", async () => {
    await jobUsing(world, "b", world.standardB, "REVIEW");

    const foreign = await standards(`/${world.standardB}/usage`, "GET");

    expect(foreign.status).toBe(404);
  });

  it("the NC opened by the recall carries the standard as data", async () => {
    const flagged = await standards(`/${world.standardA}`, "PUT", {
      status: "OUT_OF_TOLERANCE",
    });
    expect(flagged.status).toBe(200);
    const [recall] = await db
      .select({ ncId: standardRecall.ncId })
      .from(standardRecall)
      .where(eq(standardRecall.standardId, world.standardA));
    if (!recall) throw new Error("recall missing");

    const res = await nonConformancesRouter.request(`/${recall.ncId}`);

    expect(res.status).toBe(200);
    const nc: {
      standard: {
        id: number;
        publicId: string;
        name: string;
        serialNumber: string;
      } | null;
    } = await res.json();
    expect(nc.standard).toMatchObject({
      id: world.standardA,
      publicId: expect.any(String),
      name: "Massa padrão A",
    });
  });
});
