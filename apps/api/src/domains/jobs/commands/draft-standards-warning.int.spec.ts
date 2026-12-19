import {
  CURRENT_DESKTOP_BUILD,
  desktopLocationSnapshot,
} from "../../../../test/integration/desktop-build";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  asset,
  calibrationJob,
  jobAuditLog,
  jobStandard,
  organizationUnit,
  referenceStandard,
  type JobStatus,
} from "@calibra-facil/db/schema";
import {
  addCalendarDays,
  calendarDateKey,
  labToday,
} from "@calibra-facil/shared";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedApiKey, seedOrg } from "../../../../test/integration/seed";
import { seedJobForOrg } from "../../../../test/integration/tenant-refs";
import {
  executableMethodSnapshot,
  executablePoints,
} from "../../../../test/integration/executable-method";
import { jobRow } from "../../../../test/integration/job-cas";
import { jobsRouter } from "../routes/jobs";
import { publicApiRouter } from "../../public-api/routes/public-api";
import { syncRouter } from "../../sync/routes";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

vi.mock("../../../lib/background-jobs", () => ({
  enqueueBackgroundJob: vi.fn().mockResolvedValue({ messageId: "test-noop" }),
}));

vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}));

const JSON_HEADERS = { "content-type": "application/json" };
const ORG = "org-p111";
const TECHNICIAN = "user-p111-tech";
const LOCATION = { type: "lab", addressText: "Laboratório" } as const;
const FIRST_READING = {
  indication: "10",
  reference: "9",
  ...executablePoints(),
};
const SECOND_READING = {
  indication: "11",
  reference: "9",
  ...executablePoints(),
};

async function seedWorld(status: JobStatus = "IN_PROGRESS") {
  const org = await seedOrg({ orgId: ORG, userId: TECHNICIAN, role: "admin" });
  const { jobId, assetId } = await seedJobForOrg({
    orgId: ORG,
    unitId: org.unitId,
    createdBy: TECHNICIAN,
  });
  await db
    .update(calibrationJob)
    .set({
      status,
      methodSnapshot: executableMethodSnapshot(),
      technicianId: TECHNICIAN,
    })
    .where(eq(calibrationJob.id, jobId));
  const { rawKey } = await seedApiKey({
    organizationId: ORG,
    createdBy: TECHNICIAN,
    scopes: ["jobs:write"],
  });
  const [row] = await db
    .select({ assetTypeId: asset.assetTypeId })
    .from(asset)
    .where(eq(asset.id, assetId));
  return { org, jobId, assetTypeId: row?.assetTypeId ?? 0, rawKey };
}

type World = Awaited<ReturnType<typeof seedWorld>>;

let standardSequence = 0;
async function addStandard(
  world: World,
  options: {
    name?: string;
    validThrough?: Date;
    status?: (typeof referenceStandard.$inferInsert)["status"];
  } = {},
) {
  standardSequence += 1;
  const [standard] = await withStatusRepair((tx) =>
    tx
      .insert(referenceStandard)
      .values({
        organizationId: ORG,
        unitId: world.org.unitId,
        createdBy: TECHNICIAN,
        name: options.name ?? `Massa Padrão ${standardSequence}`,
        kind: "generic_scalar",
        serialNumber: `SN-STD-P111-${standardSequence}`,
        certificateNumber: `CERT-P111-${standardSequence}`,
        calibrationDate: new Date("2025-01-10T15:00:00.000Z"),
        nextCalibrationDate:
          options.validThrough ?? addCalendarDays(labToday(), 90),
        coverageFactor: 2,
        distribution: "normal",
        status: options.status ?? "ACTIVE",
        referenceValue: 1,
        uncertainty: 0.01,
      } satisfies typeof referenceStandard.$inferInsert)
      .returning({
        id: referenceStandard.id,
        name: referenceStandard.name,
      }),
  );
  if (!standard) throw new Error("addStandard failed");
  return standard;
}

