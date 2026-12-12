/**
 * certificate-issued-send.int.spec.ts — the automatic send on "Certificado
 * aprovado" fires when the certificate is ISSUED (spec §3.6).
 *
 * The approval moves a calibration REVIEW → GENERATING_PDF; the worker's
 * render (`complete_render`) makes it APPROVED and writes its ISSUED event.
 * The order's billing refuses a GENERATING_PDF calibration as pending, so the
 * milestone is evaluated from the ISSUED event: right after an in-process
 * render (`afterLocalRun` of the approval's dispatch) and by the
 * `automatic-send` cron (worker renders). Each order of the calibration is
 * evaluated once per calibration (one audit row naming it).
 *
 * Real Postgres, the real approval command and the real worker transition
 * (`processBackgroundJob` on a certificate whose PDF is already stored: the
 * replay path, no Gotenberg); only the session, the queue dispatch and the
 * notifications are mocked.
 *
 *   REQ-AUTOSEND-ISSUED-1  POST /jobs (from the order) → approve → render
 *                          completion → the in-process hook writes exactly one
 *                          ISSUED document with the quote and the calibration;
 *                          a redelivered render, the hook again and the cron
 *                          write nothing more
 *   REQ-AUTOSEND-ISSUED-2  rendered by the worker, the cron fires it; before
 *                          the render nothing is evaluated; a second run is
 *                          a no-op
 *   REQ-AUTOSEND-ISSUED-3  an order with two calibrations: the first issuance
 *                          is deferred (the second is pending, not final), the
 *                          second issuance bills both
 *   REQ-AUTOSEND-ISSUED-4  the normal flow: the certificate is issued while the
 *                          order is still in calibration (deferred, nothing
 *                          written); the order moves to ready_for_pickup and
 *                          the cron writes exactly one document
 *   REQ-AUTOSEND-ISSUED-5  the pending calibration is canceled: the cron bills
 *                          the order with the issued one
 *   REQ-AUTOSEND-ISSUED-6  a quote item that may repeat the calibration: the
 *                          automatic send leaves the order to a person
 *                          (skipped_review_needed, once, nothing written);
 *                          readiness shows the lines and the warning; "Enviar"
 *                          bills it and closes the pair in its transaction
 *                          (the cron sends nothing more)
 *   REQ-AUTOSEND-ISSUED-7  an issuance with nobody to act as gets a final
 *                          `failed` audit row naming why, and leaves the cron
 *   REQ-AUTOSEND-ISSUED-8  the hook and the cron agree on amendments: neither
 *                          evaluates an issued amendment
 *   REQ-AUTOSEND-ISSUED-9  fairness: with a batch of one, an order stuck for
 *                          review never starves a deferred order that became
 *                          billable (rotation by last evaluation)
 *   REQ-AUTOSEND-ISSUED-10 a large order left for review is evaluated ONCE a run
 *                          for all its calibrations; while nothing it reads
 *                          changes its send does not run again (no lock), but
 *                          a day after its send last ran it runs once anyway,
 *                          unchanged runs in between notwithstanding; once its
 *                          quote is corrected it is sent
 *   REQ-AUTOSEND-ISSUED-11 a refusal a person fixes (the customer has no CNPJ)
 *                          is deferred, not final: filled in, the cron sends
 *   REQ-AUTOSEND-ISSUED-12 the audit rows and the open-order row commit
 *                          together: a failure writing the second leaves
 *                          neither, so the cron finds the pair again
 *   REQ-AUTOSEND-ISSUED-13 a transient database error (a deadlock) is
 *                          deferred_retry, retried on the next run and sent;
 *                          a real error stays final (failed)
 *   REQ-AUTOSEND-ISSUED-14 an evaluation that fails still moves the order to
 *                          the back of the rotation: it never holds the batch
 *   REQ-AUTOSEND-ISSUED-15 an open order canceled, or closed with no revenue,
 *                          leaves the automation: the cron settles it
 *                          (skipped_blocked) and its row goes
 *   REQ-AUTOSEND-ISSUED-16 closing an open order with its billing document
 *                          settles its automatic send in the close's
 *                          transaction (the cron sends nothing more)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jobCreateResponseSchema } from "@calibra-facil/contracts";
import { db } from "@calibra-facil/db";
import {
  automaticSendAuditLog,
  automaticSendOpenOrder,
  billingDocument,
  billingDocumentItem,
  calibrationJob,
  calibrationMethod,
  customer,
  issuedCertificateSnapshot,
  issuedCertificateStatusEvent,
  member,
  service,
  serviceOrder,
  serviceOrderQuote,
  serviceOrderQuoteItem,
  user,
  automaticSendRule,
} from "@calibra-facil/db/schema";
import { processBackgroundJob, type Env } from "@calibra-facil/jobs-core";
import { ENGINE_VERSION } from "@calibra-facil/math-engine";
import { asc, eq } from "drizzle-orm";
import { loginAs } from "../../../test/integration/setup";
import { truncateAll } from "../../../test/integration/db";
import {
  SERVICE_PRICE_CENTS,
  seedBillableOrder,
  seedBillingLab,
  type BillingLab,
} from "../../../test/integration/billing-fixtures";
import { setJobStatus } from "../../../test/integration/job-fixtures";
import { organizationOf } from "../../../test/integration/organization-of";
import { withStatusRepair } from "../../../test/integration/state-fixtures";
import { approveJob } from "../jobs/commands/approve-job";
import { jobsRouter } from "../jobs/routes/jobs";
import { serviceOrdersRouter } from "../service-orders/routes/service-orders";
import {
  issuedCertificateFinanceSend,
  sweepIssuedCertificateAutomaticSends,
  type IssuedCertificateOrderSend,
} from "./certificate-issued-send";
import { financeRouter } from "./routes/index";

const mocks = vi.hoisted(() => ({
  enqueue: vi.fn(async () => ({ messageId: "test-job" })),
  /** How many open-order writes fail next (a connection dropped mid-way). */
  failRecord: 0,
  /** Orders whose fingerprint read fails on every run. */
  failFingerprintOf: new Set<number>(),
  /** Errors the next `withOrg` calls (the send's transaction) throw. */
  withOrgFailures: new Array<Error>(),
}));

