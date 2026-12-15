import { CURRENT_DESKTOP_BUILD } from "../../../../test/integration/desktop-build";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  asset,
  legalMetrologyAuthorization,
  mark,
  markEntry,
  member,
  organization,
  user,
} from "@calibra-facil/db/schema";
import { syncPushResponseSchema } from "@calibra-facil/contracts";
import { composeMarkNumber } from "@calibra-facil/shared/country/marks";
import { isRecord } from "@calibra-facil/shared/record";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedBillableOrder,
  seedBillingLab,
} from "../../../../test/integration/billing-fixtures";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { marksRouter } from "../../marks/routes";
import { syncRouter } from "./";

vi.mock("../../../lib/background-jobs", () => ({
  enqueueBackgroundJob: vi.fn().mockResolvedValue({ messageId: "test-noop" }),
}));

vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
  notifyNonConformanceCreated: vi.fn().mockResolvedValue(undefined),
  notifyServiceOrderCreated: vi.fn().mockResolvedValue(undefined),
}));

const JSON_HEADERS = { "content-type": "application/json" };
const LAB = "org-sync-marks";

function repair(number: string) {
  return composeMarkNumber("BR_REPAIR_8_DV", "", number);
}

async function addMember(
  orgId: string,
  userId: string,
  role: "technician" | "member",
) {
  await db.insert(user).values({
    id: userId,
    name: userId,
    email: `${userId}@lab.test`,
  });
  await db.insert(member).values({
    id: `member-${userId}`,
    organizationId: orgId,
    userId,
    role,
    createdAt: new Date("2026-01-01T00:00:00Z"),
  });
}

async function seedWorld() {
  const lab = await seedBillingLab(LAB, "admin");
  await db
    .update(organization)
    .set({ country: "BR" })
    .where(eq(organization.id, lab.orgId));
  await withStatusRepair((tx) =>
    tx
      .update(asset)
      .set({
        metrologyRegime: "LEGAL",
        manufacturer: "Toledo",
        model: "Prix 3",
      })
      .where(eq(asset.id, lab.assetId)),
  );
  const [authorization] = await db
    .insert(legalMetrologyAuthorization)
    .values({
      organizationId: lab.orgId,
      kind: "BR_PERMISSIONARIA",
      number: "60001234",
      capabilities: ["repair", "seal"],
      sealIdentifiers: ["A1000000 a A1000099"],
    })
    .returning({ id: legalMetrologyAuthorization.id });
  await addMember(lab.orgId, "tech-sync", "technician");
  await addMember(lab.orgId, "viewer-sync", "member");
  const serviceOrderId = await seedBillableOrder(lab, {
    number: "OS-sync-marks",
    status: "repair_in_progress",
  });

  loginAs({ userId: lab.userId, organizationId: lab.orgId });
  const received = await marksRouter.request("/lots", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      authorizationId: authorization?.id ?? 0,
      markType: "BR_REPAIR_MARK",
      supplyModel: "authority_fee_slip",
      firstNumber: repair("12345678").display,
      lastNumber: repair("12345687").display,
      quantity: 10,
      feeSlipNumber: "29652000123",
      feeAmountCents: 18_430,
      feePaidOn: "2026-12-01",
      handoverMethod: "picked_up",
      handoverOn: "2026-12-05",
      receivedOn: "2026-12-05",
    }),
  });
  expect(received.status).toBe(201);
  const [held] = await db
    .select({ id: mark.id })
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, lab.orgId),
        eq(mark.number, repair("12345678").canonical),
      ),
    );
  const distributed = await marksRouter.request("/distribute", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      markIds: [held?.id ?? 0],
      holderUserId: "tech-sync",
    }),
  });
  expect(distributed.status).toBe(200);
  return { lab, serviceOrderId };
}

type World = Awaited<ReturnType<typeof seedWorld>>;

function appliedEntry(clientEntryId: string, number: string) {
  return {
    clientEntryId,
    action: "applied",
    markType: "BR_REPAIR_MARK",
    numberText: repair(number).display,
    numberMissingReason: null,
    foundCondition: null,
    controlStubOn: "service_order",
    performedAt: "2026-12-10T12:00:00.000Z",
  };
}