type Standard = Awaited<ReturnType<typeof addStandard>>;

const STALE = {
  inactive: {
    reason: "standard_inactive",
    apply: (standard: Standard) =>
      db
        .update(referenceStandard)
        .set({ status: "INACTIVE" })
        .where(eq(referenceStandard.id, standard.id)),
  },
  deleted: {
    reason: "standard_deleted",
    apply: (standard: Standard) =>
      db
        .update(referenceStandard)
        .set({ deletedAt: new Date() })
        .where(eq(referenceStandard.id, standard.id)),
  },
  expired: {
    reason: "standard_expired",
    apply: (standard: Standard) =>
      db
        .update(referenceStandard)
        .set({ nextCalibrationDate: addCalendarDays(labToday(), -3) })
        .where(eq(referenceStandard.id, standard.id)),
  },
} as const;

const UNREACHABLE = {
  "out of the unit scope": async (world: World, standard: Standard) => {
    const [unit] = await withStatusRepair((tx) =>
      tx
        .insert(organizationUnit)
        .values({ organizationId: ORG, name: "Outra unidade", slug: "outra" })
        .returning({ id: organizationUnit.id }),
    );
    if (!unit) throw new Error("unit not created");
    await db
      .update(referenceStandard)
      .set({ unitId: unit.id })
      .where(eq(referenceStandard.id, standard.id));
    return world;
  },
  "gone from the standards table": async (world: World, standard: Standard) => {
    await db.delete(jobStandard).where(eq(jobStandard.standardId, standard.id));
    await db
      .delete(referenceStandard)
      .where(eq(referenceStandard.id, standard.id));
    return world;
  },
} as const;

const DESKTOP_REFUSAL = {
  standard_expired: "STANDARD_EXPIRED",
  standard_inactive: "STANDARD_NOT_ACTIVE",
  standard_deleted: "STANDARD_SCOPE_MISMATCH",
} as const;

type Outcome = {
  status: number;
  code?: string;
  warnings?: unknown;
};

type EntryPoint = {
  name: "cloud route" | "public API";
  save(world: World, call: SaveCall): Promise<Outcome>;
  submit(world: World, standardIds?: number[]): Promise<Outcome>;
};

type SaveCall = { standardIds?: number[]; data?: Record<string, unknown> };

let sequence = 0;
function nextKey() {
  sequence += 1;
  return `p111-${sequence}`;
}

const cloud: EntryPoint = {
  name: "cloud route",
  async save(world, call) {
    loginAs({ userId: TECHNICIAN, organizationId: ORG });
    const res = await jobsRouter.request(`/${world.jobId}/execute`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        data: call.data ?? FIRST_READING,
        selectedStandardIds: call.standardIds,
      }),
    });
    const body: { code?: string; warnings?: unknown } = await res.json();
    return { status: res.status, code: body.code, warnings: body.warnings };
  },
  async submit(world, standardIds) {
    loginAs({ userId: TECHNICIAN, organizationId: ORG });
    const res = await jobsRouter.request(`/${world.jobId}/submit`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        data: FIRST_READING,
        selectedStandardIds: standardIds,
        calibrationLocation: LOCATION,
      }),
    });
    const body: { code?: string } = await res.json();
    return { status: res.status, code: body.code };
  },
};