vi.mock("../../lib/background-jobs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/background-jobs")>()),
  enqueueBackgroundJob: mocks.enqueue,
}));
vi.mock("./automatic-send-open-order", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("./automatic-send-open-order")>();
  return {
    ...actual,
    recordAutomaticSendEvaluation: async (
      ...args: Parameters<typeof actual.recordAutomaticSendEvaluation>
    ) => {
      if (mocks.failRecord > 0) {
        mocks.failRecord -= 1;
        throw new Error("Connection terminated unexpectedly (injected)");
      }
      return actual.recordAutomaticSendEvaluation(...args);
    },
    automaticSendInputFingerprint: async (
      ...args: Parameters<typeof actual.automaticSendInputFingerprint>
    ) => {
      if (mocks.failFingerprintOf.has(args[2])) {
        throw new Error("fingerprint read failed (injected)");
      }
      return actual.automaticSendInputFingerprint(...args);
    },
  };
});
vi.mock("../../lib/org-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../lib/org-context")>();
  return {
    ...actual,
    withOrg: async (...args: Parameters<typeof actual.withOrg>) => {
      const failure = mocks.withOrgFailures.shift();
      if (failure) throw failure;
      return actual.withOrg(...args);
    },
  };
});
vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}));

const JSON_HEADERS = { "content-type": "application/json" };
const CHECKER = "user-autosend-checker";
const QUOTE_CENTS = 30_000;

/** A billing lab whose service runs a published method (so POST /jobs works) and a second admin who approves. */
async function lab(): Promise<BillingLab> {
  const a = await seedBillingLab("org-a");
  const [method] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationMethod)
      .values({
        organizationId: a.orgId,
        assetTypeId: a.assetTypeId,
        name: "Metodo de teste",
        version: 1,
        status: "PUBLISHED",
        dataFields: [],
        variableBindings: [],
        formulas: [],
        measurementModels: [],
        validations: [],
        uncertaintyParams: [],
        methodFingerprint: "test-fp-autosend-0001",
        compiledMethod: {
          methodFingerprint: "test-fp-autosend-0001",
          normalizedMethodJson: "{}",
          engine: {
            version: ENGINE_VERSION,
            optionsFingerprint: "test-opts-autosend-0001",
          },
        },
        methodEngine: {
          version: ENGINE_VERSION,
          optionsFingerprint: "test-opts-autosend-0001",
        },
        publicationEvidence: { publishedAt: "2026-01-01T00:00:00.000Z" },
        createdBy: a.userId,
      })
      .returning({ id: calibrationMethod.id }),
  );
  if (!method) throw new Error("lab: method insert failed");
  await db
    .update(service)
    .set({ methodId: method.id })
    .where(eq(service.id, a.serviceId));
  await db
    .insert(user)
    .values({ id: CHECKER, name: CHECKER, email: `${CHECKER}@lab.test` });
  await db.insert(member).values({
    id: `member-${CHECKER}`,
    organizationId: a.orgId,
    userId: CHECKER,
    role: "admin",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
  await db.insert(automaticSendRule).values({
    organizationId: a.orgId,
    milestone: "certificate_approved",
    createdByUserId: a.userId,
  });
  loginAs({ userId: a.userId, organizationId: a.orgId });
  return a;
}

/** An order (ready for pickup unless told) with an approved quote of one line. */
async function readyOrder(
  a: BillingLab,
  number: string,
  options: {
    status?: (typeof serviceOrder.$inferInsert)["status"];
    quoteItem?: string;
  } = {},
) {
  const order = await seedBillableOrder(a, {
    number,
    status: options.status ?? "ready_for_pickup",
    totalApprovedCents: QUOTE_CENTS,
  });
  const [quote] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrderQuote)
      .values({
        organizationId: organizationOf("service_order", order),
        serviceOrderId: order,
        quoteNumber: `ORC-${order}`,
        version: 1,
        status: "approved",
        totalCents: QUOTE_CENTS,
        createdByUserId: a.userId,
      })
      .returning({ id: serviceOrderQuote.id }),
  );
  if (!quote) throw new Error("readyOrder: quote insert failed");
  await db.insert(serviceOrderQuoteItem).values({
    organizationId: organizationOf("service_order_quote", quote.id),
    quoteId: quote.id,
    type: "service",
    description: options.quoteItem ?? "Reparo da célula",
    quantity: 1,
    unit: "un",
    unitPriceCents: QUOTE_CENTS,
    totalPriceCents: QUOTE_CENTS,
    sortOrder: 0,
  });
  return order;
}

/** "Abrir calibração" (POST /jobs with sourceServiceOrderId), then in REVIEW. */
async function openForReview(a: BillingLab, serviceOrderId: number) {
  const res = await jobsRouter.request("/", {
    method: "POST",
    headers: { ...JSON_HEADERS, "x-active-unit-id": String(a.unitId) },
    body: JSON.stringify({
      assetId: a.assetId,
      serviceId: a.serviceId,
      sourceServiceOrderId: serviceOrderId,
    }),
  });
  expect(res.status).toBe(201);
  const created = jobCreateResponseSchema.parse(await res.json());
  await setJobStatus(created.id, "REVIEW");
  return created.id;
}