function markEvent(
  world: World,
  userId: string,
  eventId: string,
  entries: ReadonlyArray<Record<string, unknown>>,
) {
  return {
    eventId,
    entityType: "mark_entry",
    entityId: `service_order:${world.serviceOrderId}`,
    operation: "record_local_mark_entries",
    payload: {
      serviceOrderId: world.serviceOrderId,
      calibrationJobId: null,
      noSealRemovedDeclared: null,
      serviceNotPerformed: null,
      entries,
    },
    occurredAt: "2026-12-10T12:00:00.000Z",
    actorUserId: userId,
    organizationId: world.lab.orgId,
    unitId: null,
    idempotencyKey: `local:${eventId}`,
    localVersion: 0,
  };
}

async function push(
  world: World,
  userId: string,
  events: ReadonlyArray<ReturnType<typeof markEvent>>,
) {
  loginAs({ userId, organizationId: world.lab.orgId });
  const res = await syncRouter.request("/push", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({
      deviceId: `device-${userId}`,
      clientBatchId: `batch-${events.map((event) => event.eventId).join("-")}`,
      baseCursor: null,
      ...CURRENT_DESKTOP_BUILD,
      events,
    }),
  });
  expect(res.status).toBe(200);
  return syncPushResponseSchema.parse(await res.json());
}

async function entriesOf(clientEntryIds: string[]) {
  return db
    .select({
      clientEntryId: markEntry.clientEntryId,
      origin: markEntry.origin,
      source: markEntry.source,
      markId: markEntry.markId,
      performedByUserId: markEntry.performedByUserId,
    })
    .from(markEntry)
    .where(inArray(markEntry.clientEntryId, clientEntryIds));
}

async function statusOf(orgId: string, number: string) {
  const [row] = await db
    .select({ status: mark.status })
    .from(mark)
    .where(
      and(
        eq(mark.organizationId, orgId),
        eq(mark.number, repair(number).canonical),
      ),
    );
  return row?.status;
}

describe(
  "REQ-MARK-131/132: offline mark capture reaches the cloud through /api/sync/push",
  { timeout: 30_000 },
  () => {
    beforeEach(async () => {
      await truncateAll();
    });

    it("applies the technician's held mark, keeps a number out of their hands as own_unlisted with a conflict, and stores a replay once", async () => {
      const world = await seedWorld();
      const event = markEvent(world, "tech-sync", "evt-marks-1", [
        appliedEntry("desk-held", "12345678"),
        appliedEntry("desk-unlisted", "12345680"),
      ]);

      const first = await push(world, "tech-sync", [event]);

      expect(first.rejected).toEqual([]);
      const [accepted] = first.accepted;
      expect(accepted?.eventId).toBe("evt-marks-1");
      const remote = isRecord(accepted?.remoteEntity)
        ? accepted.remoteEntity
        : {};
      expect(remote.created).toBe(2);
      expect(remote.conflicts).toEqual([
        expect.objectContaining({
          clientEntryId: "desk-unlisted",
          reason: "mark_not_distributed",
        }),
      ]);
      expect(await statusOf(world.lab.orgId, "12345678")).toBe("applied");
      expect(await statusOf(world.lab.orgId, "12345680")).toBe("available");
      const stored = await entriesOf(["desk-held", "desk-unlisted"]);
      expect(
        stored.toSorted((a, b) =>
          a.clientEntryId.localeCompare(b.clientEntryId),
        ),
      ).toEqual([
        expect.objectContaining({
          clientEntryId: "desk-held",
          origin: "own_stock",
          source: "desktop",
          performedByUserId: "tech-sync",
          markId: expect.any(Number),
        }),
        expect.objectContaining({
          clientEntryId: "desk-unlisted",
          origin: "own_unlisted",
          source: "desktop",
          markId: null,
        }),
      ]);

      const replay = await push(world, "tech-sync", [event]);

      expect(replay.rejected).toEqual([]);
      expect(replay.accepted.map((item) => item.eventId)).toEqual([
        "evt-marks-1",
      ]);
      expect(await entriesOf(["desk-held", "desk-unlisted"])).toHaveLength(2);
    });

    it("refuses an applied mark from a member who cannot apply, as the online route does, and writes nothing", async () => {
      const world = await seedWorld();

      const pushed = await push(world, "viewer-sync", [
        markEvent(world, "viewer-sync", "evt-marks-viewer", [
          appliedEntry("desk-viewer", "12345678"),
        ]),
      ]);

      expect(pushed.accepted).toEqual([]);
      expect(pushed.rejected).toEqual([
        expect.objectContaining({
          eventId: "evt-marks-viewer",
          code: "DOMAIN_VALIDATION_FAILED",
        }),
      ]);
      expect(await entriesOf(["desk-viewer"])).toEqual([]);
      expect(await statusOf(world.lab.orgId, "12345678")).toBe(
        "with_technician",
      );
    });
  },
);