const publicApi: EntryPoint = {
  name: "public API",
  async save(world, call) {
    const res = await publicApiRouter.request(`/jobs/${world.jobId}/results`, {
      method: "POST",
      headers: {
        ...JSON_HEADERS,
        "x-api-key": world.rawKey,
        "idempotency-key": nextKey(),
      },
      body: JSON.stringify({
        data: call.data ?? FIRST_READING,
        selectedStandardIds: call.standardIds,
      }),
    });
    const body: { error?: { code?: string }; warnings?: unknown } =
      await res.json();
    return {
      status: res.status,
      code: body.error?.code,
      warnings: body.warnings,
    };
  },
  async submit(world, standardIds) {
    const res = await publicApiRouter.request(`/jobs/${world.jobId}/submit`, {
      method: "POST",
      headers: {
        ...JSON_HEADERS,
        "x-api-key": world.rawKey,
        "idempotency-key": nextKey(),
      },
      body: JSON.stringify({
        data: FIRST_READING,
        selectedStandardIds: standardIds,
        calibrationLocation: LOCATION,
      }),
    });
    const body: { error?: { code?: string } } = await res.json();
    return { status: res.status, code: body.error?.code };
  },
};

function warningFor(
  reason: string,
  standards: Array<Pick<Standard, "id" | "name">>,
) {
  return {
    code: "standard_no_longer_valid",
    reason,
    standardIds: standards.map((standard) => standard.id),
    standardNames: standards.map((standard) => standard.name),
  };
}

async function auditCount(jobId: number) {
  const rows = await db
    .select({ id: jobAuditLog.id })
    .from(jobAuditLog)
    .where(eq(jobAuditLog.jobId, jobId));
  return rows.length;
}

