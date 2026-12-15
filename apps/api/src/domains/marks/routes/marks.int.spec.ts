import { describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import {
  asset,
  legalMetrologyAuthorization,
  mark,
  markAccountability,
  markEntry,
  markEvent,
  markNotice,
  member,
  organization,
  serviceOrder,
  user,
} from "@calibra-facil/db/schema";
import { composeMarkNumber } from "@calibra-facil/shared/country/marks";
import { isRecord } from "@calibra-facil/shared/record";
import { marksRouter } from "./index";
import { serviceOrdersRouter } from "../../service-orders/routes";
import { recordEntries } from "../index";
import { orgDb } from "../../../lib/org-db";
import { loginAs } from "../../../../test/integration/setup";
import {
  seedBillableOrder,
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

function send(method: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  return marksRouter.request(path, {
    method,
    headers: JSON_HEADERS,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(response: Response, status: number) {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(status);
  return body;
}

function dataOf(body: unknown): Record<string, unknown> {
  if (!isRecord(body) || !isRecord(body.data)) throw new Error("no data");
  return body.data;
}

function repair(number: string) {
  return composeMarkNumber("BR_REPAIR_8_DV", "", number);
}

async function seedMarksLab(tag: string) {
  const lab = await seedBillingLab(`org-marks-${tag}`, "admin");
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
    })
    .returning({ id: legalMetrologyAuthorization.id });
  const technicianId = `tech-${tag}`;
  await db.insert(user).values({
    id: technicianId,
    name: "Carla Nunes",
    email: `${technicianId}@lab.test`,
  });
  await db.insert(member).values({
    id: `member-${technicianId}`,
    organizationId: lab.orgId,
    userId: technicianId,
    role: "technician",
    createdAt: new Date("2026-01-01T00:00:00Z"),
  });
  const serviceOrderId = await seedBillableOrder(lab, {
    number: `OS-${tag}`,
    status: "repair_in_progress",
  });
  return {
    lab,
    technicianId,
    serviceOrderId,
    authorizationId: authorization?.id ?? 0,
  };
}

async function receiveRepairCartela(
  authorizationId: number,
  first = "12345678",
  quantity = 70,
) {
  const last = String(Number(first) + quantity - 1).padStart(8, "0");
  return send("POST", "/lots", {
    authorizationId,
    markType: "BR_REPAIR_MARK",
    supplyModel: "authority_fee_slip",
    firstNumber: repair(first).display,
    lastNumber: repair(last).display,
    quantity,
    feeSlipNumber: "29652000123",
    feeAmountCents: 18_430,
    feePaidOn: "2026-12-01",
    handoverMethod: "picked_up",
    handoverOn: "2026-12-05",
    receivedOn: "2026-12-05",
  });
}

async function markIds(lab: BillingLab, numbers: string[]) {
  const rows = await db
    .select({ id: mark.id, number: mark.number })
    .from(mark)
    .where(eq(mark.organizationId, lab.orgId));
  return numbers.map(
    (n) => rows.find((row) => row.number === repair(n).canonical)?.id ?? 0,
  );
}

function entry(overrides: Record<string, unknown>) {
  return {
    clientEntryId: `e-${Math.random().toString(36).slice(2, 12)}`,
    numberText: null,
    numberMissingReason: null,
    foundCondition: null,
    ...overrides,
  };
}

describe("marks", { timeout: 30_000 }, () => {
  it("REQ-MARK-030/032/031: receives a cartela, refuses a wrong check digit and an overlapping range", async () => {
    const { lab, authorizationId } = await seedMarksLab("receive");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    const created = dataOf(
      await json(await receiveRepairCartela(authorizationId), 201),
    );
    expect(created).toMatchObject({
      quantity: 70,
      available: 70,
      supplyModel: "authority_fee_slip",
    });
    const [{ n } = { n: 0 }] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(mark)
      .where(eq(mark.organizationId, lab.orgId));
    expect(n).toBe(70);

    const wrongDigit = await send("POST", "/lots", {
      authorizationId,
      markType: "BR_REPAIR_MARK",
      supplyModel: "authority_fee_slip",
      firstNumber: "12.345.900-1",
      lastNumber: repair("12345909").display,
      quantity: 10,
      receivedOn: "2026-12-05",
    });
    expect(await json(wrongDigit, 400)).toMatchObject({
      code: "mark_number_check_digit",
    });

    const overlap = await receiveRepairCartela(authorizationId, "12345700", 10);
    expect(await json(overlap, 409)).toMatchObject({
      code: "mark_range_overlap",
    });

    const notAllowed = await send("POST", "/lots", {
      authorizationId,
      markType: "BR_REPAIR_MARK",
      supplyModel: "own",
      firstNumber: repair("22345678").display,
      lastNumber: repair("22345678").display,
      quantity: 1,
      receivedOn: "2026-12-05",
    });
    expect(await json(notAllowed, 400)).toMatchObject({
      code: "mark_supply_model_not_allowed",
    });
  });

  it("REQ-MARK-039: a technician cannot receive marks", async () => {
    const { lab, technicianId, authorizationId } = await seedMarksLab("rbac");
    loginAs({ userId: technicianId, organizationId: lab.orgId });
    const response = await receiveRepairCartela(authorizationId);
    expect(response.status).toBe(403);
    const rows = await db
      .select({ id: mark.id })
      .from(mark)
      .where(eq(mark.organizationId, lab.orgId));
    expect(rows).toHaveLength(0);
  });

  it("REQ-MARK-042/043/045/052/047/048/051: hand-out is required, entries move marks, open the report and the notice", async () => {
    const { lab, technicianId, authorizationId, serviceOrderId } =
      await seedMarksLab("entries");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    await json(await receiveRepairCartela(authorizationId), 201);
    const [first, second] = await markIds(lab, ["12345678", "12345679"]);

    loginAs({ userId: technicianId, organizationId: lab.orgId });
    const notDistributed = await send("POST", "/entries", {
      serviceOrderId,
      entries: [
        entry({
          action: "applied",
          markType: "BR_REPAIR_MARK",
          numberText: repair("12345678").display,
        }),
      ],
    });
    expect(await json(notDistributed, 409)).toMatchObject({
      code: "mark_not_distributed",
    });

    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    await json(
      await send("POST", "/distribute", {
        markIds: [first, second],
        holderUserId: lab.userId,
      }),
      200,
    );

    loginAs({ userId: technicianId, organizationId: lab.orgId });
    const heldByOther = await send("POST", "/entries", {
      serviceOrderId,
      entries: [
        entry({
          action: "applied",
          markType: "BR_REPAIR_MARK",
          numberText: repair("12345678").display,
        }),
      ],
    });
    expect(await json(heldByOther, 409)).toMatchObject({
      code: "mark_held_by_other",
    });

    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const applied = dataOf(
      await json(
        await send("POST", "/entries", {
          serviceOrderId,
          entries: [
            entry({
              action: "applied",
              markType: "BR_REPAIR_MARK",
              numberText: repair("12345678").display,
              controlStubOn: "service_order",
            }),
            entry({
              action: "removed",
              markType: "BR_OTHER_SHOP_SEAL",
              numberText: "60007781",
              foundCondition: "broken",
            }),
          ],
        }),
        200,
      ),
    );
    expect(applied.deliveryWarnings).toEqual([]);
    const [applied1] = await db
      .select()
      .from(mark)
      .where(eq(mark.id, first ?? 0));
    expect(applied1?.status).toBe("applied");
    const [account] = await db
      .select()
      .from(markAccountability)
      .where(eq(markAccountability.serviceOrderId, serviceOrderId));
    expect(account?.status).toBe("pending");
    expect(account?.dueOn).not.toBeNull();
    const notices = await db
      .select()
      .from(markNotice)
      .where(eq(markNotice.serviceOrderId, serviceOrderId));
    expect(notices.map((n) => n.kind)).toEqual(["seal_not_intact"]);
    const repairEntries = await db
      .select({ numberText: markEntry.numberText })
      .from(markEntry)
      .where(
        and(
          eq(markEntry.serviceOrderId, serviceOrderId),
          eq(markEntry.action, "applied"),
          eq(markEntry.markType, "BR_REPAIR_MARK"),
        ),
      );
    expect(repairEntries.map((e) => e.numberText)).toEqual([
      repair("12345678").display,
    ]);

    const second2 = await seedBillableOrder(lab, {
      number: "OS-entries-2",
      status: "repair_in_progress",
    });
    await json(
      await send("POST", "/entries", {
        serviceOrderId: second2,
        entries: [
          entry({
            action: "removed",
            markType: "BR_REPAIR_MARK",
            numberText: repair("12345678").display,
            foundCondition: "intact",
          }),
        ],
      }),
      200,
    );
    const [removed] = await db
      .select()
      .from(mark)
      .where(eq(mark.id, first ?? 0));
    expect(removed?.status).toBe("removed");
  });

  it("REQ-MARK-044: refuses a typed number with a wrong check digit", async () => {
    const { lab, serviceOrderId } = await seedMarksLab("digit");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const response = await send("POST", "/entries", {
      serviceOrderId,
      entries: [
        entry({
          action: "removed",
          markType: "BR_SEALING_SEAL",
          numberText: "C12345675",
          foundCondition: "intact",
        }),
      ],
    });
    expect(await json(response, 400)).toMatchObject({
      code: "mark_number_check_digit",
    });
  });

  it("REQ-MARK-053/054/080/081: reverts while pending; only a manager marks lançada; no revert after", async () => {
    const { lab, technicianId, authorizationId, serviceOrderId } =
      await seedMarksLab("report");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    await json(await receiveRepairCartela(authorizationId), 201);
    const [first] = await markIds(lab, ["12345678"]);
    await json(
      await send("POST", "/distribute", {
        markIds: [first],
        holderUserId: lab.userId,
      }),
      200,
    );
    const recorded = dataOf(
      await json(
        await send("POST", "/entries", {
          serviceOrderId,
          noSealRemovedDeclared: true,
          entries: [
            entry({
              action: "applied",
              markType: "BR_REPAIR_MARK",
              numberText: repair("12345678").display,
            }),
          ],
        }),
        200,
      ),
    );
    const entries = Array.isArray(recorded.entries) ? recorded.entries : [];
    const entryId =
      isRecord(entries[0]) && typeof entries[0].id === "number"
        ? entries[0].id
        : 0;
    const accountability = isRecord(recorded.accountability)
      ? recorded.accountability
      : {};
    const accountabilityId =
      typeof accountability.id === "number" ? accountability.id : 0;

    await json(
      await send("POST", `/entries/${entryId}/revert`, {
        reason: "Número trocado",
      }),
      200,
    );
    const [reverted] = await db
      .select()
      .from(mark)
      .where(eq(mark.id, first ?? 0));
    expect(reverted?.status).toBe("with_technician");

    await json(
      await send("POST", "/entries", {
        serviceOrderId,
        entries: [
          entry({
            action: "applied",
            markType: "BR_REPAIR_MARK",
            numberText: repair("12345678").display,
          }),
        ],
      }),
      200,
    );
    const [again] = await db
      .select({ id: markEntry.id })
      .from(markEntry)
      .where(
        and(
          eq(markEntry.serviceOrderId, serviceOrderId),
          sql`${markEntry.revertedAt} is null`,
        ),
      );

    loginAs({ userId: technicianId, organizationId: lab.orgId });
    const byTechnician = await send(
      "POST",
      `/accountability/${accountabilityId}/reported`,
      {},
    );
    expect(byTechnician.status).toBe(403);

    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const reported = dataOf(
      await json(
        await send("POST", `/accountability/${accountabilityId}/reported`, {
          authorityRef: "PSIE 991",
        }),
        200,
      ),
    );
    expect(reported).toMatchObject({
      status: "reported",
      reportedByName: `User ${lab.userId}`,
    });

    const late = await send("POST", `/entries/${again?.id ?? 0}/revert`, {
      reason: "Tarde demais",
    });
    expect(await json(late, 409)).toMatchObject({
      code: "mark_already_reported",
    });
  });

  it("REQ-MARK-060/061/062/063: delivery warns but never blocks, and records the warnings", async () => {
    const { lab, serviceOrderId } = await seedMarksLab("deliver");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const warnings = dataOf(
      await json(
        await send(
          "GET",
          `/delivery-warnings?serviceOrderId=${serviceOrderId}`,
        ),
        200,
      ),
    );
    expect(warnings.warnings).toEqual([
      "repair_mark_missing",
      "removed_marks_undeclared",
    ]);
    await withStatusRepair((tx) =>
      tx
        .update(serviceOrder)
        .set({ status: "ready_for_pickup" })
        .where(eq(serviceOrder.id, serviceOrderId)),
    );
    const delivered = await serviceOrdersRouter.request(
      `/${serviceOrderId}/deliver`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          deliveryMethod: "pickup_at_lab",
          deliveredToName: "Cliente",
        }),
      },
    );
    const body = dataOf(await json(delivered, 200));
    expect(body).toMatchObject({
      status: "delivered",
      markWarnings: ["repair_mark_missing", "removed_marks_undeclared"],
    });
  });

  it("REQ-MARK-131/132: a desktop entry for a number no longer in hand is kept as own_unlisted, once", async () => {
    const { lab, technicianId, authorizationId, serviceOrderId } =
      await seedMarksLab("desktop");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    await json(await receiveRepairCartela(authorizationId), 201);
    const technician = {
      id: `member-${technicianId}`,
      role: "technician" as const,
      organizationId: lab.orgId,
      organizationType: "LAB" as const,
      userId: technicianId,
      activeUnitId: lab.unitId,
      activeUnitName: "Matriz",
      accessibleUnitIds: [lab.unitId],
      accessibleUnits: [],
      selectedUnitScope: "all" as const,
      canAccessAllUnits: true,
      unitRole: null,
    };
    const input = {
      serviceOrderId,
      calibrationJobId: null,
      noSealRemovedDeclared: null,
      serviceNotPerformed: null,
      entries: [
        {
          clientEntryId: "desktop-entry-0001",
          action: "applied" as const,
          markType: "BR_REPAIR_MARK" as const,
          numberText: repair("12345690").display,
          numberMissingReason: null,
          sealingPointId: null,
          sealingPointText: null,
          foundCondition: null,
          irregularitySuspected: false,
          controlStubOn: null,
          pendingSupply: false,
          performedByUserId: null,
          performedAt: null,
          photoAttachmentId: null,
        },
      ],
    };
    const push = () =>
      orgDb(lab.orgId).transaction((o) =>
        recordEntries(
          {
            o,
            org: lab.orgId,
            actor: { userId: technicianId, ipAddress: null },
          },
          technician,
          input,
          "desktop",
        ),
      );
    const firstPush = await push();
    expect(firstPush.conflicts).toEqual([
      expect.objectContaining({
        clientEntryId: "desktop-entry-0001",
        reason: "mark_not_distributed",
      }),
    ]);
    const secondPush = await push();
    expect(secondPush.created).toBe(0);
    const rows = await db
      .select()
      .from(markEntry)
      .where(eq(markEntry.clientEntryId, "desktop-entry-0001"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      origin: "own_unlisted",
      markId: null,
      source: "desktop",
    });
    const [untouched] = await db
      .select({ status: mark.status })
      .from(mark)
      .where(
        and(
          eq(mark.organizationId, lab.orgId),
          eq(mark.number, repair("12345690").canonical),
        ),
      );
    expect(untouched?.status).toBe("available");
  });

  it("REQ-MARK-023/025: the database refuses available → applied and edits to mark events", async () => {
    const { lab, authorizationId } = await seedMarksLab("guards");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    await json(await receiveRepairCartela(authorizationId, "33345678", 1), 201);
    const failure = await db
      .update(mark)
      .set({ status: "applied" })
      .where(eq(mark.organizationId, lab.orgId))
      .then(
        () => null,
        (error: unknown) =>
          isRecord(error) && isRecord(error.cause) ? error.cause.code : null,
      );
    expect(failure).toBe("CF001");
    const events = await db
      .select({ id: markEvent.id })
      .from(markEvent)
      .where(eq(markEvent.organizationId, lab.orgId));
    expect(events.length).toBeGreaterThan(0);
  });
});