async function approve(a: BillingLab, jobId: number) {
  const result = await approveJob({
    jobId,
    actor: {
      kind: "user",
      member: {
        id: `member-${CHECKER}`,
        role: "admin",
        organizationId: a.orgId,
        organizationType: "LAB",
        userId: CHECKER,
        activeUnitId: a.unitId,
        activeUnitName: "Matriz",
        accessibleUnitIds: [a.unitId],
        accessibleUnits: [],
        selectedUnitScope: "all",
        canAccessAllUnits: true,
        unitRole: null,
      },
    },
    values: {},
    metadata: {},
    completion: { kind: "generate_certificate_pdf", integrationsEnv: {} },
  });
  expect(result.status).toBe("approved");
}

/** The hook the approval handed to the in-process dispatch of `jobId`'s render. */
function afterLocalRunOf(jobId: number): () => Promise<void> {
  const call = mocks.enqueue.mock.calls.find(
    (args: unknown[]) => Reflect.get(Object(args[0]), "jobId") === jobId,
  );
  const hook: unknown = Reflect.get(Object(call?.[1]), "afterLocalRun");
  if (typeof hook !== "function") {
    throw new Error(`no afterLocalRun for job ${jobId}`);
  }
  return async () => {
    await hook();
  };
}

const WORKER_ENV = (): Env => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return {
    DATABASE_URL: url,
    CERTIFICATES_BUCKET: { get: async () => null, put: async () => undefined },
    MEDIA_BUCKET: { get: async () => null, put: async () => undefined },
  };
};

/**
 * The worker's render completion: the certificate PDF is stored (its snapshot
 * row), then the certificate message runs `complete_render`
 * (GENERATING_PDF → APPROVED and the ISSUED event, one transaction).
 */
async function completeRender(a: BillingLab, jobId: number) {
  await db.insert(issuedCertificateSnapshot).values({
    organizationId: a.orgId,
    jobId,
    certificateNumber: `CERT-${jobId}`,
    pdfR2Key: `org/${a.orgId}/certificates/${jobId}.pdf`,
    pdfSha256: "a".repeat(64),
    inputDataSnapshot: {},
    issuedBy: CHECKER,
    renderPipeline: "FIXED_LAYOUT",
  });
  await processBackgroundJob(WORKER_ENV(), { jobId, userId: CHECKER });
}

async function jobStatus(jobId: number) {
  const [row] = await db
    .select({ status: calibrationJob.status })
    .from(calibrationJob)
    .where(eq(calibrationJob.id, jobId));
  return row?.status;
}

async function liveDocuments(orgId: string) {
  return (
    await db
      .select({
        id: billingDocument.id,
        status: billingDocument.status,
        totalCents: billingDocument.totalCents,
      })
      .from(billingDocument)
      .where(eq(billingDocument.organizationId, orgId))
  ).filter((doc) => doc.status !== "VOID");
}

async function itemsOf(documentId: number) {
  return db
    .select({
      jobId: billingDocumentItem.jobId,
      description: billingDocumentItem.description,
      totalCents: billingDocumentItem.totalCents,
    })
    .from(billingDocumentItem)
    .where(eq(billingDocumentItem.documentId, documentId))
    .orderBy(asc(billingDocumentItem.sortOrder), asc(billingDocumentItem.id));
}

async function auditRows() {
  return db
    .select({
      serviceOrderId: automaticSendAuditLog.serviceOrderId,
      calibrationJobId: automaticSendAuditLog.calibrationJobId,
      milestone: automaticSendAuditLog.milestone,
      outcome: automaticSendAuditLog.outcome,
      reason: automaticSendAuditLog.reason,
    })
    .from(automaticSendAuditLog)
    .orderBy(asc(automaticSendAuditLog.id));
}

async function pointerOf(serviceOrderId: number) {
  const [row] = await db
    .select({ billingDocumentId: serviceOrder.billingDocumentId })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, serviceOrderId));
  return row?.billingDocumentId ?? null;
}

/** The send exports to the ERP after the commit; this lab has none. */
const NO_INTEGRATION = "Nenhuma integração ERP ativa encontrada";

/** The order's status through the real PATCH (`set_status`), as the lab moves it. */
async function moveOrder(serviceOrderId: number, status: string) {
  const res = await serviceOrdersRouter.request(
    `/${serviceOrderId}`,
    {
      method: "PATCH",
      headers: JSON_HEADERS,
      body: JSON.stringify({ status }),
    },
    {},
  );
  expect(res.status, await res.clone().text()).toBe(200);
}

async function orderStatus(serviceOrderId: number) {
  const [row] = await db
    .select({ status: serviceOrder.status })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, serviceOrderId));
  return row?.status;
}

function sweep() {
  return sweepIssuedCertificateAutomaticSends({ env: {}, graceMinutes: 0 });
}

/** One cron run with a batch of one (fairness). */
function sweepOfOne() {
  return sweepIssuedCertificateAutomaticSends({
    env: {},
    graceMinutes: 0,
    batchSize: 1,
  });
}

/** The open automatic-send orders (latest evaluation not final). */
async function openOrders() {
  return db
    .select({
      serviceOrderId: automaticSendOpenOrder.serviceOrderId,
      outcome: automaticSendOpenOrder.outcome,
    })
    .from(automaticSendOpenOrder)
    .orderBy(asc(automaticSendOpenOrder.id));
}

/** The real send, counting how often it runs (each run locks the order). */
function countingSend() {
  const real = issuedCertificateFinanceSend({});
  const counter = { calls: 0 };
  const send: IssuedCertificateOrderSend = async (params) => {
    counter.calls += 1;
    return real(params);
  };
  return { counter, send };
}

/** Issued by the worker (no in-process hook): the cron finds it. */
async function issueByWorker(a: BillingLab, jobId: number) {
  await approve(a, jobId);
  await completeRender(a, jobId);
}