describe.each([cloud, publicApi])(
  "a draft save with a standard that went stale [$name]",
  (entry) => {
    beforeEach(async () => {
      await truncateAll();
    });

    it.each(Object.entries(STALE))(
      "REQ-P111-2 [HIGH RISK]: a standard already in the saved snapshot that became %s is accepted with a warning; the readings are saved and the snapshot entry is kept",
      async (_name, stale) => {
        const world = await seedWorld();
        const standard = await addStandard(world);
        expect(
          await entry.save(world, { standardIds: [standard.id] }),
        ).toMatchObject({ status: 200 });
        const savedSnapshot = (
          (await jobRow(world.jobId)).standardsSnapshot ?? []
        ).map((entryOfJob) => ({
          ...entryOfJob,
          calibratedBy: "SENTINEL-FROZEN-ENTRY",
          certificateNumber: "SENTINEL-CERT",
        }));
        await db
          .update(calibrationJob)
          .set({ standardsSnapshot: savedSnapshot })
          .where(eq(calibrationJob.id, world.jobId));
        await stale.apply(standard);

        const outcome = await entry.save(world, {
          standardIds: [standard.id],
          data: SECOND_READING,
        });

        expect(outcome.status).toBe(200);
        expect(outcome.warnings).toEqual([
          warningFor(stale.reason, [standard]),
        ]);
        const after = await jobRow(world.jobId);
        expect(after.data).toMatchObject({ indication: "11" });
        expect(after.standardsSnapshot).toEqual(savedSnapshot);
        expect(after.standardsSnapshot?.[0]?.calibratedBy).toBe(
          "SENTINEL-FROZEN-ENTRY",
        );
        expect(after.status).toBe("IN_PROGRESS");
      },
    );

    it("REQ-P111-2: a save that names no standards leaves the saved snapshot alone and still succeeds", async () => {
      const world = await seedWorld();
      const standard = await addStandard(world);
      await entry.save(world, { standardIds: [standard.id] });
      await STALE.expired.apply(standard);

      const outcome = await entry.save(world, { data: SECOND_READING });

      expect(outcome.status).toBe(200);
      expect(outcome.warnings).toEqual([]);
      expect((await jobRow(world.jobId)).data).toMatchObject({
        indication: "11",
      });
    });

    it("REQ-P111-2: valid standards give an empty warning list", async () => {
      const world = await seedWorld();
      const standard = await addStandard(world);

      const outcome = await entry.save(world, { standardIds: [standard.id] });

      expect(outcome.status).toBe(200);
      expect(outcome.warnings).toEqual([]);
    });

    it("REQ-P111-2: each stale standard is reported with its reason", async () => {
      const world = await seedWorld();
      const first = await addStandard(world, { name: "Massa A" });
      const second = await addStandard(world, { name: "Massa B" });
      await entry.save(world, { standardIds: [first.id, second.id] });
      await STALE.inactive.apply(first);
      await STALE.expired.apply(second);

      const outcome = await entry.save(world, {
        standardIds: [first.id, second.id],
        data: SECOND_READING,
      });

      expect(outcome.status).toBe(200);
      expect(outcome.warnings).toEqual([
        warningFor("standard_inactive", [first]),
        warningFor("standard_expired", [second]),
      ]);
    });

    it.each(Object.entries(STALE))(
      "REQ-P111-1 [HIGH RISK]: a save that ADDS a standard that is %s is still refused with the existing code, even while a saved one is stale; nothing is written",
      async (_name, stale) => {
        const world = await seedWorld();
        const kept = await addStandard(world);
        await entry.save(world, { standardIds: [kept.id] });
        await STALE.expired.apply(kept);
        expect(
          await entry.save(world, { standardIds: [kept.id] }),
        ).toMatchObject({ status: 200 });
        const before = await jobRow(world.jobId);
        const auditBefore = await auditCount(world.jobId);
        const added = await addStandard(world);
        await stale.apply(added);

        const outcome = await entry.save(world, {
          standardIds: [kept.id, added.id],
          data: SECOND_READING,
        });

        expect(outcome.code).toBe(stale.reason);
        expect(outcome.status).toBeGreaterThanOrEqual(400);
        expect(await jobRow(world.jobId)).toEqual(before);
        expect(await auditCount(world.jobId)).toBe(auditBefore);
      },
    );

    it("REQ-P111-1 [HIGH RISK]: swapping the saved standard for an invalid one is refused", async () => {
      const world = await seedWorld();
      const saved = await addStandard(world);
      await entry.save(world, { standardIds: [saved.id] });
      await STALE.inactive.apply(saved);
      expect(
        await entry.save(world, { standardIds: [saved.id] }),
      ).toMatchObject({ status: 200 });
      const replacement = await addStandard(world, {
        validThrough: addCalendarDays(labToday(), -1),
      });

      const outcome = await entry.save(world, {
        standardIds: [replacement.id],
      });

      expect(outcome.code).toBe("standard_expired");
    });

    it("REQ-P111-1: swapping the stale standard for a valid one is accepted and clears the warning", async () => {
      const world = await seedWorld();
      const saved = await addStandard(world);
      await entry.save(world, { standardIds: [saved.id] });
      await STALE.expired.apply(saved);
      const replacement = await addStandard(world);

      const outcome = await entry.save(world, {
        standardIds: [replacement.id],
      });

      expect(outcome.status).toBe(200);
      expect(outcome.warnings).toEqual([]);
      expect(
        (await jobRow(world.jobId)).standardsSnapshot?.map((s) => s.id),
      ).toEqual([replacement.id]);
    });

    it.each(Object.entries(STALE))(
      "REQ-P111-1 [HIGH RISK]: a standard removed in one save and re-added in a later one after it became %s is refused, not carried; nothing is written",
      async (_name, stale) => {
        const world = await seedWorld();
        const standard = await addStandard(world);
        expect(
          await entry.save(world, { standardIds: [standard.id] }),
        ).toMatchObject({ status: 200 });
        expect(await entry.save(world, { standardIds: [] })).toMatchObject({
          status: 200,
        });
        expect(
          (await jobRow(world.jobId)).standardsSnapshot ?? null,
        ).toBeNull();
        await stale.apply(standard);
        const before = await jobRow(world.jobId);
        const auditBefore = await auditCount(world.jobId);

        const outcome = await entry.save(world, {
          standardIds: [standard.id],
          data: SECOND_READING,
        });

        expect(outcome.code).toBe(stale.reason);
        expect(outcome.status).toBeGreaterThanOrEqual(400);
        expect(await jobRow(world.jobId)).toEqual(before);
        expect(await auditCount(world.jobId)).toBe(auditBefore);
      },
    );

    it.each(Object.entries(UNREACHABLE))(
      "REQ-P111-1 [HIGH RISK]: a saved standard that is %s stays refused (standard_not_found); nothing is written",
      async (_name, makeUnreachable) => {
        const world = await seedWorld();
        const standard = await addStandard(world);
        expect(
          await entry.save(world, { standardIds: [standard.id] }),
        ).toMatchObject({ status: 200 });
        await makeUnreachable(world, standard);
        const before = await jobRow(world.jobId);
        const auditBefore = await auditCount(world.jobId);

        const outcome = await entry.save(world, {
          standardIds: [standard.id],
          data: SECOND_READING,
        });

        expect(outcome.code).toBe("standard_not_found");
        expect(outcome.status).toBeGreaterThanOrEqual(400);
        expect(await jobRow(world.jobId)).toEqual(before);
        expect(await auditCount(world.jobId)).toBe(auditBefore);
      },
    );

    it.each(Object.entries(STALE))(
      "REQ-P111-3 [HIGH RISK]: the submit still refuses a saved standard that became %s, with or without naming it again; the job is unchanged",
      async (_name, stale) => {
        const world = await seedWorld();
        const standard = await addStandard(world);
        await entry.save(world, { standardIds: [standard.id] });
        await stale.apply(standard);
        expect(
          await entry.save(world, {
            standardIds: [standard.id],
            data: SECOND_READING,
          }),
        ).toMatchObject({ status: 200 });
        const before = await jobRow(world.jobId);
        const auditBefore = await auditCount(world.jobId);

        for (const named of [undefined, [standard.id]]) {
          const outcome = await entry.submit(world, named);
          expect(outcome.code).toBe(stale.reason);
          expect(outcome.status).toBeGreaterThanOrEqual(400);
        }

        expect(await jobRow(world.jobId)).toEqual(before);
        expect(await auditCount(world.jobId)).toBe(auditBefore);
      },
    );
  },
);

