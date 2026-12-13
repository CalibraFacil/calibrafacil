/**
 * order-bills-calibrations.int.spec.ts — "the order bills it" (spec §3.6).
 *
 * A calibration opened from a service order ("Abrir calibração", which writes
 * `calibration_job.source_service_order_id`) or linked to it belongs to the
 * order: the order's one billing document charges the order's own work (the
 * approved quote's items) plus each of its calibrations at the calibration's
 * service price, on both order paths (close with billing, readiness
 * "Enviar"). The calibration is never avulsa.
 *
 * Real DB + real RBAC (only the better-auth session is mocked, see
 * test/integration/setup.ts); every request runs as `calibra_app`. The
 * calibrations are created through POST /jobs with `sourceServiceOrderId`,
 * the request the web's "Abrir calibração" makes.
 *
 *   REQ-OBC-001  a calibration opened from an order is not in eligible-jobs and
 *                POST /documents refuses it (`billing_jobs_in_service_order`)
 *   REQ-OBC-002  close with billing writes ONE document: the quote's items plus
 *                one item per calibration (opened from or linked to the order,
 *                canceled ones left out), total = quote + calibrations
 *   REQ-OBC-003  readiness shows quote + calibrations and the calibrations as
 *                certificate refs; "Enviar" writes the same one document
 *   REQ-OBC-004  an order with no quote but an approved calibration is billable
 *                and bills the calibration
 *   REQ-OBC-005  a calibration not yet approved blocks the order (readiness
 *                blocker, "Enviar" and close refuse, nothing is written);
 *                canceling it lets the order bill without it
 *   REQ-OBC-006  an approved calibration with no price blocks the order
 *   REQ-OBC-007  an order whose calibration is billed elsewhere (alone, before
 *                the rule, or by another order) reads BLOCKED naming the
 *                calibration and the document, never BILLED; its amount is what
 *                the order would charge; voiding the document makes it READY
 *   REQ-OBC-008  an amendment (retificação) is never billed: not in
 *                eligible-jobs, POST /documents refuses it
 *                (`billing_job_is_amendment`) whether or not its original is of
 *                an order, and the order's calibrations leave it out
 *   REQ-OBC-009  a billed order takes no new calibration: "Abrir calibração"
 *                and linking refuse (`service_order_billed_late_calibration`);
 *                re-linking one the order has is allowed; voiding the order's
 *                document lifts it
 *   REQ-OBC-010  certificate release reads the order a calibration was opened
 *                from (not only links): its document gates the release
 *   REQ-OBC-011  concurrency, serialised on the order's row lock (and the
 *                claimed calibrations' locks): two "Enviar" at once, "Enviar"
 *                with close-with-billing, and two orders that claim one
 *                calibration each write ONE live charge; a calibration opened
 *                while the order bills is charged or refused, never left out
 *   REQ-OBC-012  one document, one currency: a calibration priced in another
 *                currency than the order's own work (reais), or two in
 *                different ones, blocks the order (`service_order_currency_mixed`,
 *                readiness blocker); an order of one foreign currency bills in it,
 *                and quote items that total zero put no reais on the document
 *   REQ-OBC-013  close with billing bills again after the order's own document
 *                was voided (a voided pointer is not reused)
 *   REQ-OBC-014  a snapshot captured with no price takes the service's price
 *                on billing, written onto the snapshot with a `snapshot.reprice`
 *                audit row
 *   REQ-OBC-015  linking a calibration another non-canceled order claims is
 *                refused (`service_order_certificate_already_claimed`)
 *   REQ-OBC-016  a calibration with no commercial snapshot is priced in
 *                readiness as the document will charge it (its agreement term,
 *                not the catalog price): the readiness amount and lines equal
 *                the written document
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jobCreateResponseSchema } from "@calibra-facil/contracts";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  billingDocumentItem,
  calibrationJob,
  calibrationMethod,
  certificateReleasePolicy,
  commercialAgreement,
  commercialAgreementServiceTerm,
  financialAuditLog,
  jobCommercialSnapshot,
  receivableInstallment,
  service,
  serviceOrder,
  serviceOrderCertificateLink,
  serviceOrderQuote,
  serviceOrderQuoteItem,
} from "@calibra-facil/db/schema";
import { ENGINE_VERSION } from "@calibra-facil/math-engine";
import { asc, eq, sql } from "drizzle-orm";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  SERVICE_PRICE_CENTS,
  seedApprovedJob,
  seedBillableOrder,
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import {
  insertJob,
  setJobStatus,
} from "../../../../test/integration/job-fixtures";
import { organizationOf } from "../../../../test/integration/organization-of";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { withOrg } from "../../../lib/org-context";
import { jobsRouter } from "../../jobs/routes/jobs";
import { serviceOrdersRouter } from "../../service-orders/routes/service-orders";
import { createBillingDocumentFromServiceOrder } from "../../service-orders/service-order-workflow";
import { recomputeCertificateReleasesForBillingDocument } from "../certificate-release-reconciliation";
import { financeRouter } from "./index";

vi.mock("../../../lib/background-jobs", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/background-jobs")>()),
  enqueueBackgroundJob: vi.fn(async () => ({ messageId: "test-job" })),
}));
vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}));

const JSON_HEADERS = { "content-type": "application/json" };
const QUOTE_REPAIR_CENTS = 30_000;
const QUOTE_PART_CENTS = 5_000;
const QUOTE_TOTAL_CENTS = QUOTE_REPAIR_CENTS + QUOTE_PART_CENTS;

async function call(probe: { path: string; method?: string; body?: unknown }) {
  const res = await financeRouter.request(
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

/** A billing lab whose service runs a published method, so POST /jobs works. */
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
        methodFingerprint: "test-fp-obc-0001",
        compiledMethod: {
          methodFingerprint: "test-fp-obc-0001",
          normalizedMethodJson: "{}",
          engine: {
            version: ENGINE_VERSION,
            optionsFingerprint: "test-opts-obc-0001",
          },
        },
        methodEngine: {
          version: ENGINE_VERSION,
          optionsFingerprint: "test-opts-obc-0001",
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
  loginAs({ userId: a.userId, organizationId: a.orgId });
  return a;
}

/**
 * "Abrir calibração" on the order: POST /jobs with `sourceServiceOrderId`,
 * then the job is placed in `status` (the fixture walks the machine).
 */
