/**
 * job-billing-ownership.int.spec.ts — a calibration is billed through its
 * service order or on its own, never both (spec §3.6).
 *
 * Real DB + real RBAC (only the better-auth session is mocked, see
 * test/integration/setup.ts); every request runs as `calibra_app`.
 *
 *   REQ-JBO-001  eligible-jobs lists a standalone job, not a job of an order
 *                (a canceled order does not claim its calibration)
 *   REQ-JBO-002  POST /documents refuses a job of an order and writes nothing;
 *                a standalone job still bills
 *   REQ-JBO-003  billing an order (close with billing, readiness send) refuses
 *                while one of its calibrations is billed alone; voiding the
 *                standalone document lifts it
 *   REQ-JBO-004  a calibration billed alone cannot be linked to an order; a
 *                billed order's calibration cannot be unlinked
 *   REQ-JBO-005  a calibration linked to two orders is billed by the first
 *                one only: the second cannot be billed, and a calibration
 *                billed through an order cannot be linked to another
 *   REQ-JBO-006  reopening a canceled order is refused while one of its
 *                calibrations was linked to another order, or billed alone,
 *                while it was canceled (naming the calibration and the other
 *                order or document); the order stays canceled
 *   REQ-JBO-007  two links of one calibration to two orders at once, or a
 *                link and a standalone document at once: exactly one wins
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  billingDocumentItem,
  serviceOrder,
  serviceOrderCertificateLink,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  SERVICE_PRICE_CENTS,
  seedApprovedJob,
  seedBillableOrder,
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import { organizationOf } from "../../../../test/integration/organization-of";
import { withOrg } from "../../../lib/org-context";
import { createBillingDocumentFromServiceOrder } from "../../service-orders/service-order-workflow";
import { serviceOrdersRouter } from "../../service-orders/routes/service-orders";
import { financeRouter } from "./index";

vi.mock("../../../lib/background-jobs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/background-jobs")>()),
  enqueueBackgroundJob: vi.fn(async () => ({ messageId: "test-job" })),
}));

const JSON_HEADERS = { "content-type": "application/json" };

type Probe = { path: string; method?: string; body?: unknown };
type Requester = {
  request(
    input: string,
    init?: RequestInit,
    env?: unknown,
  ): Response | Promise<Response>;
};

async function call(probe: Probe, app: Requester = financeRouter) {
  const res = await app.request(
    probe.path,
    {
      method: probe.method ?? "GET",
      headers: JSON_HEADERS,
      ...(probe.body === undefined ? {} : { body: JSON.stringify(probe.body) }),
    },
    {},
  );
  return { status: res.status, body: await res.json() };
}

async function lab(): Promise<BillingLab> {
  const a = await seedBillingLab("org-a");
  loginAs({ userId: a.userId, organizationId: a.orgId });
  return a;
}

/** Bills one job on its own through the API (a draft document); its id. */
async function billAlone(jobId: number): Promise<number> {
  const res = await call({
    path: "/documents",
    method: "POST",
    body: { mode: "single", jobIds: [jobId] },
  });
  expect(res.status).toBe(201);
  const id: unknown = res.body.data?.id;
  if (typeof id !== "number") throw new Error("billAlone: no document id");
  return id;
}

/** A link written directly: the data a link made before the guard leaves. */
async function linkDirectly(a: BillingLab, orderId: number, jobId: number) {
  await db.insert(serviceOrderCertificateLink).values({
    organizationId: organizationOf("service_order", orderId),
    serviceOrderId: orderId,
    certificateJobId: jobId,
    linkedByUserId: a.userId,
  });
}

function billOrder(a: BillingLab, serviceOrderId: number) {
  return withOrg(a.orgId, { userId: a.userId, ipAddress: null }, (ctx) =>
    createBillingDocumentFromServiceOrder(ctx, { serviceOrderId }),
  );
}

async function documentsOf(orgId: string) {
  return db
    .select({ id: billingDocument.id, status: billingDocument.status })
    .from(billingDocument)
    .where(eq(billingDocument.organizationId, orgId));
}

async function statusOf(serviceOrderId: number) {
  const [row] = await db
    .select({ status: serviceOrder.status })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, serviceOrderId));
  return row?.status;
}

function reopen(serviceOrderId: number) {
  return call(
    {
      path: `/${serviceOrderId}/reopen`,
      method: "POST",
      body: { reason: "Cancelada por engano" },
    },
    serviceOrdersRouter,
  );
}

function linkJob(serviceOrderId: number, jobId: number) {
  return call(
    {
      path: `/${serviceOrderId}/certificates/${jobId}/link`,
      method: "POST",
    },
    serviceOrdersRouter,
  );
}