describe("the warning is part of the saved job's audit trail (REQ-P111-2)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-P111-2: the audit row of a save with a stale standard names it", async () => {
    const world = await seedWorld();
    const standard = await addStandard(world);
    await cloud.save(world, { standardIds: [standard.id] });
    await STALE.inactive.apply(standard);
    await cloud.save(world, { standardIds: [standard.id] });

    const rows = await db
      .select({ changes: jobAuditLog.changes })
      .from(jobAuditLog)
      .where(eq(jobAuditLog.jobId, world.jobId));
    expect(rows.map((row) => row.changes)).toContainEqual(
      expect.objectContaining({
        standardsWarnings: [warningFor("standard_inactive", [standard])],
      }),
    );
  });
});

describe("desktop sync apply of a draft save (REQ-P111-1, REQ-P111-2, REQ-P111-3)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  function frozenEntry(
    standard: Pick<Standard, "id" | "name">,
    validThrough: Date,
  ) {
    return {
      id: standard.id,
      name: standard.name,
      certificateNumber: `CERT-${standard.id}`,
      calibrationDate: "2025-01-10T00:00:00.000Z",
      nextCalibrationDate: `${calendarDateKey(validThrough)}T00:00:00.000Z`,
      uncertainty: 0.01,
      uncertaintyUnit: "g",
      coverageFactor: 2,
      distribution: "normal",
      drift: null,
      certifiedValues: null,
    };
  }

  async function push(
    world: World,
    operation: "save_local_execution" | "submit_local_execution",
    standards: Array<ReturnType<typeof frozenEntry>>,
  ) {
    const submit = operation === "submit_local_execution";
    const eventId = nextKey();
    loginAs({ userId: TECHNICIAN, organizationId: ORG });
    const res = await syncRouter.request("/push", {
      method: "POST",
      headers: {
        ...JSON_HEADERS,
        "x-active-unit-id": String(world.org.unitId),
      },
      body: JSON.stringify({
        deviceId: "device-p111",
        clientBatchId: `batch-${eventId}`,
        baseCursor: null,
        ...CURRENT_DESKTOP_BUILD,
        events: [
          {
            eventId,
            entityType: "calibration_job",
            entityId: "local-job-p111",
            operation,
            payload: {
              remoteId: world.jobId,
              status: submit ? "REVIEW" : "IN_PROGRESS",
              data: SECOND_READING,
              results: null,
              standardsSnapshot: standards,
              ...(submit
                ? {
                    calibrationLocationSnapshot:
                      desktopLocationSnapshot(TECHNICIAN),
                  }
                : {}),
            },
            occurredAt: new Date().toISOString(),
            actorUserId: TECHNICIAN,
            organizationId: ORG,
            unitId: world.org.unitId,
            idempotencyKey: `idem-${eventId}`,
            localVersion: 0,
          },
        ],
      }),
    });
    expect(res.status).toBe(200);
    const body: {
      accepted: Array<{ eventId: string }>;
      rejected: Array<{ code: string }>;
    } = await res.json();
    return {
      accepted: body.accepted.length === 1,
      code: body.rejected[0]?.code,
    };
  }

  it("REQ-P111-2 [HIGH RISK]: a desktop draft that carries a standard of the cloud's saved snapshot that went stale is applied, and the cloud's own saved entry is kept verbatim", async () => {
    const world = await seedWorld();
    const standard = await addStandard(world);
    await cloud.save(world, { standardIds: [standard.id] });
    const savedSnapshot = (
      (await jobRow(world.jobId)).standardsSnapshot ?? []
    ).map((entry) => ({ ...entry, calibratedBy: "SENTINEL-FROZEN-ENTRY" }));
    await db
      .update(calibrationJob)
      .set({ standardsSnapshot: savedSnapshot })
      .where(eq(calibrationJob.id, world.jobId));
    await STALE.expired.apply(standard);

    const outcome = await push(world, "save_local_execution", [
      {
        ...frozenEntry(standard, addCalendarDays(labToday(), 90)),
        name: "Forjado pelo cliente",
      },
    ]);

    expect(outcome).toEqual({ accepted: true, code: undefined });
    const after = await jobRow(world.jobId);
    expect(after.data).toMatchObject({ indication: "11" });
    expect(after.standardsSnapshot).toEqual(savedSnapshot);
  });

  it.each(Object.entries(STALE))(
    "REQ-P111-2 [HIGH RISK]: a desktop draft whose standard was picked offline and became %s before the first sync is applied; the stored entry comes from the cloud's own record, never from the desktop's content",
    async (_name, stale) => {
      const world = await seedWorld();
      const standard = await addStandard(world, { name: "Massa da nuvem" });
      await stale.apply(standard);
      const [cloudRow] = await db
        .select()
        .from(referenceStandard)
        .where(eq(referenceStandard.id, standard.id));
      expect((await jobRow(world.jobId)).standardsSnapshot ?? null).toBeNull();

      const outcome = await push(world, "save_local_execution", [
        {
          ...frozenEntry(standard, addCalendarDays(labToday(), 90)),
          name: "Forjado pelo cliente",
          certificateNumber: "CERT-FORJADO",
          uncertainty: 999,
        },
      ]);

      expect(outcome).toEqual({ accepted: true, code: undefined });
      const after = await jobRow(world.jobId);
      expect(after.data).toMatchObject({ indication: "11" });
      expect(after.standardsSnapshot).toHaveLength(1);
      const stored = after.standardsSnapshot?.[0];
      expect(stored).toMatchObject({
        id: standard.id,
        name: "Massa da nuvem",
        certificateNumber: cloudRow?.certificateNumber,
        uncertainty: cloudRow?.uncertainty,
      });
      expect(new Date(stored?.nextCalibrationDate ?? 0)).toEqual(
        cloudRow?.nextCalibrationDate,
      );
      const audit = await db
        .select({ changes: jobAuditLog.changes })
        .from(jobAuditLog)
        .where(eq(jobAuditLog.jobId, world.jobId));
      expect(audit.map((row) => row.changes)).toContainEqual(
        expect.objectContaining({
          standardsWarnings: [warningFor(stale.reason, [standard])],
        }),
      );
    },
  );

  it("REQ-P111-2: a stale standard of the event is rebuilt from the cloud, a valid one keeps the content the desktop froze, and the audit lists only the judged-valid ids", async () => {
    const world = await seedWorld();
    const stale = await addStandard(world, { name: "Massa vencida" });
    const valid = await addStandard(world, { name: "Massa valida" });
    await STALE.expired.apply(stale);
    const validThrough = addCalendarDays(labToday(), 90);

    const outcome = await push(world, "save_local_execution", [
      frozenEntry(stale, validThrough),
      { ...frozenEntry(valid, validThrough), certificateNumber: "CERT-FROZEN" },
    ]);

    expect(outcome).toEqual({ accepted: true, code: undefined });
    const stored = (await jobRow(world.jobId)).standardsSnapshot ?? [];
    expect(stored.map((entry) => entry.id)).toEqual([stale.id, valid.id]);
    const [staleRow] = await db
      .select({ certificateNumber: referenceStandard.certificateNumber })
      .from(referenceStandard)
      .where(eq(referenceStandard.id, stale.id));
    expect(stored[0]?.certificateNumber).toBe(staleRow?.certificateNumber);
    expect(stored[1]?.certificateNumber).toBe("CERT-FROZEN");
    const audit = await db
      .select({ changes: jobAuditLog.changes })
      .from(jobAuditLog)
      .where(eq(jobAuditLog.jobId, world.jobId));
    const judged = audit
      .map((row) => row.changes)
      .find(
        (changes) =>
          typeof changes === "object" &&
          changes !== null &&
          "standardsJudgedAt" in changes,
      );
    expect(judged).toMatchObject({
      standardsJudgedAt: { standardIds: [valid.id] },
      standardsWarnings: [warningFor("standard_expired", [stale])],
    });
  });

  it("REQ-P111-1 [HIGH RISK]: a desktop draft whose standard the cloud cannot find is refused, even when the desktop froze it; the job is unchanged", async () => {
    const world = await seedWorld();
    const ghost = { id: 987654, name: "Fantasma" };
    const before = await jobRow(world.jobId);

    const outcome = await push(world, "save_local_execution", [
      frozenEntry(ghost, addCalendarDays(labToday(), 90)),
    ]);

    expect(outcome).toEqual({
      accepted: false,
      code: "STANDARD_SCOPE_MISMATCH",
    });
    expect(await jobRow(world.jobId)).toEqual(before);
  });

  it.each(Object.entries(STALE))(
    "REQ-P111-3 [HIGH RISK]: a desktop SUBMIT with a standard that became %s is refused, whether or not the cloud had it saved; the job is unchanged",
    async (_name, stale) => {
      const world = await seedWorld();
      const savedBefore = await addStandard(world);
      const pickedOffline = await addStandard(world);
      await cloud.save(world, { standardIds: [savedBefore.id] });
      await stale.apply(savedBefore);
      await stale.apply(pickedOffline);
      const validThrough = addCalendarDays(labToday(), 90);
      const before = await jobRow(world.jobId);

      for (const standard of [savedBefore, pickedOffline]) {
        const outcome = await push(world, "submit_local_execution", [
          frozenEntry(standard, validThrough),
        ]);
        expect(outcome).toEqual({
          accepted: false,
          code: DESKTOP_REFUSAL[stale.reason],
        });
      }

      expect(await jobRow(world.jobId)).toEqual(before);
    },
  );
});