async function openCalibrationFromOrder(
  a: BillingLab,
  serviceOrderId: number,
  status: "APPROVED" | "REVIEW" | "CANCELED" = "APPROVED",
): Promise<{ id: number; jobId: string }> {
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
  await setJobStatus(created.id, status);
  return { id: created.id, jobId: created.jobId };
}

/** POST /jobs with `sourceServiceOrderId`, the raw response. */
async function postJobFromOrder(a: BillingLab, serviceOrderId: number) {
  const res = await jobsRouter.request("/", {
    method: "POST",
    headers: { ...JSON_HEADERS, "x-active-unit-id": String(a.unitId) },
    body: JSON.stringify({
      assetId: a.assetId,
      serviceId: a.serviceId,
      sourceServiceOrderId: serviceOrderId,
    }),
  });
  return { status: res.status, body: await res.json() };
}

/** The link route on the order (`POST /:id/certificates/:jobId/link`). */
async function linkThroughRoute(serviceOrderId: number, jobId: number) {
  const res = await serviceOrdersRouter.request(
    `/${serviceOrderId}/certificates/${jobId}/link`,
    { method: "POST", headers: JSON_HEADERS },
    {},
  );
  return { status: res.status, body: await res.json() };
}

/** A link written directly: the data a link made before the guards leaves. */
async function linkDirectly(a: BillingLab, orderId: number, jobId: number) {
  await db.insert(serviceOrderCertificateLink).values({
    organizationId: organizationOf("service_order", orderId),
    serviceOrderId: orderId,
    certificateJobId: jobId,
    linkedByUserId: a.userId,
  });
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

async function documentNumberOf(documentId: number) {
  const [row] = await db
    .select({ documentNumber: billingDocument.documentNumber })
    .from(billingDocument)
    .where(eq(billingDocument.id, documentId));
  if (!row?.documentNumber) throw new Error("documentNumberOf: no number");
  return row.documentNumber;
}

function voidDocument(documentId: number) {
  return call({
    path: `/documents/${documentId}/void`,
    method: "POST",
    body: { reason: "Faturada pela OS" },
  });
}

/**
 * An amendment (retificação) of `originalId`: a new job with `supersedes_id`,
 * as POST /jobs/:id/amend writes it, placed in `status`. When it is APPROVED
 * the original is SUPERSEDED (the issuance that replaces its certificate).
 */
async function seedAmendment(
  a: BillingLab,
  originalId: number,
  jobNumber: string,
  status: "APPROVED" | "DRAFT" = "APPROVED",
) {
  const amendment = await insertJob({
    jobId: jobNumber,
    organizationId: a.orgId,
    unitId: a.unitId,
    customerId: a.customerId,
    assetId: a.assetId,
    serviceId: a.serviceId,
    createdBy: a.userId,
    status,
    supersedesId: originalId,
    amendmentNumber: 1,
    amendmentReason: "Erro de digitação",
    methodSnapshot: {
      methodId: 1,
      methodName: "Test",
      methodVersion: 1,
      dataFields: [],
      variableBindings: [],
      formulas: [],
      measurementModels: [],
      validations: [],
      uncertaintyParams: [],
    },
    certificateName: jobNumber,
  });
  if (status === "APPROVED") {
    await setJobStatus(originalId, "SUPERSEDED", {
      supersededById: amendment.id,
      supersededAt: new Date("2026-01-02T00:00:00.000Z"),
    });
  }
  return amendment.id;
}

async function jobCount(orgId: string) {
  return (
    await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, orgId))
  ).length;
}

/** An approved quote with a repair and a part, on the order. */
async function seedApprovedQuote(a: BillingLab, orderId: number) {
  const [quote] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrderQuote)
      .values({
        organizationId: organizationOf("service_order", orderId),
        serviceOrderId: orderId,
        quoteNumber: `ORC-${orderId}`,
        version: 1,
        status: "approved",
        totalCents: QUOTE_TOTAL_CENTS,
        createdByUserId: a.userId,
      })
      .returning({ id: serviceOrderQuote.id }),
  );
  if (!quote) throw new Error("seedApprovedQuote: insert failed");
  await db.insert(serviceOrderQuoteItem).values([
    {
      organizationId: organizationOf("service_order_quote", quote.id),
      quoteId: quote.id,
      type: "service",
      description: "Reparo da célula",
      quantity: 1,
      unit: "un",
      unitPriceCents: QUOTE_REPAIR_CENTS,
      totalPriceCents: QUOTE_REPAIR_CENTS,
      sortOrder: 0,
    },
    {
      organizationId: organizationOf("service_order_quote", quote.id),
      quoteId: quote.id,
      type: "part",
      description: "Cabo blindado",
      quantity: 1,
      unit: "un",
      unitPriceCents: QUOTE_PART_CENTS,
      totalPriceCents: QUOTE_PART_CENTS,
      sortOrder: 1,
    },
  ]);
}

function closeWithBilling(a: BillingLab, serviceOrderId: number) {
  return withOrg(a.orgId, { userId: a.userId, ipAddress: null }, (ctx) =>
    createBillingDocumentFromServiceOrder(ctx, { serviceOrderId }),
  );
}

/** "Enviar" in the readiness queue (one request). */
function sendOrders(serviceOrderIds: number[]) {
  return call({
    path: "/billing-readiness/send",
    method: "POST",
    body: { serviceOrderIds },
  });
}