/** Links to `jobId` in the database, any order. */
async function linksOf(jobId: number) {
  return db
    .select({ serviceOrderId: serviceOrderCertificateLink.serviceOrderId })
    .from(serviceOrderCertificateLink)
    .where(eq(serviceOrderCertificateLink.certificateJobId, jobId));
}

/**
 * Runs `work` with every insert into `tables` slowed down (0.3 s, a test
 * trigger), so two requests started together both pass their checks before
 * either commits — unless a lock serialises them.
 */
async function withSlowInserts<T>(
  tables: readonly ("service_order_certificate_link" | "billing_document")[],
  work: () => Promise<T>,
): Promise<T> {
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION jbo_test_slow_insert() RETURNS trigger AS $$
    BEGIN
      PERFORM pg_sleep(0.3);
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql`);
  for (const table of tables) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- test setup, one DDL after another.
    await db.execute(
      sql.raw(
        `CREATE TRIGGER jbo_test_slow_insert BEFORE INSERT ON ${table} FOR EACH ROW EXECUTE FUNCTION jbo_test_slow_insert()`,
      ),
    );
  }
  try {
    return await work();
  } finally {
    for (const table of tables) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- test teardown, one DDL after another.
      await db.execute(
        sql.raw(`DROP TRIGGER IF EXISTS jbo_test_slow_insert ON ${table}`),
      );
    }
    await db.execute(sql`DROP FUNCTION IF EXISTS jbo_test_slow_insert()`);
  }
}

describe("job billing ownership: through the order or alone, never both", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("REQ-JBO-001: eligible-jobs lists the standalone job and the job of a canceled order, not the job of an open or completed order", async () => {
    const a = await lab();
    await seedApprovedJob(a, "JOB-ALONE");
    const ofOpenOrder = await seedApprovedJob(a, "JOB-OPEN-OS");
    const ofClosedOrder = await seedApprovedJob(a, "JOB-CLOSED-OS");
    const ofCanceledOrder = await seedApprovedJob(a, "JOB-CANCELED-OS");
    await seedBillableOrder(a, {
      number: "OS-OPEN",
      status: "repair_in_progress",
      linkedJobId: ofOpenOrder,
    });
    await seedBillableOrder(a, {
      number: "OS-CLOSED",
      linkedJobId: ofClosedOrder,
    });
    await seedBillableOrder(a, {
      number: "OS-CANCELED",
      status: "canceled",
      linkedJobId: ofCanceledOrder,
    });

    const res = await call({ path: "/documents/eligible-jobs" });
    expect(res.status).toBe(200);
    expect(
      res.body.data.map((job: { jobId: string }) => job.jobId).toSorted(),
    ).toEqual(["JOB-ALONE", "JOB-CANCELED-OS"]);
  });

  it("REQ-JBO-001: the limit counts only billable rows (excluded jobs do not use it up)", async () => {
    const a = await lab();
    const ofOrder = await seedApprovedJob(a, "JOB-OF-OS");
    await seedBillableOrder(a, { number: "OS-1", linkedJobId: ofOrder });
    const billed = await seedApprovedJob(a, "JOB-BILLED");
    await billAlone(billed);
    await seedApprovedJob(a, "JOB-ALONE");

    const res = await call({ path: "/documents/eligible-jobs?limit=1" });
    expect(res.status).toBe(200);
    expect(res.body.data.map((job: { jobId: string }) => job.jobId)).toEqual([
      "JOB-ALONE",
    ]);
  });

  it("REQ-JBO-002 [HIGH RISK]: POST /documents refuses a job of an order (alone or with a standalone job) and writes nothing; a standalone job still bills", async () => {
    const a = await lab();
    const alone = await seedApprovedJob(a, "JOB-ALONE");
    const ofOrder = await seedApprovedJob(a, "JOB-OF-OS");
    await seedBillableOrder(a, {
      number: "OS-7",
      status: "repair_in_progress",
      linkedJobId: ofOrder,
    });

    const refusals = [
      await call({
        path: "/documents",
        method: "POST",
        body: { mode: "single", jobIds: [ofOrder] },
      }),
      await call({
        path: "/documents",
        method: "POST",
        body: { mode: "consolidated", jobIds: [alone, ofOrder] },
      }),
    ];
    for (const refused of refusals) {
      expect(refused.status).toBe(400);
      expect(refused.body.code).toBe("billing_jobs_in_service_order");
      expect(refused.body.error).toContain("JOB-OF-OS");
      expect(refused.body.error).toContain("OS-7");
    }
    expect(await documentsOf(a.orgId)).toHaveLength(0);

    const createdId = await billAlone(alone);
    const items = await db
      .select({
        jobId: billingDocumentItem.jobId,
        serviceOrderId: billingDocumentItem.serviceOrderId,
        totalCents: billingDocumentItem.totalCents,
      })
      .from(billingDocumentItem)
      .where(eq(billingDocumentItem.documentId, createdId));
    expect(items).toEqual([
      { jobId: alone, serviceOrderId: null, totalCents: SERVICE_PRICE_CENTS },
    ]);
  });

  it("REQ-JBO-002: a job whose only order was canceled bills on its own", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "JOB-CANCELED-OS");
    await seedBillableOrder(a, {
      number: "OS-X",
      status: "canceled",
      linkedJobId: job,
    });
    await billAlone(job);
  });

  it("REQ-JBO-003 [HIGH RISK]: an order whose calibration is billed alone cannot be billed (close with billing, readiness send); voiding the standalone document lets it bill once", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "JOB-1");
    // Billed alone first, linked afterwards: the state data from before the
    // guards can hold (the link route now refuses it, REQ-JBO-004).
    const standaloneId = await billAlone(job);
    const order = await seedBillableOrder(a, { number: "OS-9" });
    await linkDirectly(a, order, job);

    await expect(billOrder(a, order)).rejects.toMatchObject({
      code: "service_order_jobs_already_billed",
    });

    const sent = await call({
      path: "/billing-readiness/send",
      method: "POST",
      body: { serviceOrderIds: [order] },
    });
    expect(sent.status).toBe(200);
    expect(sent.body.data[0]).toMatchObject({
      serviceOrderId: order,
      ok: false,
      billingDocumentId: null,
    });
    expect(sent.body.data[0].error).toContain("JOB-1");

    // Only the standalone document exists; the order points at none.
    expect((await documentsOf(a.orgId)).map((doc) => doc.id)).toEqual([
      standaloneId,
    ]);
    const [untouched] = await db
      .select({ billingDocumentId: serviceOrder.billingDocumentId })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, order));
    expect(untouched?.billingDocumentId).toBeNull();

    const voided = await call({
      path: `/documents/${standaloneId}/void`,
      method: "POST",
      body: { reason: "Faturada pela OS" },
    });
    expect(voided.status).toBe(200);

    const orderDocumentId = await billOrder(a, order);
    expect(orderDocumentId).not.toBe(standaloneId);
    const live = (await documentsOf(a.orgId)).filter(
      (doc) => doc.status !== "VOID",
    );
    expect(live.map((doc) => doc.id)).toEqual([orderDocumentId]);
  });

  it("REQ-JBO-004 [HIGH RISK]: linking a calibration billed alone is refused; unlinking a calibration of a billed order is refused", async () => {
    const a = await lab();
    const billed = await seedApprovedJob(a, "JOB-BILLED");
    await billAlone(billed);
    const order = await seedBillableOrder(a, {
      number: "OS-1",
      status: "repair_in_progress",
    });

    const link = await call(
      { path: `/${order}/certificates/${billed}/link`, method: "POST" },
      serviceOrdersRouter,
    );
    expect(link.status).toBe(400);
    expect(link.body.code).toBe("service_order_certificate_already_billed");
    expect(await db.select().from(serviceOrderCertificateLink)).toHaveLength(0);

    // A billed order keeps its calibrations.
    const ofOrder = await seedApprovedJob(a, "JOB-OF-OS");
    const billedOrder = await seedBillableOrder(a, {
      number: "OS-2",
      linkedJobId: ofOrder,
    });
    await billOrder(a, billedOrder);
    const unlink = await call(
      {
        path: `/${billedOrder}/certificates/${ofOrder}/link`,
        method: "DELETE",
      },
      serviceOrdersRouter,
    );
    expect(unlink.status).toBe(400);
    expect(unlink.body.code).toBe("service_order_already_billed");
    expect(
      await db
        .select()
        .from(serviceOrderCertificateLink)
        .where(eq(serviceOrderCertificateLink.serviceOrderId, billedOrder)),
    ).toHaveLength(1);
  });

  it("REQ-JBO-005 [HIGH RISK]: a calibration linked to two orders is billed once: the second order is refused, and linking it to a third is refused", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "JOB-SHARED");
    const first = await seedBillableOrder(a, {
      number: "OS-1",
      linkedJobId: job,
    });
    const second = await seedBillableOrder(a, { number: "OS-2" });
    // Linked to both before the guards (or through a reopened order).
    await linkDirectly(a, second, job);

    const firstDocumentId = await billOrder(a, first);

    await expect(billOrder(a, second)).rejects.toMatchObject({
      code: "service_order_jobs_already_billed",
    });
    const sent = await call({
      path: "/billing-readiness/send",
      method: "POST",
      body: { serviceOrderIds: [second] },
    });
    expect(sent.status).toBe(200);
    expect(sent.body.data[0]).toMatchObject({
      serviceOrderId: second,
      ok: false,
    });
    expect(sent.body.data[0].error).toContain("OS-1");
    expect(
      (await documentsOf(a.orgId))
        .filter((doc) => doc.status !== "VOID")
        .map((doc) => doc.id),
    ).toEqual([firstDocumentId]);

    const third = await seedBillableOrder(a, {
      number: "OS-3",
      status: "repair_in_progress",
    });
    const link = await call(
      { path: `/${third}/certificates/${job}/link`, method: "POST" },
      serviceOrdersRouter,
    );
    expect(link.status).toBe(400);
    expect(link.body.code).toBe("service_order_certificate_already_billed");
  });
  it("REQ-JBO-006 [HIGH RISK]: reopening a canceled order whose calibration another order took meanwhile is refused, naming both; once released, the reopen goes through", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "JOB-REOPEN");
    const canceled = await seedBillableOrder(a, {
      number: "OS-CANCELADA",
      status: "canceled",
      linkedJobId: job,
    });
    const other = await seedBillableOrder(a, {
      number: "OS-OUTRA",
      status: "repair_in_progress",
    });
    // A canceled order claims nothing: the calibration may join another.
    expect((await linkJob(other, job)).status).toBe(200);

    const refused = await reopen(canceled);
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("service_order_certificate_already_claimed");
    expect(refused.body.error).toContain("JOB-REOPEN");
    expect(refused.body.error).toContain("OS-OUTRA");
    expect(await statusOf(canceled)).toBe("canceled");

    const unlinked = await call(
      { path: `/${other}/certificates/${job}/link`, method: "DELETE" },
      serviceOrdersRouter,
    );
    expect(unlinked.status).toBeLessThan(300);
    expect((await reopen(canceled)).status).toBe(200);
    expect(await statusOf(canceled)).not.toBe("canceled");
  });

  it("REQ-JBO-006 [HIGH RISK]: reopening a canceled order whose calibration was billed alone meanwhile is refused, naming the calibration and the document", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "JOB-REOPEN-AVULSA");
    const canceled = await seedBillableOrder(a, {
      number: "OS-CANCELADA-2",
      status: "canceled",
      linkedJobId: job,
    });
    await billAlone(job);

    const refused = await reopen(canceled);
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("service_order_certificate_already_billed");
    expect(refused.body.error).toContain("JOB-REOPEN-AVULSA");
    expect(refused.body.error).toContain("avulsa");
    expect(await statusOf(canceled)).toBe("canceled");
  });

  it("REQ-JBO-006: reopening a closed order (it kept its claims) is not judged against them", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "JOB-REOPEN-CLOSED");
    const closed = await seedBillableOrder(a, {
      number: "OS-FECHADA",
      linkedJobId: job,
    });
    expect((await reopen(closed)).status).toBe(200);
  });

  it("REQ-JBO-007 [HIGH RISK]: two links of one calibration to two orders at once: one wins, the other is refused as claimed", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "JOB-RACE");
    const x = await seedBillableOrder(a, {
      number: "OS-X",
      status: "repair_in_progress",
    });
    const y = await seedBillableOrder(a, {
      number: "OS-Y",
      status: "repair_in_progress",
    });

    const results = await withSlowInserts(
      ["service_order_certificate_link"],
      () => Promise.all([linkJob(x, job), linkJob(y, job)]),
    );

    expect(results.map((res) => res.status).toSorted()).toEqual([200, 400]);
    expect(results.find((res) => res.status === 400)?.body.code).toBe(
      "service_order_certificate_already_claimed",
    );
    expect(await linksOf(job)).toHaveLength(1);
  });

  it("REQ-JBO-007 [HIGH RISK]: a link and a standalone document of one calibration at once: one wins, the calibration is never both claimed and billed alone", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "JOB-RACE-AVULSA");
    const x = await seedBillableOrder(a, {
      number: "OS-X2",
      status: "repair_in_progress",
    });

    const [linked, billed] = await withSlowInserts(
      ["service_order_certificate_link", "billing_document"],
      () =>
        Promise.all([
          linkJob(x, job),
          call({
            path: "/documents",
            method: "POST",
            body: { mode: "single", jobIds: [job] },
          }),
        ]),
    );

    const linkWon = linked.status === 200;
    const billWon = billed.status === 201;
    expect([linkWon, billWon].filter(Boolean)).toHaveLength(1);
    if (linkWon) {
      expect(billed.body.code).toBe("billing_jobs_in_service_order");
      expect(await documentsOf(a.orgId)).toEqual([]);
    } else {
      expect(linked.body.code).toBe("service_order_certificate_already_billed");
      expect(await linksOf(job)).toEqual([]);
    }
  });
});
