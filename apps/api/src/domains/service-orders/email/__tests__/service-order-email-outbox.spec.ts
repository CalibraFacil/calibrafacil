import { describe, expect, it, vi } from "vitest";
import { serviceOrderEmailOutbox } from "@calibra-facil/db/schema";
import type { ServiceOrderEventInput } from "../../service-order-workflow";
import { recordServiceOrderEvent } from "../../service-order-workflow";

type CapturedInsert = {
  table: unknown;
  values: unknown;
  conflictTarget: unknown;
};

type MockInsertChain = {
  values: ReturnType<typeof vi.fn>;
};

type MockInsert = (table: unknown) => MockInsertChain;

function buildMockExecutor(): {
  insert: MockInsert;
  select: () => void;
  update: () => void;
  delete: () => void;
  capturedInserts: CapturedInsert[];
} {
  const capturedInserts: CapturedInsert[] = [];

  function insert(table: unknown): MockInsertChain {
    return {
      values: vi.fn((row: unknown) => ({
        onConflictDoNothing: vi.fn((opts: unknown) => {
          capturedInserts.push({ table, values: row, conflictTarget: opts });
          return Promise.resolve();
        }),
      })),
    };
  }

  return {
    insert,
    select: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    capturedInserts,
  };
}

function getOutboxInserts(executor: ReturnType<typeof buildMockExecutor>) {
  return executor.capturedInserts.filter(
    (c) => c.table === serviceOrderEmailOutbox,
  );
}

const BASE_EVENT = {
  organizationId: "org-1",
  unitId: 10,
  serviceOrderId: 42,
  actorType: "lab_user",
  actorId: "user-1",
  eventType: "service_order.status_changed",
} satisfies Partial<ServiceOrderEventInput>;

describe("REQ-SOEMAIL-041/042/043/044/051/052/053/054/061/062: qualifying status transitions enqueue outbox rows", () => {
  const TRIGGER_CASES: Array<{
    label: string;
    toStatus: string;
    expectedEventKey: string;
  }> = [
    {
      label: "REQ-SOEMAIL-041: repair_in_progress",
      toStatus: "repair_in_progress",
      expectedEventKey: "status_email:repair_in_progress",
    },
    {
      label: "REQ-SOEMAIL-042: awaiting_calibration",
      toStatus: "awaiting_calibration",
      expectedEventKey: "status_email:awaiting_calibration",
    },
    {
      label: "REQ-SOEMAIL-042: calibration_in_progress",
      toStatus: "calibration_in_progress",
      expectedEventKey: "status_email:calibration_in_progress",
    },
    {
      label: "REQ-SOEMAIL-043: awaiting_tech_evaluation",
      toStatus: "awaiting_tech_evaluation",
      expectedEventKey: "status_email:awaiting_tech_evaluation",
    },
    {
      label: "REQ-SOEMAIL-044: under_evaluation",
      toStatus: "under_evaluation",
      expectedEventKey: "status_email:under_evaluation",
    },
    {
      label: "REQ-SOEMAIL-051: ready_for_pickup",
      toStatus: "ready_for_pickup",
      expectedEventKey: "status_email:ready_for_pickup",
    },
    {
      label: "REQ-SOEMAIL-052: delivered",
      toStatus: "delivered",
      expectedEventKey: "status_email:delivered",
    },
    {
      label: "REQ-SOEMAIL-053: closed",
      toStatus: "closed",
      expectedEventKey: "status_email:closed",
    },
    {
      label: "REQ-SOEMAIL-054: awaiting_final_review",
      toStatus: "awaiting_final_review",
      expectedEventKey: "status_email:awaiting_final_review",
    },
    {
      label: "REQ-SOEMAIL-061: canceled",
      toStatus: "canceled",
      expectedEventKey: "status_email:canceled",
    },
    {
      label: "REQ-SOEMAIL-062: warranty_return",
      toStatus: "warranty_return",
      expectedEventKey: "status_email:warranty_return",
    },
  ];

  for (const tc of TRIGGER_CASES) {
    it(`${tc.label}: inserts ONE outbox row with correct fields`, async () => {
      const executor = buildMockExecutor();

      await recordServiceOrderEvent(
        {
          ...BASE_EVENT,
          oldValue: { status: "quote_approved" },
          newValue: { status: tc.toStatus },
        },
        toDbExecutor(executor),
      );

      const outboxInserts = getOutboxInserts(executor);
      expect(
        outboxInserts,
        `Expected 1 outbox insert for ${tc.toStatus}`,
      ).toHaveLength(1);

      const captured = outboxInserts[0];
      const row = captured.values;
      expect(row).toMatchObject({
        organizationId: "org-1",
        unitId: 10,
        serviceOrderId: 42,
        eventKey: tc.expectedEventKey,
        targetStatus: tc.toStatus,
      });

      expect(getPayload(row)).toMatchObject({ status: tc.toStatus });

      expect(captured.conflictTarget).toBeDefined();
    });
  }
});

