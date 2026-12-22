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
import { setCustomerTaxId } from "../../../test/integration/seed";
import { STUB_ENGINE_IDENTITY } from "../../../test/integration/executable-method";
import {
  certifiableMethodSnapshot,
  certifiableReviewJob,
} from "../../../test/integration/certifiable-job";

const mocks = vi.hoisted(() => ({
  enqueue: vi.fn(async (_message: unknown, _options?: unknown) => ({
    messageId: "test-job",
  })),
  failRecord: 0,
  failFingerprintOf: new Set<number>(),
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

async function lab(): Promise<BillingLab> {
  const a = await seedBillingLab("org-a");
  const [method] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationMethod)
      .values({
        organizationId: a.orgId,
        assetTypeId: a.assetTypeId,
        name: "Método de teste",
        version: 1,
        status: "PUBLISHED",
        dataFields: certifiableMethodSnapshot().dataFields,
        variableBindings: [],
        formulas: certifiableMethodSnapshot().formulas,
        measurementModels: [],
        validations: [],
        uncertaintyParams: [],
        methodFingerprint: "test-fp-autosend-0001",
        compiledMethod: {
          methodFingerprint: "test-fp-autosend-0001",
          normalizedMethodJson: "{}",
          engine: STUB_ENGINE_IDENTITY,
        },
        methodEngine: STUB_ENGINE_IDENTITY,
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
  const { data, results, performedAt } = certifiableReviewJob();
  await db
    .update(calibrationJob)
    .set({ data, results, performedAt })
    .where(eq(calibrationJob.id, created.id));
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

const NO_INTEGRATION = "Nenhuma integração ERP ativa encontrada";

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

function sweepOfOne() {
  return sweepIssuedCertificateAutomaticSends({
    env: {},
    graceMinutes: 0,
    batchSize: 1,
  });
}

async function openOrders() {
  return db
    .select({
      serviceOrderId: automaticSendOpenOrder.serviceOrderId,
      outcome: automaticSendOpenOrder.outcome,
    })
    .from(automaticSendOpenOrder)
    .orderBy(asc(automaticSendOpenOrder.id));
}

function countingSend() {
  const real = issuedCertificateFinanceSend({});
  const counter = { calls: 0 };
  const send: IssuedCertificateOrderSend = async (params) => {
    counter.calls += 1;
    return real(params);
  };
  return { counter, send };
}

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
    expect(await auditRows()).toEqual([
      {
        serviceOrderId: order,
        calibrationJobId: jobId,
        milestone: "certificate_approved",
        outcome: "sent_without_integration",
        reason: NO_INTEGRATION,
      },
    ]);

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
      // oxlint-disable-next-line eslint/no-await-in-loop
      await issueByWorker(a, jobId);
    }
    const { counter, send } = countingSend();
    const start = Date.now();
    const at = (hours: number) => new Date(start + hours * 60 * 60_000);
    let clock = at(0);
    const run = (now: Date = clock) =>
      sweepIssuedCertificateAutomaticSends({
        env: {},
        graceMinutes: 0,
        send,
        now,
      });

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

    for (let again = 0; again < 3; again++) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      expect(await run()).toEqual({
        candidates: 1,
        evaluated: 0,
        unchanged: 1,
        failures: 0,
      });
    }
    expect(counter.calls).toBe(1);
    expect(await auditRows()).toHaveLength(3);

    for (const hours of [3, 6, 9, 12, 15, 18, 21, 23.75]) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      expect(await run(at(hours)), `${hours} h`).toEqual({
        candidates: 1,
        evaluated: 0,
        unchanged: 1,
        failures: 0,
      });
    }
    expect(counter.calls).toBe(1);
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
    await setCustomerTaxId(a.orgId, a.customerId, null);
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

    await setCustomerTaxId(a.orgId, a.customerId, "12345678000190");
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
    mocks.failRecord = 1;
    await afterLocalRunOf(jobId)();
    expect(mocks.failRecord).toBe(0);
    expect(await auditRows()).toEqual([]);
    expect(await openOrders()).toEqual([]);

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
      // oxlint-disable-next-line eslint/no-await-in-loop
      if ((await orderStatus(order)) !== "calibration_in_progress") {
        // oxlint-disable-next-line eslint/no-await-in-loop
        await moveOrder(order, "calibration_in_progress");
      }
      // oxlint-disable-next-line eslint/no-await-in-loop
      await moveOrder(order, "awaiting_final_review");
      // oxlint-disable-next-line eslint/no-await-in-loop
      await moveOrder(order, "ready_for_pickup");
    }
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
    const canceled = await readyOrder(a, "OS-AS-15A", {
      status: "under_evaluation",
    });
    const canceledJob = await openForReview(a, canceled);
    await approve(a, canceledJob);
    await completeRender(a, canceledJob);
    await afterLocalRunOf(canceledJob)();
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