/** The close route with billing (`POST /service-orders/:id/close`). */
async function closeThroughRoute(serviceOrderId: number) {
  const res = await serviceOrdersRouter.request(
    `/${serviceOrderId}/close`,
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
  return { status: res.status, body: await res.json() };
}

/**
 * Runs `work` while every billing document insert takes 300 ms, so two
 * billings started together are both past their reads before either commits:
 * a guard that reads without the lock would let both write.
 */
async function withSlowDocumentInsert<T>(work: () => Promise<T>): Promise<T> {
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION obc_test_slow_document() RETURNS trigger AS $$
    BEGIN
      PERFORM pg_sleep(0.3);
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql`);
  await db.execute(sql`
    CREATE TRIGGER obc_test_slow_document
    BEFORE INSERT ON billing_document
    FOR EACH ROW EXECUTE FUNCTION obc_test_slow_document()`);
  try {
    return await work();
  } finally {
    await db.execute(
      sql`DROP TRIGGER IF EXISTS obc_test_slow_document ON billing_document`,
    );
    await db.execute(sql`DROP FUNCTION IF EXISTS obc_test_slow_document()`);
  }
}

/** The live billing items that charge `jobId`, in every document. */
async function liveChargesOf(jobId: number) {
  return (
    await db
      .select({
        documentId: billingDocumentItem.documentId,
        status: billingDocument.status,
      })
      .from(billingDocumentItem)
      .innerJoin(
        billingDocument,
        eq(billingDocument.id, billingDocumentItem.documentId),
      )
      .where(eq(billingDocumentItem.jobId, jobId))
  ).filter((row) => row.status !== "VOID");
}

async function pointerOf(serviceOrderId: number) {
  const [row] = await db
    .select({ billingDocumentId: serviceOrder.billingDocumentId })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, serviceOrderId));
  return row?.billingDocumentId ?? null;
}

/** Re-prices a job's commercial snapshot (another currency, or no price). */
async function setSnapshot(
  jobId: number,
  values: { currency?: string; priceCents?: number | null },
) {
  await db
    .update(jobCommercialSnapshot)
    .set(values)
    .where(eq(jobCommercialSnapshot.jobId, jobId));
}

async function liveDocuments(orgId: string) {
  return (
    await db
      .select({
        id: billingDocument.id,
        status: billingDocument.status,
        subtotalCents: billingDocument.subtotalCents,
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
      serviceOrderId: billingDocumentItem.serviceOrderId,
      description: billingDocumentItem.description,
      totalCents: billingDocumentItem.totalCents,
    })
    .from(billingDocumentItem)
    .where(eq(billingDocumentItem.documentId, documentId))
    .orderBy(asc(billingDocumentItem.sortOrder), asc(billingDocumentItem.id));
}

async function readinessRow(orderId: number) {
  const res = await call({ path: "/billing-readiness" });
  expect(res.status).toBe(200);
  return res.body.data.find(
    (row: { serviceOrderId: number }) => row.serviceOrderId === orderId,
  );
}

/** The order's quote items and one item per calibration, in that order. */
function expectedItems(
  orderId: number,
  calibrationIds: readonly number[],
  serviceName: string,
) {
  return [
    {
      jobId: null,
      serviceOrderId: orderId,
      description: "Reparo da célula",
      totalCents: QUOTE_REPAIR_CENTS,
    },
    {
      jobId: null,
      serviceOrderId: orderId,
      description: "Cabo blindado",
      totalCents: QUOTE_PART_CENTS,
    },
    ...calibrationIds.map((jobId) => ({
      jobId,
      serviceOrderId: orderId,
      description: serviceName,
      totalCents: SERVICE_PRICE_CENTS,
    })),
  ];
}

describe("the order bills its calibrations (spec §3.6)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("REQ-OBC-001 [HIGH RISK]: a calibration opened from an order (POST /jobs) is not avulsa: eligible-jobs leaves it out and POST /documents refuses it", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-10",
      status: "awaiting_calibration",
    });
    const job = await openCalibrationFromOrder(a, order);

    const eligible = await call({ path: "/documents/eligible-jobs" });
    expect(eligible.status).toBe(200);
    expect(
      eligible.body.data.map((row: { id: number }) => row.id),
    ).not.toContain(job.id);

    const refused = await call({
      path: "/documents",
      method: "POST",
      body: { mode: "single", jobIds: [job.id] },
    });
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("billing_jobs_in_service_order");
    expect(refused.body.error).toContain(job.jobId);
    expect(refused.body.error).toContain("OS-10");
    expect(await liveDocuments(a.orgId)).toHaveLength(0);

    // A canceled order no longer claims it: it bills on its own.
    await withStatusRepair((tx) =>
      tx
        .update(serviceOrder)
        .set({ status: "canceled" })
        .where(eq(serviceOrder.id, order)),
    );
    const listed = await call({ path: "/documents/eligible-jobs" });
    expect(listed.body.data.map((row: { id: number }) => row.id)).toContain(
      job.id,
    );
  });

  it("REQ-OBC-002 [HIGH RISK]: close with billing writes one document with the quote's items plus each calibration of the order (opened from it or linked), canceled ones left out", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-20",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const opened = await openCalibrationFromOrder(a, order);
    const canceled = await openCalibrationFromOrder(a, order, "CANCELED");
    // A second calibration linked to the order (and also opened from it, so
    // both claims name the same job: it is charged once).
    const linked = await openCalibrationFromOrder(a, order);
    await db.insert(serviceOrderCertificateLink).values({
      organizationId: organizationOf("service_order", order),
      serviceOrderId: order,
      certificateJobId: linked.id,
      linkedByUserId: a.userId,
    });

    const documentId = await closeWithBilling(a, order);

    const docs = await liveDocuments(a.orgId);
    expect(docs.map((doc) => doc.id)).toEqual([documentId]);
    const total = QUOTE_TOTAL_CENTS + 2 * SERVICE_PRICE_CENTS;
    expect(docs[0]).toMatchObject({
      status: "DRAFT",
      subtotalCents: total,
      totalCents: total,
    });
    const items = await itemsOf(documentId);
    expect(items).toEqual(
      expectedItems(order, [opened.id, linked.id], `Calibracao ${a.orgId}`),
    );
    expect(items.map((item) => item.jobId)).not.toContain(canceled.id);

    // Billed through the order: still never avulsa.
    const eligible = await call({ path: "/documents/eligible-jobs" });
    expect(eligible.body.data).toEqual([]);
  });

  it("REQ-OBC-003 [HIGH RISK]: readiness shows quote + calibrations and the calibrations as refs; Enviar writes the same one document", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-30",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const opened = await openCalibrationFromOrder(a, order);

    const row = await readinessRow(order);
    expect(row).toMatchObject({
      readinessStatus: "READY",
      amountCents: QUOTE_TOTAL_CENTS + SERVICE_PRICE_CENTS,
      blockers: [],
      certificateRefs: [
        { jobId: opened.id, displayId: opened.jobId, status: "APPROVED" },
      ],
    });

    const sent = await call({
      path: "/billing-readiness/send",
      method: "POST",
      body: { serviceOrderIds: [order] },
    });
    expect(sent.status).toBe(200);
    // No ERP integration in this lab: the document is written and issued,
    // then the export reports that no integration is active.
    expect(sent.body.data[0].error ?? "").not.toContain(opened.jobId);

    const docs = await liveDocuments(a.orgId);
    expect(docs).toHaveLength(1);
    const total = QUOTE_TOTAL_CENTS + SERVICE_PRICE_CENTS;
    expect(docs[0]).toMatchObject({
      status: "ISSUED",
      subtotalCents: total,
      totalCents: total,
    });
    expect(await itemsOf(docs[0]!.id)).toEqual(
      expectedItems(order, [opened.id], `Calibracao ${a.orgId}`),
    );
    const [billed] = await db
      .select({ billingDocumentId: serviceOrder.billingDocumentId })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, order));
    expect(billed?.billingDocumentId).toBe(docs[0]!.id);
  });

  it("REQ-OBC-004: an order with no quote but an approved calibration is billable and bills the calibration (both paths)", async () => {
    const a = await lab();
    const viaSend = await seedBillableOrder(a, {
      number: "OS-40",
      totalApprovedCents: 0,
    });
    const sentJob = await openCalibrationFromOrder(a, viaSend);
    const viaClose = await seedBillableOrder(a, {
      number: "OS-41",
      totalApprovedCents: 0,
    });
    const closedJob = await openCalibrationFromOrder(a, viaClose);

    expect(await readinessRow(viaSend)).toMatchObject({
      readinessStatus: "READY",
      amountCents: SERVICE_PRICE_CENTS,
      blockers: [],
    });

    await call({
      path: "/billing-readiness/send",
      method: "POST",
      body: { serviceOrderIds: [viaSend] },
    });
    const closedDocumentId = await closeWithBilling(a, viaClose);

    const docs = await liveDocuments(a.orgId);
    expect(docs).toHaveLength(2);
    for (const doc of docs) {
      expect(doc.totalCents).toBe(SERVICE_PRICE_CENTS);
    }
    const sentDoc = docs.find((doc) => doc.id !== closedDocumentId);
    expect(await itemsOf(sentDoc!.id)).toEqual([
      {
        jobId: sentJob.id,
        serviceOrderId: viaSend,
        description: `Calibracao ${a.orgId}`,
        totalCents: SERVICE_PRICE_CENTS,
      },
    ]);
    expect(await itemsOf(closedDocumentId)).toEqual([
      {
        jobId: closedJob.id,
        serviceOrderId: viaClose,
        description: `Calibracao ${a.orgId}`,
        totalCents: SERVICE_PRICE_CENTS,
      },
    ]);
  });

  it("REQ-OBC-005 [HIGH RISK]: a calibration not yet approved blocks the order on every path and writes nothing; canceling it lets the order bill without it", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-50",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const approved = await openCalibrationFromOrder(a, order);
    const inReview = await openCalibrationFromOrder(a, order, "REVIEW");

    const row = await readinessRow(order);
    expect(row.readinessStatus).toBe("BLOCKED");
    expect(row.blockers).toContainEqual(
      expect.objectContaining({
        code: "BLOCKED_BY_CERTIFICATE_STATUS",
        label: "1 calibração da OS ainda não aprovada",
      }),
    );

    await expect(closeWithBilling(a, order)).rejects.toMatchObject({
      code: "service_order_calibrations_pending",
    });
    const sent = await call({
      path: "/billing-readiness/send",
      method: "POST",
      body: { serviceOrderIds: [order] },
    });
    expect(sent.body.data[0]).toMatchObject({ ok: false });
    expect(sent.body.data[0].error).toContain(inReview.jobId);
    expect(sent.body.data[0].error).toContain("ainda não foi aprovada");
    expect(await liveDocuments(a.orgId)).toHaveLength(0);

    await setJobStatus(inReview.id, "CANCELED");
    const documentId = await closeWithBilling(a, order);
    expect((await itemsOf(documentId)).map((item) => item.jobId)).toEqual([
      null,
      null,
      approved.id,
    ]);
  });

  it("REQ-OBC-006: an approved calibration with no price blocks the order until its service has one", async () => {
    const a = await lab();
    await db
      .update(service)
      .set({ price: null })
      .where(eq(service.id, a.serviceId));
    const order = await seedBillableOrder(a, {
      number: "OS-60",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const job = await openCalibrationFromOrder(a, order);

    const row = await readinessRow(order);
    expect(row.readinessStatus).toBe("BLOCKED");
    expect(row.blockers).toContainEqual(
      expect.objectContaining({
        code: "BLOCKED_BY_UNMAPPED_SERVICE",
        label: "1 calibração da OS sem preço de serviço",
      }),
    );
    await expect(closeWithBilling(a, order)).rejects.toMatchObject({
      code: "service_order_calibration_unpriced",
    });
    expect(await liveDocuments(a.orgId)).toHaveLength(0);

    // The snapshot captured no price; the service's price now unblocks it.
    await db
      .update(service)
      .set({ price: SERVICE_PRICE_CENTS })
      .where(eq(service.id, a.serviceId));
    const documentId = await closeWithBilling(a, order);
    const items = await itemsOf(documentId);
    expect(items.at(-1)).toMatchObject({
      jobId: job.id,
      totalCents: SERVICE_PRICE_CENTS,
    });
  });

  it("REQ-OBC-007 [HIGH RISK]: an order whose calibration was billed alone (before the rule) reads BLOCKED naming the calibration and the document, not BILLED; its amount is what the order would charge; voiding the document makes it READY", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-70",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    // Opened from the order and billed alone before "the order bills it":
    // the job is written avulsa first (POST /documents refuses it now), then
    // given the order it came from (an audited rewrite: the column is frozen
    // on an approved job).
    const job = await seedApprovedJob(a, "CAL-OLD-1");
    const standaloneId = await billAlone(job);
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local calibra.allow_audit_rewrite = 'on'`);
      await tx
        .update(calibrationJob)
        .set({ sourceServiceOrderId: order })
        .where(eq(calibrationJob.id, job));
    });
    // A draft has no number yet.
    const draftRow = await readinessRow(order);
    expect(draftRow.readinessStatus).toBe("BLOCKED");
    expect(draftRow.blockers).toContainEqual(
      expect.objectContaining({
        code: "BLOCKED_BY_POLICY",
        label:
          "Calibração CAL-OLD-1 já faturada à parte em um rascunho: anule-o para faturar a OS",
      }),
    );
    const issued = await call({
      path: `/documents/${standaloneId}/issue`,
      method: "POST",
    });
    expect(issued.status).toBe(200);
    const documentNumber = await documentNumberOf(standaloneId);

    const row = await readinessRow(order);
    expect(row).toMatchObject({
      readinessStatus: "BLOCKED",
      existingBillingDocumentId: null,
      amountCents: QUOTE_TOTAL_CENTS + SERVICE_PRICE_CENTS,
    });
    expect(row.blockers).toContainEqual(
      expect.objectContaining({
        code: "BLOCKED_BY_POLICY",
        label: `Calibração CAL-OLD-1 já faturada à parte no documento ${documentNumber}: anule-o para faturar a OS`,
        scope: "order",
      }),
    );
    const blocked = await call({
      path: "/billing-readiness?status=BLOCKED",
    });
    expect(
      blocked.body.data.map(
        (r: { serviceOrderId: number }) => r.serviceOrderId,
      ),
    ).toContain(order);
    await expect(closeWithBilling(a, order)).rejects.toMatchObject({
      code: "service_order_jobs_already_billed",
    });

    expect((await voidDocument(standaloneId)).status).toBe(200);
    expect(await readinessRow(order)).toMatchObject({
      readinessStatus: "READY",
      blockers: [],
      amountCents: QUOTE_TOTAL_CENTS + SERVICE_PRICE_CENTS,
    });
  });

  it("REQ-OBC-007: a calibration of two orders billed by the first makes the second read BLOCKED naming that order's document, not BILLED", async () => {
    const a = await lab();
    const job = await seedApprovedJob(a, "CAL-SHARED");
    const first = await seedBillableOrder(a, {
      number: "OS-71",
      linkedJobId: job,
    });
    const second = await seedBillableOrder(a, { number: "OS-72" });
    await linkDirectly(a, second, job);
    const firstDocumentId = await closeWithBilling(a, first);
    const documentNumber = await documentNumberOf(firstDocumentId);

    expect(await readinessRow(first)).toMatchObject({
      readinessStatus: "BILLED",
      existingBillingDocumentId: firstDocumentId,
    });
    const row = await readinessRow(second);
    expect(row).toMatchObject({
      readinessStatus: "BLOCKED",
      existingBillingDocumentId: null,
    });
    expect(row.blockers).toContainEqual(
      expect.objectContaining({
        code: "BLOCKED_BY_POLICY",
        label: `Calibração CAL-SHARED já faturada pela OS OS-71 no documento ${documentNumber}: anule-o para faturar a OS`,
      }),
    );
  });

  it("REQ-OBC-008 [HIGH RISK]: an amendment is never billed: eligible-jobs leaves it out and POST /documents refuses it, whether or not its original is of an order", async () => {
    const a = await lab();
    // The original of no order: it is the one billed alone.
    const original = await seedApprovedJob(a, "CAL-ORIG");
    const amendment = await seedAmendment(a, original, "CAL-ORIG-R1");
    // The original of an order: the order bills it; its amendment is no
    // more avulsa than the original.
    const order = await seedBillableOrder(a, {
      number: "OS-80",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    const ofOrder = await openCalibrationFromOrder(a, order);
    const orderAmendment = await seedAmendment(a, ofOrder.id, "CAL-OS-R1");

    const eligible = await call({ path: "/documents/eligible-jobs" });
    expect(eligible.status).toBe(200);
    expect(eligible.body.data.map((row: { id: number }) => row.id)).toEqual([
      original,
    ]);

    for (const [jobIds, amendmentNumber, originalNumber] of [
      [[amendment], "CAL-ORIG-R1", "CAL-ORIG"],
      [[original, amendment], "CAL-ORIG-R1", "CAL-ORIG"],
      [[orderAmendment], "CAL-OS-R1", ofOrder.jobId],
    ] as const) {
      const refused = await call({
        path: "/documents",
        method: "POST",
        body: {
          mode: jobIds.length > 1 ? "consolidated" : "single",
          jobIds,
        },
      });
      expect(refused.status).toBe(400);
      expect(refused.body.code).toBe("billing_job_is_amendment");
      expect(refused.body.error).toContain(amendmentNumber);
      expect(refused.body.error).toContain(originalNumber);
    }
    expect(await liveDocuments(a.orgId)).toHaveLength(0);

    // The original (SUPERSEDED: its certificate was re-issued) still bills.
    await billAlone(original);
  });

  it("REQ-OBC-008 [HIGH RISK]: an order's calibrations leave its amendments out: the original is charged once, and a draft amendment does not block the order", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-81",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const issued = await openCalibrationFromOrder(a, order);
    const issuedAmendment = await seedAmendment(a, issued.id, "CAL-R1");
    const inProgress = await openCalibrationFromOrder(a, order);
    const draftAmendment = await seedAmendment(
      a,
      inProgress.id,
      "CAL-R2",
      "DRAFT",
    );
    // Linked to the order too (an amendment of the order's calibration).
    await linkDirectly(a, order, issuedAmendment);
    await linkDirectly(a, order, draftAmendment);

    const row = await readinessRow(order);
    expect(row).toMatchObject({
      readinessStatus: "READY",
      blockers: [],
      amountCents: QUOTE_TOTAL_CENTS + 2 * SERVICE_PRICE_CENTS,
    });
    expect(
      row.certificateRefs.map((ref: { jobId: number }) => ref.jobId).toSorted(),
    ).toEqual([issued.id, inProgress.id].toSorted());

    const documentId = await closeWithBilling(a, order);
    const charged = (await itemsOf(documentId)).map((item) => item.jobId);
    expect(charged.filter((jobId) => jobId !== null).toSorted()).toEqual(
      [issued.id, inProgress.id].toSorted(),
    );
  });

  it("REQ-OBC-009 [HIGH RISK]: a billed order takes no new calibration: Abrir calibração and linking refuse (service_order_billed_late_calibration) and write nothing; voiding the order's document lifts it", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-90",
      status: "awaiting_calibration",
    });
    const before = await openCalibrationFromOrder(a, order);
    const documentId = await closeWithBilling(a, order);
    const documentNumber = await documentNumberOf(documentId);
    const jobsBefore = await jobCount(a.orgId);

    const opened = await postJobFromOrder(a, order);
    expect(opened.status).toBe(400);
    expect(opened.body.code).toBe("service_order_billed_late_calibration");
    expect(opened.body.error).toContain("OS-90");
    expect(opened.body.error).toContain(documentNumber);
    expect(opened.body.error).toContain("abra uma nova OS");
    expect(await jobCount(a.orgId)).toBe(jobsBefore);

    const late = await seedApprovedJob(a, "CAL-LATE");
    const linked = await linkThroughRoute(order, late);
    expect(linked.status).toBe(400);
    expect(linked.body.code).toBe("service_order_billed_late_calibration");
    expect(linked.body.error).toContain("OS-90");
    expect(
      await db
        .select()
        .from(serviceOrderCertificateLink)
        .where(eq(serviceOrderCertificateLink.certificateJobId, late)),
    ).toHaveLength(0);

    // The order's own calibration (opened from it) is charged already:
    // linking it too changes nothing and is allowed.
    const relinked = await linkThroughRoute(order, before.id);
    expect(relinked.status).toBeLessThan(300);

    expect((await voidDocument(documentId)).status).toBe(200);
    const reopened = await postJobFromOrder(a, order);
    expect(reopened.status).toBe(201);
    const relinkedLate = await linkThroughRoute(order, late);
    expect(relinkedLate.status).toBeLessThan(300);
  });

  it("REQ-OBC-010 [HIGH RISK]: certificate release follows the document of the order a calibration was opened from (no link)", async () => {
    const a = await lab();
    await db.insert(certificateReleasePolicy).values({
      organizationId: a.orgId,
      mode: "release_after_invoice",
      customerId: null,
      commercialAgreementId: null,
      serviceCategory: null,
      priority: 0,
      createdByUserId: a.userId,
    });
    const order = await seedBillableOrder(a, {
      number: "OS-100",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const job = await openCalibrationFromOrder(a, order);

    const held = await call({ path: `/certificate-releases/${job.id}` });
    expect(held.status).toBe(200);
    expect(held.body.data.status).toBe("HELD_FOR_BILLING");

    await call({
      path: "/billing-readiness/send",
      method: "POST",
      body: { serviceOrderIds: [order] },
    });
    const [billed] = await db
      .select({ billingDocumentId: serviceOrder.billingDocumentId })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, order));
    const billingDocumentId = billed?.billingDocumentId;
    if (!billingDocumentId) throw new Error("REQ-OBC-010: order not billed");

    const released = await call({ path: `/certificate-releases/${job.id}` });
    expect(released.status).toBe(200);
    expect(released.body.data.status).toBe("RELEASED");

    // The reconciliation hook recomputes the calibrations opened from the
    // order the document bills, not only the linked ones.
    const recomputed = await recomputeCertificateReleasesForBillingDocument({
      organizationId: a.orgId,
      billingDocumentId,
    });
    expect(recomputed.recomputedJobIds).toEqual([job.id]);
  });

  it("REQ-OBC-011a [HIGH RISK]: two concurrent Enviar of one order write ONE live document, which the order points at and which charges the calibration once", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-110",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const job = await openCalibrationFromOrder(a, order);

    const results = await withSlowDocumentInsert(() =>
      Promise.all([sendOrders([order]), sendOrders([order])]),
    );

    expect(results.map((res) => res.status)).toEqual([200, 200]);
    const docs = await liveDocuments(a.orgId);
    expect(docs).toHaveLength(1);
    expect(await pointerOf(order)).toBe(docs[0]?.id);
    expect(await liveChargesOf(job.id)).toHaveLength(1);
    // Serialised, not merely caught: the second send waited for the first
    // and reused its document, instead of losing the pointer's
    // compare-and-set. Both are billed; only the export after it finds no
    // ERP here, which the result says apart from a failure.
    expect(results.map((res) => res.body.data[0])).toEqual([
      expect.objectContaining({
        ok: true,
        billingDocumentId: docs[0]?.id,
        error: null,
        exportStatus: "not_configured",
        exportError: "Nenhuma integração ERP ativa encontrada",
      }),
      expect.objectContaining({
        ok: true,
        billingDocumentId: docs[0]?.id,
        exportStatus: "not_configured",
      }),
    ]);
  });

  it("REQ-OBC-011b [HIGH RISK]: Enviar and close with billing of one delivered order at once write ONE live document", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-111",
      status: "delivered",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const job = await openCalibrationFromOrder(a, order);

    const [sent, closed] = await withSlowDocumentInsert(() =>
      Promise.all([sendOrders([order]), closeThroughRoute(order)]),
    );

    expect(sent.status).toBe(200);
    expect(closed.status).toBe(200);
    expect(sent.body.data[0]).toMatchObject({
      ok: true,
      exportStatus: "not_configured",
      exportError: "Nenhuma integração ERP ativa encontrada",
    });
    const docs = await liveDocuments(a.orgId);
    expect(docs).toHaveLength(1);
    expect(await pointerOf(order)).toBe(docs[0]?.id);
    expect(await liveChargesOf(job.id)).toHaveLength(1);
  });

  it("REQ-OBC-011c [HIGH RISK]: a calibration opened from an order while it bills is either refused or holds the billing back; it is never left out of a written document", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-112",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    await openCalibrationFromOrder(a, order);

    const [, opened] = await withSlowDocumentInsert(() =>
      Promise.all([sendOrders([order]), postJobFromOrder(a, order)]),
    );

    const docs = await liveDocuments(a.orgId);
    if (opened.status === 201) {
      // The open won the order's lock: the billing then saw a calibration not
      // yet approved and refused, writing nothing.
      expect(docs).toHaveLength(0);
    } else {
      // The billing won: the open is refused as late, nothing written.
      expect(opened.status).toBe(400);
      expect(opened.body.code).toBe("service_order_billed_late_calibration");
      expect(docs).toHaveLength(1);
    }
    // Whatever the order: every live calibration of a billed order is charged.
    const calibrations = await db
      .select({ id: calibrationJob.id, status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.sourceServiceOrderId, order));
    expect(calibrations.length).toBeGreaterThan(0);
    if (docs.length > 0) {
      for (const calibration of calibrations) {
        // oxlint-disable-next-line eslint/no-await-in-loop -- a couple of reads, in order.
        const charges = await liveChargesOf(calibration.id);
        expect(charges, String(calibration.id)).toHaveLength(1);
      }
    }
  });

  it("REQ-OBC-011d [HIGH RISK]: two orders that claim one calibration, billed at once, charge it ONCE (the claimed calibrations are locked)", async () => {
    const a = await lab();
    const first = await seedBillableOrder(a, {
      number: "OS-113",
      totalApprovedCents: 0,
    });
    const job = await openCalibrationFromOrder(a, first);
    const second = await seedBillableOrder(a, {
      number: "OS-114",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, second);
    // A link from before the guard: the second order claims it too.
    await linkDirectly(a, second, job.id);

    const results = await withSlowDocumentInsert(() =>
      Promise.all([sendOrders([first]), sendOrders([second])]),
    );

    expect(results.map((res) => res.status)).toEqual([200, 200]);
    expect(await liveChargesOf(job.id)).toHaveLength(1);
    const errors = results.map((res) => String(res.body.data[0].error ?? ""));
    expect(errors.some((error) => error.includes("já foi faturada"))).toBe(
      true,
    );
  });

  it("REQ-OBC-012 [HIGH RISK]: an order whose calibration is priced in another currency than its own work is BLOCKED (service_order_currency_mixed) on readiness, Enviar and close, and nothing is written", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-120",
      status: "delivered",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const job = await openCalibrationFromOrder(a, order);
    await setSnapshot(job.id, { currency: "USD" });

    const row = await readinessRow(order);
    expect(row.readinessStatus).toBe("BLOCKED");
    expect(row.blockers).toEqual([
      expect.objectContaining({
        code: "BLOCKED_BY_POLICY",
        label: expect.stringContaining(
          `${job.jobId} desta OS tem preço em USD`,
        ),
      }),
    ]);

    const sent = await sendOrders([order]);
    expect(sent.body.data[0]).toMatchObject({ ok: false });
    expect(sent.body.data[0].error).toContain("uma só moeda");

    const closed = await closeThroughRoute(order);
    expect(closed.status).toBe(400);
    expect(closed.body.code).toBe("service_order_currency_mixed");
    expect(await liveDocuments(a.orgId)).toHaveLength(0);
    expect(await pointerOf(order)).toBeNull();
  });

  it("REQ-OBC-012b: calibrations in two currencies block an order with no own amount; all in one foreign currency bill in it (document and readiness)", async () => {
    const a = await lab();
    const mixed = await seedBillableOrder(a, {
      number: "OS-121",
      totalApprovedCents: 0,
    });
    const usd = await openCalibrationFromOrder(a, mixed);
    const eur = await openCalibrationFromOrder(a, mixed);
    await setSnapshot(usd.id, { currency: "USD" });
    await setSnapshot(eur.id, { currency: "EUR" });
    const mixedRow = await readinessRow(mixed);
    expect(mixedRow.readinessStatus).toBe("BLOCKED");
    expect(mixedRow.blockers[0].label).toContain("moedas diferentes");
    const refused = await sendOrders([mixed]);
    expect(refused.body.data[0].error).toContain("moedas diferentes");
    expect(await liveDocuments(a.orgId)).toHaveLength(0);

    const foreign = await seedBillableOrder(a, {
      number: "OS-122",
      totalApprovedCents: 0,
    });
    const onlyUsd = await openCalibrationFromOrder(a, foreign);
    await setSnapshot(onlyUsd.id, { currency: "USD" });
    expect(await readinessRow(foreign)).toMatchObject({
      readinessStatus: "READY",
      currency: "USD",
      amountCents: SERVICE_PRICE_CENTS,
    });
    await sendOrders([foreign]);
    const [document] = await db
      .select({ currency: billingDocument.currency })
      .from(billingDocument)
      .where(eq(billingDocument.id, (await pointerOf(foreign)) ?? -1));
    expect(document?.currency).toBe("USD");
  });

  it("REQ-OBC-012c: readiness and the document agree on the currency when the approved quote's items total zero: no reais are charged, so a USD calibration bills in USD", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-123",
      totalApprovedCents: 0,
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
          totalCents: 0,
          createdByUserId: a.userId,
        })
        .returning({ id: serviceOrderQuote.id }),
    );
    await db.insert(serviceOrderQuoteItem).values({
      organizationId: organizationOf("service_order_quote", quote!.id),
      quoteId: quote!.id,
      type: "service",
      description: "Inspeção visual (cortesia)",
      quantity: 1,
      unit: "un",
      unitPriceCents: 0,
      totalPriceCents: 0,
      sortOrder: 0,
    });
    const job = await openCalibrationFromOrder(a, order);
    await setSnapshot(job.id, { currency: "USD" });

    expect(await readinessRow(order)).toMatchObject({
      readinessStatus: "READY",
      currency: "USD",
    });
    const sent = await sendOrders([order]);
    expect(sent.body.data[0]).toMatchObject({ ok: true });
    const [document] = await db
      .select({ currency: billingDocument.currency })
      .from(billingDocument)
      .where(eq(billingDocument.id, (await pointerOf(order)) ?? -1));
    expect(document?.currency).toBe("USD");
  });

  it("REQ-CUR-001 [HIGH RISK]: an order opened in the laboratory's CAD bills its own work and its CAD calibration in CAD, document and installment included", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-124",
      status: "delivered",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await db
      .update(serviceOrder)
      .set({ currency: "CAD" })
      .where(eq(serviceOrder.id, order));
    await seedApprovedQuote(a, order);
    const job = await openCalibrationFromOrder(a, order);
    await setSnapshot(job.id, { currency: "CAD" });

    expect(await readinessRow(order)).toMatchObject({
      readinessStatus: "READY",
      currency: "CAD",
      amountCents: QUOTE_TOTAL_CENTS + SERVICE_PRICE_CENTS,
    });
    const sent = await sendOrders([order]);
    expect(sent.body.data[0]).toMatchObject({ ok: true });
    const documentId = (await pointerOf(order)) ?? -1;
    const [document] = await db
      .select({ currency: billingDocument.currency })
      .from(billingDocument)
      .where(eq(billingDocument.id, documentId));
    expect(document?.currency).toBe("CAD");
    const installments = await db
      .select({ currency: receivableInstallment.currency })
      .from(receivableInstallment)
      .where(eq(receivableInstallment.documentId, documentId));
    expect(installments.map((row) => row.currency)).toEqual(["CAD"]);
  });

  it("REQ-CUR-002 [HIGH RISK]: an order opened in CAD whose calibration is priced in reais is BLOCKED (service_order_currency_mixed): reais are never summed with CAD", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-125",
      status: "delivered",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await db
      .update(serviceOrder)
      .set({ currency: "CAD" })
      .where(eq(serviceOrder.id, order));
    await seedApprovedQuote(a, order);
    const job = await openCalibrationFromOrder(a, order);

    const row = await readinessRow(order);
    expect(row.readinessStatus).toBe("BLOCKED");
    expect(row.blockers[0].label).toContain(
      `${job.jobId} desta OS tem preço em BRL, e o valor da própria OS é em CAD`,
    );
    const closed = await closeThroughRoute(order);
    expect(closed.status).toBe(400);
    expect(closed.body.code).toBe("service_order_currency_mixed");
    expect(await liveDocuments(a.orgId)).toHaveLength(0);
  });

  it("REQ-OBC-013: close with billing bills the order again after its own document was voided", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-130",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    const job = await openCalibrationFromOrder(a, order);
    const voided = await closeWithBilling(a, order);
    expect((await voidDocument(voided)).status).toBe(200);

    const rebilled = await closeWithBilling(a, order);

    expect(rebilled).not.toBe(voided);
    const docs = await liveDocuments(a.orgId);
    expect(docs.map((doc) => doc.id)).toEqual([rebilled]);
    expect(await pointerOf(order)).toBe(rebilled);
    expect(await liveChargesOf(job.id)).toEqual([
      { documentId: rebilled, status: "DRAFT" },
    ]);
  });

  it("REQ-OBC-014: a snapshot captured with no price takes the service's price on billing, written onto the snapshot with a snapshot.reprice audit row", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-140",
      totalApprovedCents: 0,
    });
    const job = await openCalibrationFromOrder(a, order);
    await setSnapshot(job.id, { priceCents: null });

    const documentId = await closeWithBilling(a, order);

    const [line] = await db
      .select({
        snapshotId: billingDocumentItem.jobCommercialSnapshotId,
        totalCents: billingDocumentItem.totalCents,
      })
      .from(billingDocumentItem)
      .where(eq(billingDocumentItem.documentId, documentId));
    const [snapshot] = await db
      .select({
        id: jobCommercialSnapshot.id,
        priceCents: jobCommercialSnapshot.priceCents,
      })
      .from(jobCommercialSnapshot)
      .where(eq(jobCommercialSnapshot.jobId, job.id));
    expect(line).toEqual({
      snapshotId: snapshot?.id,
      totalCents: SERVICE_PRICE_CENTS,
    });
    expect(snapshot?.priceCents).toBe(SERVICE_PRICE_CENTS);
    const audits = await db
      .select({
        action: financialAuditLog.action,
        changes: financialAuditLog.changes,
      })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityId, String(snapshot?.id)));
    expect(audits).toContainEqual({
      action: "snapshot.reprice",
      changes: expect.objectContaining({
        jobId: job.id,
        priceCents: { old: null, new: SERVICE_PRICE_CENTS },
      }),
    });
  });

  it("REQ-OBC-015: linking a calibration that another non-canceled order claims is refused (service_order_certificate_already_claimed) and writes nothing; once that order is canceled it links", async () => {
    const a = await lab();
    const owner = await seedBillableOrder(a, {
      number: "OS-150",
      status: "awaiting_calibration",
    });
    const job = await openCalibrationFromOrder(a, owner);
    const other = await seedBillableOrder(a, {
      number: "OS-151",
      status: "awaiting_calibration",
    });

    const refused = await linkThroughRoute(other, job.id);
    expect(refused.status).toBe(400);
    expect(refused.body.code).toBe("service_order_certificate_already_claimed");
    expect(refused.body.error).toContain(job.jobId);
    expect(refused.body.error).toContain("OS-150");
    expect(
      await db
        .select()
        .from(serviceOrderCertificateLink)
        .where(eq(serviceOrderCertificateLink.certificateJobId, job.id)),
    ).toHaveLength(0);

    await withStatusRepair((tx) =>
      tx
        .update(serviceOrder)
        .set({ status: "canceled" })
        .where(eq(serviceOrder.id, owner)),
    );
    expect((await linkThroughRoute(other, job.id)).status).toBeLessThan(300);
  });
  it("REQ-OBC-016: a calibration with no snapshot reads in readiness at the price the document charges (its agreement term), lines and total", async () => {
    const a = await lab();
    const order = await seedBillableOrder(a, {
      number: "OS-160",
      totalApprovedCents: QUOTE_TOTAL_CENTS,
    });
    await seedApprovedQuote(a, order);
    // Linked before the snapshot existed (legacy data): no snapshot row.
    const job = await seedApprovedJob(a, "JOB-SEM-SNAPSHOT");
    await linkDirectly(a, order, job);
    const AGREEMENT_CENTS = 12_000;
    const [agreement] = await withStatusRepair((tx) =>
      tx
        .insert(commercialAgreement)
        .values({
          organizationId: a.orgId,
          customerId: a.customerId,
          title: "Contrato anual",
          status: "ACTIVE",
          effectiveFrom: new Date("2020-01-01T00:00:00.000Z"),
          createdBy: a.userId,
          updatedBy: a.userId,
        })
        .returning({ id: commercialAgreement.id }),
    );
    await db.insert(commercialAgreementServiceTerm).values({
      organizationId: a.orgId,
      agreementId: agreement!.id,
      serviceId: a.serviceId,
      priceCents: AGREEMENT_CENTS,
      currency: "BRL",
    });

    const row = await readinessRow(order);
    expect(row.readinessStatus).toBe("READY");
    expect(row.amountCents).toBe(QUOTE_TOTAL_CENTS + AGREEMENT_CENTS);
    expect(
      row.lines.filter((line: { kind: string }) => line.kind === "calibration"),
    ).toEqual([
      expect.objectContaining({
        jobNumber: "JOB-SEM-SNAPSHOT",
        unitPriceCents: AGREEMENT_CENTS,
        totalCents: AGREEMENT_CENTS,
        currency: "BRL",
      }),
    ]);
    const lineTotal = row.lines.reduce(
      (sum: number, line: { totalCents: number }) => sum + line.totalCents,
      0,
    );
    expect(lineTotal).toBe(row.amountCents);

    const sent = await sendOrders([order]);
    expect(sent.body.data[0]).toMatchObject({ ok: true });
    const [document] = await liveDocuments(a.orgId);
    expect(document?.totalCents).toBe(row.amountCents);
    expect(
      (await itemsOf(document!.id)).map((item) => item.totalCents),
    ).toEqual(row.lines.map((line: { totalCents: number }) => line.totalCents));
  });
});