describe("Non-qualifying transitions: no outbox row", () => {
  const NON_TRIGGER_CASES: Array<{ label: string; toStatus: string }> = [
    { label: "quote_sent", toStatus: "quote_sent" },
    { label: "quote_approved", toStatus: "quote_approved" },
    { label: "opened", toStatus: "opened" },
    { label: "awaiting_quote_approval", toStatus: "awaiting_quote_approval" },
  ];

  for (const tc of NON_TRIGGER_CASES) {
    it(`status ${tc.toStatus} does NOT insert an outbox row`, async () => {
      const executor = buildMockExecutor();

      await recordServiceOrderEvent(
        {
          ...BASE_EVENT,
          oldValue: { status: "opened" },
          newValue: { status: tc.toStatus },
        },
        toDbExecutor(executor),
      );

      const outboxInserts = getOutboxInserts(executor);
      expect(
        outboxInserts,
        `Expected 0 outbox inserts for non-trigger status ${tc.toStatus}`,
      ).toHaveLength(0);
    });
  }
});

describe("No status in newValue → no outbox row", () => {
  it("event without newValue.status does not enqueue", async () => {
    const executor = buildMockExecutor();

    await recordServiceOrderEvent(
      {
        ...BASE_EVENT,
        newValue: { technicianId: "user-2" },
      },
      toDbExecutor(executor),
    );

    expect(getOutboxInserts(executor)).toHaveLength(0);
  });

  it("event with no newValue at all does not enqueue", async () => {
    const executor = buildMockExecutor();

    await recordServiceOrderEvent({ ...BASE_EVENT }, toDbExecutor(executor));

    expect(getOutboxInserts(executor)).toHaveLength(0);
  });

  it("event where newValue.status equals oldValue.status does not enqueue", async () => {
    const executor = buildMockExecutor();

    await recordServiceOrderEvent(
      {
        ...BASE_EVENT,
        oldValue: { status: "repair_in_progress" },
        newValue: { status: "repair_in_progress" },
      },
      toDbExecutor(executor),
    );

    expect(getOutboxInserts(executor)).toHaveLength(0);
  });
});

describe("Same-executor guarantee (transaction safety)", () => {
  it("outbox insert goes through the executor argument, not the module-level db", async () => {
    const executor = buildMockExecutor();

    await recordServiceOrderEvent(
      {
        ...BASE_EVENT,
        oldValue: { status: "quote_approved" },
        newValue: { status: "repair_in_progress" },
      },
      toDbExecutor(executor),
    );

    const outboxInserts = getOutboxInserts(executor);
    expect(outboxInserts).toHaveLength(1);
    expect(outboxInserts[0].table).toBe(serviceOrderEmailOutbox);
  });
});

describe("Dedup: onConflictDoNothing present on outbox insert", () => {
  it("outbox insert calls onConflictDoNothing with a defined target", async () => {
    const executor = buildMockExecutor();

    await recordServiceOrderEvent(
      {
        ...BASE_EVENT,
        oldValue: { status: "opened" },
        newValue: { status: "repair_in_progress" },
      },
      toDbExecutor(executor),
    );

    const outboxInserts = getOutboxInserts(executor);
    expect(outboxInserts).toHaveLength(1);
    expect(outboxInserts[0].conflictTarget).toBeDefined();
  });
});

function toDbExecutor(
  mock: ReturnType<typeof buildMockExecutor>,
): Parameters<typeof recordServiceOrderEvent>[1] {
  return mock satisfies Pick<
    ReturnType<typeof buildMockExecutor>,
    "insert" | "select" | "update" | "delete"
  >;
}

function getPayload(row: unknown): Record<string, unknown> {
  if (
    row !== null &&
    typeof row === "object" &&
    "payload" in row &&
    row.payload !== null &&
    typeof row.payload === "object"
  ) {
    return row.payload satisfies Record<string, unknown>;
  }
  return {};
}