describe("the automatic send fires on the certificate's issuance (spec §3.6)", () => {
  beforeEach(async () => {
    await truncateAll();
    mocks.enqueue.mockClear();
    mocks.failRecord = 0;
    mocks.failFingerprintOf.clear();
    mocks.withOrgFailures.length = 0;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("REQ-AUTOSEND-ISSUED-1 [HIGH RISK]: POST /jobs → approve → render completion: the in-process hook writes ONE issued document with the quote and the calibration; a redelivered render, the hook again and the cron write nothing more", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-1");
    const jobId = await openForReview(a, order);

    await approve(a, jobId);
    expect(await jobStatus(jobId)).toBe("GENERATING_PDF");
    // Not issued yet: the hook evaluates nothing (no row, no document).
    await afterLocalRunOf(jobId)();
    expect(await auditRows()).toEqual([]);
    expect(await liveDocuments(a.orgId)).toEqual([]);

    await completeRender(a, jobId);
    expect(await jobStatus(jobId)).toBe("APPROVED");
    await afterLocalRunOf(jobId)();

    const docs = await liveDocuments(a.orgId);
    expect(docs).toEqual([
      {
        id: expect.any(Number),
        status: "ISSUED",
        totalCents: QUOTE_CENTS + SERVICE_PRICE_CENTS,
      },
    ]);
    const documentId = docs[0]!.id;
    expect(await itemsOf(documentId)).toEqual([
      { jobId: null, description: "Reparo da célula", totalCents: QUOTE_CENTS },
      {
        jobId,
        description: `Calibracao ${a.orgId}`,
        totalCents: SERVICE_PRICE_CENTS,
      },
    ]);
    expect(await pointerOf(order)).toBe(documentId);
    // The document is written; the export after it finds no ERP here: the
    // order is billed, which the audit says (not `failed`).
    expect(await auditRows()).toEqual([
      {
        serviceOrderId: order,
        calibrationJobId: jobId,
        milestone: "certificate_approved",
        outcome: "sent_without_integration",
        reason: NO_INTEGRATION,
      },
    ]);

    // A redelivered render is a no-op; the hook and the cron see the row.
    await processBackgroundJob(WORKER_ENV(), { jobId, userId: CHECKER });
    await afterLocalRunOf(jobId)();
    const swept = await sweepIssuedCertificateAutomaticSends({
      env: {},
      graceMinutes: 0,
    });
    expect(swept).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
    expect(await auditRows()).toHaveLength(1);
  });

  it("REQ-AUTOSEND-ISSUED-2 [HIGH RISK]: rendered by the worker, the cron fires it once; before the render it evaluates nothing", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-2");
    const jobId = await openForReview(a, order);
    await approve(a, jobId);

    expect(
      await sweepIssuedCertificateAutomaticSends({ env: {}, graceMinutes: 0 }),
    ).toEqual({ candidates: 0, evaluated: 0, unchanged: 0, failures: 0 });

    await completeRender(a, jobId);
    expect(
      await sweepIssuedCertificateAutomaticSends({ env: {}, graceMinutes: 0 }),
    ).toEqual({ candidates: 1, evaluated: 1, unchanged: 0, failures: 0 });
    const docs = await liveDocuments(a.orgId);
    expect(docs).toHaveLength(1);
    expect((await itemsOf(docs[0]!.id)).map((item) => item.jobId)).toEqual([
      null,
      jobId,
    ]);

    expect(
      await sweepIssuedCertificateAutomaticSends({ env: {}, graceMinutes: 0 }),
    ).toEqual({ candidates: 0, evaluated: 0, unchanged: 0, failures: 0 });
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
    expect(await auditRows()).toHaveLength(1);
  });

  it("REQ-AUTOSEND-ISSUED-3: an order with two calibrations bills when the last one is issued; the first issuance is deferred (the other is pending)", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-3");
    const first = await openForReview(a, order);
    const second = await openForReview(a, order);

    await approve(a, first);
    await completeRender(a, first);
    await afterLocalRunOf(first)();
    expect(await liveDocuments(a.orgId)).toEqual([]);
    const [deferred] = await auditRows();
    expect(deferred).toMatchObject({
      serviceOrderId: order,
      calibrationJobId: first,
      outcome: "deferred_calibrations_pending",
    });
    expect(deferred?.reason).toContain("ainda não foi aprovada");
    // Still pending: the cron leaves the pair alone (one row, not one a run).
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    expect(await auditRows()).toHaveLength(1);

    await approve(a, second);
    await completeRender(a, second);
    await afterLocalRunOf(second)();

    const docs = await liveDocuments(a.orgId);
    expect(docs).toHaveLength(1);
    expect(
      (await itemsOf(docs[0]!.id))
        .map((item) => item.jobId)
        .slice(1)
        .toSorted(),
    ).toEqual([first, second].toSorted());
    // ONE evaluation of the order for both calibrations: the issuance and the
    // pair left open by the first one get the same outcome, and the order is
    // no longer open.
    expect(
      (await auditRows()).map((row) => [row.calibrationJobId, row.outcome]),
    ).toEqual([
      [first, "deferred_calibrations_pending"],
      [first, "sent_without_integration"],
      [second, "sent_without_integration"],
    ]);
    expect(await openOrders()).toEqual([]);
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
  });

  it("REQ-AUTOSEND-ISSUED-4 [HIGH RISK]: issued while the order is still in calibration, the send waits; the order moves to ready_for_pickup and the cron writes exactly ONE document", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-4", {
      status: "awaiting_calibration",
    });
    const jobId = await openForReview(a, order);
    await approve(a, jobId);
    await completeRender(a, jobId);
    await afterLocalRunOf(jobId)();

    expect(await liveDocuments(a.orgId)).toEqual([]);
    expect(await auditRows()).toEqual([
      {
        serviceOrderId: order,
        calibrationJobId: jobId,
        milestone: "certificate_approved",
        outcome: "deferred_order_not_ready",
        reason: "Ordem de serviço não está pronta para faturamento",
      },
    ]);
    // Not billable yet: the cron does not even list it.
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });

    if ((await orderStatus(order)) !== "calibration_in_progress") {
      await moveOrder(order, "calibration_in_progress");
    }
    await moveOrder(order, "awaiting_final_review");
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    await moveOrder(order, "ready_for_pickup");

    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    const docs = await liveDocuments(a.orgId);
    expect(docs).toEqual([
      {
        id: expect.any(Number),
        status: "ISSUED",
        totalCents: QUOTE_CENTS + SERVICE_PRICE_CENTS,
      },
    ]);
    expect(await pointerOf(order)).toBe(docs[0]!.id);
    expect((await itemsOf(docs[0]!.id)).map((item) => item.jobId)).toEqual([
      null,
      jobId,
    ]);
    expect((await auditRows()).map((row) => row.outcome)).toEqual([
      "deferred_order_not_ready",
      "sent_without_integration",
    ]);

    // Idempotent: later runs, the hook again and a delivery write nothing.
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    await afterLocalRunOf(jobId)();
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
    expect(await auditRows()).toHaveLength(2);
  });

  it("REQ-AUTOSEND-ISSUED-5 [HIGH RISK]: the order's pending calibration is canceled: the cron bills the order with the issued one", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-5");
    const issued = await openForReview(a, order);
    const pending = await openForReview(a, order);

    await approve(a, issued);
    await completeRender(a, issued);
    await afterLocalRunOf(issued)();
    expect((await auditRows()).map((row) => row.outcome)).toEqual([
      "deferred_calibrations_pending",
    ]);
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });

    await setJobStatus(pending, "CANCELED");
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    const docs = await liveDocuments(a.orgId);
    expect(docs).toHaveLength(1);
    expect((await itemsOf(docs[0]!.id)).map((item) => item.jobId)).toEqual([
      null,
      issued,
    ]);
    expect((await auditRows()).map((row) => row.outcome)).toEqual([
      "deferred_calibrations_pending",
      "sent_without_integration",
    ]);
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
  });

  it("REQ-AUTOSEND-ISSUED-6 [HIGH RISK]: a quote item that may repeat the calibration: the automatic send leaves it to a person (once), readiness shows every line and the warning, Enviar bills it", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-6", {
      quoteItem: "Calibração do instrumento",
    });
    const jobId = await openForReview(a, order);
    await approve(a, jobId);
    await completeRender(a, jobId);
    await afterLocalRunOf(jobId)();

    expect(await liveDocuments(a.orgId)).toEqual([]);
    const [skipped] = await auditRows();
    expect(skipped).toMatchObject({
      serviceOrderId: order,
      calibrationJobId: jobId,
      outcome: "skipped_review_needed",
    });
    expect(skipped?.reason).toContain(
      "Confira: o orçamento pode já incluir a calibração",
    );
    // Not final, but nothing changed: the cron neither sends nor re-audits it.
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 0,
      unchanged: 1,
      failures: 0,
    });
    expect(await auditRows()).toHaveLength(1);
    expect(await liveDocuments(a.orgId)).toEqual([]);

    const readiness = await financeRouter.request(
      "/billing-readiness",
      { method: "GET", headers: JSON_HEADERS },
      {},
    );
    const row = (await readiness.json()).data.find(
      (item: { serviceOrderId: number }) => item.serviceOrderId === order,
    );
    expect(row.readinessStatus).toBe("READY");
    expect(row.warnings).toEqual([
      {
        code: "QUOTE_MAY_INCLUDE_CALIBRATION",
        label: expect.stringContaining('item "Calibração do instrumento"'),
      },
    ]);
    expect(row.lines).toEqual([
      {
        kind: "own",
        description: "Calibração do instrumento",
        jobNumber: null,
        quantity: 1,
        unitPriceCents: QUOTE_CENTS,
        totalCents: QUOTE_CENTS,
        currency: "BRL",
      },
      {
        kind: "calibration",
        description: `Calibracao ${a.orgId}`,
        jobNumber: expect.any(String),
        quantity: 1,
        unitPriceCents: SERVICE_PRICE_CENTS,
        totalCents: SERVICE_PRICE_CENTS,
        currency: "BRL",
      },
    ]);

    // A person reviews and sends it: "Enviar" is not held back.
    const sent = await financeRouter.request(
      "/billing-readiness/send",
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ serviceOrderIds: [order] }),
      },
      {},
    );
    expect((await sent.json()).data[0]).toMatchObject({
      ok: true,
      exportStatus: "not_configured",
    });
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
    // "Enviar" closed the pair and the order in its own transaction: a final
    // row naming the person's send, no open row, so the cron sends nothing.
    const afterSend = await auditRows();
    expect(afterSend.map((r) => r.outcome)).toEqual([
      "skipped_review_needed",
      "skipped_already_sent",
    ]);
    expect(afterSend[1]?.reason).toContain(
      'Faturada por uma pessoa ("Enviar")',
    );
    expect(await openOrders()).toEqual([]);
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
  });

  it("REQ-AUTOSEND-ISSUED-7: an issuance with nobody to act as gets a final failed row saying why, and leaves the cron", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-7");
    const jobId = await openForReview(a, order);
    // An issuance with no actor on record (a backfilled event, a job whose
    // approver is unknown): issued with neither an event actor nor an approver.
    await setJobStatus(jobId, "APPROVED");
    await withStatusRepair((tx) =>
      tx
        .update(calibrationJob)
        .set({ approvedBy: null })
        .where(eq(calibrationJob.id, jobId)),
    );
    const [certificate] = await db
      .insert(issuedCertificateSnapshot)
      .values({
        organizationId: a.orgId,
        jobId,
        certificateNumber: `CERT-${jobId}`,
        pdfR2Key: `org/${a.orgId}/certificates/${jobId}.pdf`,
        pdfSha256: "a".repeat(64),
        inputDataSnapshot: {},
        issuedBy: CHECKER,
        renderPipeline: "FIXED_LAYOUT",
      })
      .returning({ id: issuedCertificateSnapshot.id });
    await db.insert(issuedCertificateStatusEvent).values({
      organizationId: a.orgId,
      certificateId: certificate!.id,
      jobId,
      event: "ISSUED",
      source: "migration",
      actorUserId: null,
    });

    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    const [row] = await auditRows();
    expect(row).toMatchObject({
      serviceOrderId: order,
      calibrationJobId: jobId,
      outcome: "failed",
    });
    expect(row?.reason).toContain("Sem usuário para registrar");
    expect(await liveDocuments(a.orgId)).toEqual([]);
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
  });

  it("REQ-AUTOSEND-ISSUED-8: the hook and the cron agree on amendments: an issued amendment is evaluated by neither", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-8");
    const original = await openForReview(a, order);
    const amendment = await openForReview(a, order);
    await withStatusRepair((tx) =>
      tx
        .update(calibrationJob)
        .set({ supersedesId: original })
        .where(eq(calibrationJob.id, amendment)),
    );
    // The original was issued before (no event here: only the amendment's
    // issuance is under test); the amendment's render supersedes it.
    await setJobStatus(original, "APPROVED");

    await approve(a, amendment);
    await completeRender(a, amendment);
    await afterLocalRunOf(amendment)();
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    expect(await auditRows()).toEqual([]);
    expect(await liveDocuments(a.orgId)).toEqual([]);
  });
  it("REQ-AUTOSEND-ISSUED-9 [HIGH RISK]: an order stuck for review never starves another: with a batch of one, a deferred order that became billable is sent within two runs", async () => {
    const a = await lab();
    const stuck = await readyOrder(a, "OS-AS-9A", {
      quoteItem: "Calibração do instrumento",
    });
    const stuckJob = await openForReview(a, stuck);
    await approve(a, stuckJob);
    await completeRender(a, stuckJob);
    await afterLocalRunOf(stuckJob)();

    const waiting = await readyOrder(a, "OS-AS-9B", {
      status: "awaiting_calibration",
    });
    const waitingJob = await openForReview(a, waiting);
    await approve(a, waitingJob);
    await completeRender(a, waitingJob);
    await afterLocalRunOf(waitingJob)();
    expect(await openOrders()).toEqual([
      { serviceOrderId: stuck, outcome: "skipped_review_needed" },
      { serviceOrderId: waiting, outcome: "deferred_order_not_ready" },
    ]);

    if ((await orderStatus(waiting)) !== "calibration_in_progress") {
      await moveOrder(waiting, "calibration_in_progress");
    }
    await moveOrder(waiting, "awaiting_final_review");
    await moveOrder(waiting, "ready_for_pickup");

    // The stuck order was evaluated first (the oldest): the first run looks
    // at it (unchanged, to the back of the rotation), the second at the other.
    const runs = [await sweepOfOne()];
    expect(await pointerOf(waiting)).toBeNull();
    runs.push(await sweepOfOne());
    expect(await pointerOf(waiting)).not.toBeNull();
    expect(await pointerOf(stuck)).toBeNull();
    expect(runs).toEqual([
      { candidates: 1, evaluated: 0, unchanged: 1, failures: 0 },
      { candidates: 1, evaluated: 1, unchanged: 0, failures: 0 },
    ]);
    expect(await openOrders()).toEqual([
      { serviceOrderId: stuck, outcome: "skipped_review_needed" },
    ]);
  });

  it("REQ-AUTOSEND-ISSUED-10 [HIGH RISK]: a large order left for review is evaluated ONCE a run for all its calibrations, its send does not run again while nothing changes (once a day anyway), and once the quote is corrected it is sent", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-10", {
      quoteItem: "Calibração conforme lista",
    });
    const jobs = [
      await openForReview(a, order),
      await openForReview(a, order),
      await openForReview(a, order),
    ];
    for (const jobId of jobs) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- issued one after another, as the worker does.
      await issueByWorker(a, jobId);
    }
    const { counter, send } = countingSend();
    const start = Date.now();
    /** The cron's clock, `hours` after the first run. */
    const at = (hours: number) => new Date(start + hours * 60 * 60_000);
    let clock = at(0);
    const run = (now: Date = clock) =>
      sweepIssuedCertificateAutomaticSends({
        env: {},
        graceMinutes: 0,
        send,
        now,
      });

    // Three issued calibrations, one order: one send, one row per calibration.
    expect(await run()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect(counter.calls).toBe(1);
    expect(
      (await auditRows()).map((row) => [row.calibrationJobId, row.outcome]),
    ).toEqual(jobs.map((jobId) => [jobId, "skipped_review_needed"]));

    // Nothing changed: no send (no lock on the order or its calibrations).
    for (let again = 0; again < 3; again++) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one cron run after another.
      expect(await run()).toEqual({
        candidates: 1,
        evaluated: 0,
        unchanged: 1,
        failures: 0,
      });
    }
    expect(counter.calls).toBe(1);
    expect(await auditRows()).toHaveLength(3);

    // The cron keeps looking all day (every 3 h here; each look moves the
    // order to the back of the rotation) and never sends while nothing
    // changed...
    for (const hours of [3, 6, 9, 12, 15, 18, 21, 23.75]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- one cron run after another.
      expect(await run(at(hours)), `${hours} h`).toEqual({
        candidates: 1,
        evaluated: 0,
        unchanged: 1,
        failures: 0,
      });
    }
    expect(counter.calls).toBe(1);
    // ...until a day after its send last ran: the safety net sends it once
    // (still for review: no new row), and its clock restarts.
    expect(await run(at(24.25))).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect(counter.calls).toBe(2);
    expect(await auditRows()).toHaveLength(3);
    expect(await liveDocuments(a.orgId)).toEqual([]);
    expect(await run(at(27))).toEqual({
      candidates: 1,
      evaluated: 0,
      unchanged: 1,
      failures: 0,
    });
    expect(counter.calls).toBe(2);
    clock = at(28);

    // The lab corrects the quote: the next run sees it and sends the order.
    await db
      .update(serviceOrderQuoteItem)
      .set({ description: "Reparo da célula" })
      .where(
        eq(serviceOrderQuoteItem.description, "Calibração conforme lista"),
      );
    expect(await run()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect(counter.calls).toBe(3);
    const docs = await liveDocuments(a.orgId);
    expect(docs).toEqual([
      {
        id: expect.any(Number),
        status: "ISSUED",
        totalCents: QUOTE_CENTS + 3 * SERVICE_PRICE_CENTS,
      },
    ]);
    expect(
      (await auditRows())
        .slice(3)
        .map((row) => [row.calibrationJobId, row.outcome]),
    ).toEqual(jobs.map((jobId) => [jobId, "sent_without_integration"]));
    expect(await openOrders()).toEqual([]);
    expect(await run()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    expect(counter.calls).toBe(3);
  });

  it("REQ-AUTOSEND-ISSUED-11: a refusal a person fixes (the customer has no CNPJ) is deferred, not final: once the tax id is filled in, the cron sends the order", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-11");
    await db
      .update(customer)
      .set({ taxId: null })
      .where(eq(customer.id, a.customerId));
    const jobId = await openForReview(a, order);
    await approve(a, jobId);
    await completeRender(a, jobId);
    await afterLocalRunOf(jobId)();

    expect(await liveDocuments(a.orgId)).toEqual([]);
    expect(await auditRows()).toEqual([
      {
        serviceOrderId: order,
        calibrationJobId: jobId,
        milestone: "certificate_approved",
        outcome: "deferred_blocked",
        reason: "CPF/CNPJ do cliente ausente",
      },
    ]);
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 0,
      unchanged: 1,
      failures: 0,
    });

    await db
      .update(customer)
      .set({ taxId: "12345678000190" })
      .where(eq(customer.id, a.customerId));
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
    expect((await auditRows()).map((row) => row.outcome)).toEqual([
      "deferred_blocked",
      "sent_without_integration",
    ]);
    expect(await openOrders()).toEqual([]);
  });
  it("REQ-AUTOSEND-ISSUED-12 [HIGH RISK]: the audit rows and the open-order row commit together: a connection lost writing the open row leaves neither, and the cron finds the pair again", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-12", {
      status: "awaiting_calibration",
    });
    const jobId = await openForReview(a, order);
    await approve(a, jobId);
    await completeRender(a, jobId);
    // The hook's evaluation is deferred (the order is not ready), and the
    // connection drops while it writes the open-order row.
    mocks.failRecord = 1;
    await afterLocalRunOf(jobId)();
    expect(mocks.failRecord).toBe(0);
    expect(await auditRows()).toEqual([]);
    expect(await openOrders()).toEqual([]);

    // Nothing half-written: the pair has no audit row, so the cron evaluates
    // it again and opens the order this time.
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect(await openOrders()).toEqual([
      { serviceOrderId: order, outcome: "deferred_order_not_ready" },
    ]);

    if ((await orderStatus(order)) !== "calibration_in_progress") {
      await moveOrder(order, "calibration_in_progress");
    }
    await moveOrder(order, "awaiting_final_review");
    await moveOrder(order, "ready_for_pickup");
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
    expect((await auditRows()).map((row) => row.outcome)).toEqual([
      "deferred_order_not_ready",
      "sent_without_integration",
    ]);
    expect(await openOrders()).toEqual([]);
  });

  it("REQ-AUTOSEND-ISSUED-13 [HIGH RISK]: a deadlock in the send is deferred_retry (not final) and the next run sends the order, nothing else changed; a real error stays final", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-13A");
    const jobId = await openForReview(a, order);
    await issueByWorker(a, jobId);

    // The send's transaction dies on a deadlock (SQLSTATE 40P01).
    mocks.withOrgFailures.push(
      Object.assign(new Error("deadlock detected"), { code: "40P01" }),
    );
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect(mocks.withOrgFailures).toEqual([]);
    const [retry] = await auditRows();
    expect(retry).toMatchObject({
      serviceOrderId: order,
      calibrationJobId: jobId,
      outcome: "deferred_retry",
    });
    expect(retry?.reason).toContain("40P01");
    expect(await openOrders()).toEqual([
      { serviceOrderId: order, outcome: "deferred_retry" },
    ]);
    expect(await liveDocuments(a.orgId)).toEqual([]);

    // Nothing the send reads changed, but a retry is not gated: sent.
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect(await liveDocuments(a.orgId)).toHaveLength(1);
    expect((await auditRows()).map((row) => row.outcome)).toEqual([
      "deferred_retry",
      "sent_without_integration",
    ]);
    expect(await openOrders()).toEqual([]);

    // A real error (not a database blip) closes the pair: failed, final.
    const other = await readyOrder(a, "OS-AS-13B");
    const otherJob = await openForReview(a, other);
    await issueByWorker(a, otherJob);
    mocks.withOrgFailures.push(new Error("Falha inesperada"));
    expect(await sweep()).toEqual({
      candidates: 1,
      evaluated: 1,
      unchanged: 0,
      failures: 0,
    });
    expect((await auditRows()).at(-1)).toMatchObject({
      serviceOrderId: other,
      outcome: "failed",
      reason: "Falha inesperada",
    });
    expect(await openOrders()).toEqual([]);
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    expect(await pointerOf(other)).toBeNull();
  });

  it("REQ-AUTOSEND-ISSUED-14 [HIGH RISK]: an evaluation that fails on every run still moves to the back of the rotation: with a batch of one, the next order is sent on the following run", async () => {
    const a = await lab();
    const failing = await readyOrder(a, "OS-AS-14A", {
      status: "awaiting_calibration",
    });
    const failingJob = await openForReview(a, failing);
    await approve(a, failingJob);
    await completeRender(a, failingJob);
    await afterLocalRunOf(failingJob)();

    const waiting = await readyOrder(a, "OS-AS-14B", {
      status: "awaiting_calibration",
    });
    const waitingJob = await openForReview(a, waiting);
    await approve(a, waitingJob);
    await completeRender(a, waitingJob);
    await afterLocalRunOf(waitingJob)();
    expect(await openOrders()).toEqual([
      { serviceOrderId: failing, outcome: "deferred_order_not_ready" },
      { serviceOrderId: waiting, outcome: "deferred_order_not_ready" },
    ]);

    for (const order of [failing, waiting]) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- the lab moves one order after the other.
      if ((await orderStatus(order)) !== "calibration_in_progress") {
        // oxlint-disable-next-line eslint/no-await-in-loop -- the lab moves one order after the other.
        await moveOrder(order, "calibration_in_progress");
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- the lab moves one order after the other.
      await moveOrder(order, "awaiting_final_review");
      // oxlint-disable-next-line eslint/no-await-in-loop -- the lab moves one order after the other.
      await moveOrder(order, "ready_for_pickup");
    }
    // The oldest open order's evaluation fails on every run.
    mocks.failFingerprintOf.add(failing);

    const runs = [await sweepOfOne()];
    expect(await pointerOf(waiting)).toBeNull();
    runs.push(await sweepOfOne());
    expect(runs).toEqual([
      { candidates: 1, evaluated: 0, unchanged: 0, failures: 1 },
      { candidates: 1, evaluated: 1, unchanged: 0, failures: 0 },
    ]);
    expect(await pointerOf(waiting)).not.toBeNull();
    expect(await pointerOf(failing)).toBeNull();
    expect(await openOrders()).toEqual([
      { serviceOrderId: failing, outcome: "deferred_order_not_ready" },
    ]);
  });

  it("REQ-AUTOSEND-ISSUED-15: an open order canceled, or closed with no revenue, leaves the automation: the cron settles it with a final skipped_blocked row and deletes its open row", async () => {
    const a = await lab();
    // Canceled while still under evaluation (a stage `cancel` leaves).
    const canceled = await readyOrder(a, "OS-AS-15A", {
      status: "under_evaluation",
    });
    const canceledJob = await openForReview(a, canceled);
    await approve(a, canceledJob);
    await completeRender(a, canceledJob);
    await afterLocalRunOf(canceledJob)();
    // Left for review, then returned condemned: closed with no revenue.
    const condemned = await readyOrder(a, "OS-AS-15B", {
      quoteItem: "Calibração do instrumento",
    });
    const condemnedJob = await openForReview(a, condemned);
    await approve(a, condemnedJob);
    await completeRender(a, condemnedJob);
    await afterLocalRunOf(condemnedJob)();
    expect(await openOrders()).toEqual([
      { serviceOrderId: canceled, outcome: "deferred_order_not_ready" },
      { serviceOrderId: condemned, outcome: "skipped_review_needed" },
    ]);

    const cancel = await serviceOrdersRouter.request(
      `/${canceled}/cancel`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ reason: "Cliente desistiu" }),
      },
      {},
    );
    expect(cancel.status, await cancel.clone().text()).toBe(200);
    await moveOrder(condemned, "delivered");
    const close = await serviceOrdersRouter.request(
      `/${condemned}/close`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ closingReason: "condemned_returned" }),
      },
      {},
    );
    expect(close.status, await close.clone().text()).toBe(200);

    expect(await sweep()).toEqual({
      candidates: 2,
      evaluated: 2,
      unchanged: 0,
      failures: 0,
    });
    expect(await openOrders()).toEqual([]);
    const settled = (await auditRows()).filter(
      (row) => row.outcome === "skipped_blocked",
    );
    expect(
      settled.map((row) => [row.serviceOrderId, row.calibrationJobId]),
    ).toEqual([
      [canceled, canceledJob],
      [condemned, condemnedJob],
    ]);
    expect(settled[0]?.reason).toContain("OS cancelada");
    expect(settled[1]?.reason).toContain("OS encerrada sem faturamento");
    expect(await sweep()).toEqual({
      candidates: 0,
      evaluated: 0,
      unchanged: 0,
      failures: 0,
    });
    expect(await liveDocuments(a.orgId)).toEqual([]);
  });

  it("REQ-AUTOSEND-ISSUED-16: closing an open order with its billing document settles its automatic send in the close's transaction: the cron sends nothing more", async () => {
    const a = await lab();
    const order = await readyOrder(a, "OS-AS-16", {
      quoteItem: "Calibração do instrumento",
    });
    const jobId = await openForReview(a, order);
    await approve(a, jobId);
    await completeRender(a, jobId);
    await afterLocalRunOf(jobId)();
    expect(await openOrders()).toEqual([
      { serviceOrderId: order, outcome: "skipped_review_needed" },
    ]);

    await moveOrder(order, "delivered");
    const close = await serviceOrdersRouter.request(
      `/${order}/close`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          closingReason: "completed_calibrated",
          createBillingDocument: true,
        }),
      },
      {},
    );
    expect(close.status, await close.clone().text()).toBe(200);
    expect(await pointerOf(order)).not.toBeNull();
    expect(await openOrders()).toEqual([]);
    expect((await auditRows()).map((row) => row.outcome)).toEqual([
      "skipped_review_needed",
      "skipped_already_sent",
    ]);
    const { counter, send } = countingSend();
    expect(
      await sweepIssuedCertificateAutomaticSends({
        env: {},
        graceMinutes: 0,
        send,
      }),
    ).toEqual({ candidates: 0, evaluated: 0, unchanged: 0, failures: 0 });
    expect(counter.calls).toBe(0);
  });
});
