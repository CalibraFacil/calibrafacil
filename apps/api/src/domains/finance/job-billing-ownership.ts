import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  asset,
  billingDocument,
  billingDocumentItem,
  calibrationJob,
  jobCommercialSnapshot,
  service,
  serviceOrder,
  serviceOrderCertificateLink,
} from "@calibra-facil/db/schema";
import { CERTIFICATE_ISSUED_JOB_STATUSES } from "@calibra-facil/schemas";
import { LIVE_BILLING_DOCUMENT_STATUSES } from "@calibra-facil/shared";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { invalid } from "../../lib/domain-errors";
import { resolveApplicableAgreement } from "./agreement-terms";

/**
 * Who bills a calibration (spec §3.6): "the order bills it". A calibration
 * belongs to a service order when it was opened from the order
 * (`calibration_job.source_service_order_id`, "Abrir calibração") or is linked
 * to it (`service_order_certificate_link`), and the order is not canceled. The
 * order's one billing document charges the order's own work (the approved
 * quote's items, or its evaluation fee) plus each of its calibrations at the
 * calibration's service price, on both order paths (close with billing and the
 * readiness "Enviar"). A calibration of no order (or only of canceled orders)
 * is billed on its own, once. These guards keep the two paths from ever both
 * billing the same work:
 *
 * - eligible-jobs lists neither a job of an order nor a job already billed;
 * - `createDocument` refuses a job of an order;
 * - billing an order refuses while one of its calibrations is billed elsewhere
 *   (alone, or by another order that also claims it);
 * - linking a calibration billed elsewhere to an order is refused, and so is
 *   unlinking one from an order that is already billed;
 * - once an order has a live document, no calibration joins it (neither
 *   opened from it nor linked): it would never be charged;
 * - an amendment (retificação, `supersedes_id`) is never billed: the original
 *   calibration carries the charge, so the amendment is in no order's set,
 *   not in eligible-jobs, and `createDocument` refuses it.
 *
 * Both claims are read, nothing is back-filled: the source column is written
 * by the product on every "Abrir calibração", so reading it covers every
 * calibration created before this rule too, with no migration and no link rows
 * that would change what the order's certificate panel, release and portal
 * show.
 */

type Reader = Pick<OrgExecutor, "select">;

/** A canceled order bills nothing, so it does not claim its calibrations. */
const ORDER_CLAIMS_JOB = ne(serviceOrder.status, "canceled");

/**
 * SQL condition: the job belongs to no service order that is not canceled,
 * neither by a link nor as the order it was opened from. Correlated on
 * `calibration_job`, for the eligible-jobs listing.
 */
export function jobIsOfNoServiceOrder(reader: Reader, organizationId: string) {
  return and(
    notExists(
      reader
        .select({ one: sql`1` })
        .from(serviceOrderCertificateLink)
        .innerJoin(
          serviceOrder,
          eq(serviceOrder.id, serviceOrderCertificateLink.serviceOrderId),
        )
        .where(
          and(
            eq(serviceOrderCertificateLink.organizationId, organizationId),
            eq(serviceOrder.organizationId, organizationId),
            eq(serviceOrderCertificateLink.certificateJobId, calibrationJob.id),
            ORDER_CLAIMS_JOB,
          ),
        ),
    ),
    notExists(
      reader
        .select({ one: sql`1` })
        .from(serviceOrder)
        .where(
          and(
            eq(serviceOrder.organizationId, organizationId),
            eq(serviceOrder.id, calibrationJob.sourceServiceOrderId),
            ORDER_CLAIMS_JOB,
          ),
        ),
    ),
  );
}

/**
 * SQL condition: no live billing document has an item for the job.
 * Correlated on `calibration_job.id`, for the eligible-jobs listing.
 */
export function jobHasNoLiveBillingItem(
  reader: Reader,
  organizationId: string,
) {
  return notExists(
    reader
      .select({ one: sql`1` })
      .from(billingDocumentItem)
      .innerJoin(
        billingDocument,
        eq(billingDocumentItem.documentId, billingDocument.id),
      )
      .where(
        and(
          eq(billingDocumentItem.organizationId, organizationId),
          eq(billingDocument.organizationId, organizationId),
          eq(billingDocumentItem.jobId, calibrationJob.id),
          inArray(billingDocument.status, LIVE_BILLING_DOCUMENT_STATUSES),
        ),
      ),
  );
}

/**
 * SQL condition: the job is not an amendment (retificação). An amendment
 * re-issues the original's certificate for the same work, which the original
 * already carries to billing, so it is never charged.
 */
export function jobIsNotAmendment() {
  return isNull(calibrationJob.supersedesId);
}

/**
 * Refuses a standalone document for an amendment (`billing_job_is_amendment`),
 * naming it and the calibration it corrects.
 */
export async function assertJobsNotAmendments(
  reader: Reader,
  organizationId: string,
  jobIds: readonly number[],
) {
  if (jobIds.length === 0) return;
  const [amendment] = await reader
    .select({
      jobNumber: calibrationJob.jobId,
      supersedesId: calibrationJob.supersedesId,
    })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.organizationId, organizationId),
        inArray(calibrationJob.id, [...jobIds]),
        isNotNull(calibrationJob.supersedesId),
      ),
    )
    .orderBy(calibrationJob.jobId)
    .limit(1);
  if (!amendment?.supersedesId) return;
  const [original] = await reader
    .select({ jobNumber: calibrationJob.jobId })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.organizationId, organizationId),
        eq(calibrationJob.id, amendment.supersedesId),
      ),
    )
    .limit(1);
  const of = original ? ` da calibração ${original.jobNumber}` : "";
  throw invalid(
    "billing_job_is_amendment",
    `A calibração ${amendment.jobNumber} é uma retificação${of} e não é cobrada: o faturamento é o da calibração original.`,
  );
}

type OrderClaim = {
  jobId: number;
  jobNumber: string;
  serviceOrderId: number;
  serviceOrderNumber: string;
};

/**
 * Every non-canceled order that claims one of these jobs, by a link or as its
 * source order, ordered by job number (a job claimed both ways by one order
 * appears twice; callers only look for any or the first).
 */
async function findOrderClaims(
  reader: Reader,
  organizationId: string,
  jobIds: readonly number[],
): Promise<OrderClaim[]> {
  if (jobIds.length === 0) return [];
  const ids = [...jobIds];
  const linked = await reader
    .select({
      jobId: calibrationJob.id,
      jobNumber: calibrationJob.jobId,
      serviceOrderId: serviceOrder.id,
      serviceOrderNumber: serviceOrder.serviceOrderNumber,
    })
    .from(serviceOrderCertificateLink)
    .innerJoin(
      serviceOrder,
      eq(serviceOrder.id, serviceOrderCertificateLink.serviceOrderId),
    )
    .innerJoin(
      calibrationJob,
      eq(calibrationJob.id, serviceOrderCertificateLink.certificateJobId),
    )
    .where(
      and(
        eq(serviceOrderCertificateLink.organizationId, organizationId),
        eq(serviceOrder.organizationId, organizationId),
        eq(calibrationJob.organizationId, organizationId),
        inArray(serviceOrderCertificateLink.certificateJobId, ids),
        ORDER_CLAIMS_JOB,
      ),
    );
  const sourced = await reader
    .select({
      jobId: calibrationJob.id,
      jobNumber: calibrationJob.jobId,
      serviceOrderId: serviceOrder.id,
      serviceOrderNumber: serviceOrder.serviceOrderNumber,
    })
    .from(calibrationJob)
    .innerJoin(
      serviceOrder,
      eq(serviceOrder.id, calibrationJob.sourceServiceOrderId),
    )
    .where(
      and(
        eq(calibrationJob.organizationId, organizationId),
        eq(serviceOrder.organizationId, organizationId),
        inArray(calibrationJob.id, ids),
        ORDER_CLAIMS_JOB,
      ),
    );
  // oxlint-disable-next-line unicorn/no-array-sort -- fresh array; the api build targets ES2022 (no toSorted)
  return [...linked, ...sourced].sort(
    (a, b) =>
      a.jobNumber.localeCompare(b.jobNumber) ||
      a.serviceOrderNumber.localeCompare(b.serviceOrderNumber),
  );
}

/** A service order a calibration belongs to, with what release reads. */
export type ServiceOrderOfJob = {
  serviceOrderId: number;
  unitId: number;
  billingDocumentId: number | null;
};

/**
 * The service orders a calibration belongs to (spec §3.6): opened from it or
 * linked to it, each once, the order it was opened from first. Canceled orders claim nothing and are left out,
 * unless `includeCanceled` (the release route's unit scope, which a canceled
 * order still decides).
 */
export async function loadServiceOrdersOfJob(
  reader: Reader,
  organizationId: string,
  jobId: number,
  options: { includeCanceled?: boolean } = {},
): Promise<ServiceOrderOfJob[]> {
  const columns = {
    serviceOrderId: serviceOrder.id,
    unitId: serviceOrder.unitId,
    billingDocumentId: serviceOrder.billingDocumentId,
  };
  const claims = options.includeCanceled ? undefined : ORDER_CLAIMS_JOB;
  const linked = await reader
    .select(columns)
    .from(serviceOrderCertificateLink)
    .innerJoin(
      serviceOrder,
      eq(serviceOrder.id, serviceOrderCertificateLink.serviceOrderId),
    )
    .where(
      and(
        eq(serviceOrderCertificateLink.organizationId, organizationId),
        eq(serviceOrder.organizationId, organizationId),
        eq(serviceOrderCertificateLink.certificateJobId, jobId),
        claims,
      ),
    );
  const sourced = await reader
    .select(columns)
    .from(calibrationJob)
    .innerJoin(
      serviceOrder,
      eq(serviceOrder.id, calibrationJob.sourceServiceOrderId),
    )
    .where(
      and(
        eq(calibrationJob.organizationId, organizationId),
        eq(serviceOrder.organizationId, organizationId),
        eq(calibrationJob.id, jobId),
        claims,
      ),
    );
  // The order it was opened from first (the release route's unit scope reads
  // the first one), then the linked orders by id.
  // oxlint-disable-next-line unicorn/no-array-sort -- fresh array; the api build targets ES2022 (no toSorted)
  const linkedById = [...linked].sort(
    (a, b) => a.serviceOrderId - b.serviceOrderId,
  );
  const byId = new Map<number, ServiceOrderOfJob>();
  for (const row of [...sourced, ...linkedById]) {
    if (!byId.has(row.serviceOrderId)) byId.set(row.serviceOrderId, row);
  }
  return [...byId.values()];
}

/**
 * Refuses a standalone document for any job that belongs to a service order
 * (`billing_jobs_in_service_order`), naming the first job and its order.
 */
export async function assertJobsNotOfServiceOrders(
  reader: Reader,
  organizationId: string,
  jobIds: readonly number[],
) {
  const [claimed] = await findOrderClaims(reader, organizationId, jobIds);
  if (claimed) {
    throw invalid(
      "billing_jobs_in_service_order",
      `A calibração ${claimed.jobNumber} pertence à OS ${claimed.serviceOrderNumber} e é faturada pela OS, não avulsa.`,
    );
  }
}

/** One calibration of a service order, with what billing it needs. */
export type ServiceOrderCalibration = {
  id: number;
  jobNumber: string;
  status: string;
  /**
   * The price the order's document charges (`calibrationPrice`): the job's
   * commercial snapshot (captured when the job was created); for a job with
   * no snapshot, its agreement term, else the service's catalog price; for a
   * snapshot with no price, the service's catalog price. Null when there is
   * no price to charge.
   */
  priceCents: number | null;
  /** The currency of `priceCents` (null with it). */
  currency: string | null;
  /** The service the calibration charges (the snapshot's name, else the catalog's). */
  serviceName: string | null;
  /**
   * The calibrated instrument as a quote item may name it: its asset's name
   * and model (the quote-repeats-calibration heuristic).
   */
  instrumentNames: string[];
};

/**
 * The calibrations of each order (spec §3.6): opened from it or linked to it,
 * each job once per order. Canceled jobs are included; `isCalibrationBilled`
 * and `isCalibrationPending` sort them. Amendments are not: the original stays
 * the calibration the order charges (and a SUPERSEDED original is billed).
 */
export async function loadServiceOrderCalibrations(
  reader: Reader,
  organizationId: string,
  serviceOrderIds: readonly number[],
): Promise<Map<number, ServiceOrderCalibration[]>> {
  const byOrder = new Map<number, ServiceOrderCalibration[]>();
  if (serviceOrderIds.length === 0) return byOrder;
  const ids = [...serviceOrderIds];
  const columns = {
    id: calibrationJob.id,
    jobNumber: calibrationJob.jobId,
    status: calibrationJob.status,
    customerId: calibrationJob.customerId,
    unitId: calibrationJob.unitId,
    serviceId: calibrationJob.serviceId,
    snapshotId: jobCommercialSnapshot.id,
    snapshotPriceCents: jobCommercialSnapshot.priceCents,
    snapshotCurrency: jobCommercialSnapshot.currency,
    servicePriceCents: service.price,
    serviceCurrency: service.currency,
    snapshotServiceName: jobCommercialSnapshot.serviceName,
    catalogServiceName: service.name,
    assetName: asset.name,
    assetModel: asset.model,
  };
  const assetJoin = and(
    eq(asset.id, calibrationJob.assetId),
    eq(asset.labOrganizationId, organizationId),
  );
  const linked = await reader
    .select({
      ...columns,
      serviceOrderId: serviceOrderCertificateLink.serviceOrderId,
    })
    .from(serviceOrderCertificateLink)
    .innerJoin(
      calibrationJob,
      eq(calibrationJob.id, serviceOrderCertificateLink.certificateJobId),
    )
    .leftJoin(
      jobCommercialSnapshot,
      and(
        eq(jobCommercialSnapshot.jobId, calibrationJob.id),
        eq(jobCommercialSnapshot.organizationId, organizationId),
      ),
    )
    .leftJoin(
      service,
      and(
        eq(service.id, calibrationJob.serviceId),
        eq(service.organizationId, organizationId),
      ),
    )
    .leftJoin(asset, assetJoin)
    .where(
      and(
        eq(serviceOrderCertificateLink.organizationId, organizationId),
        eq(calibrationJob.organizationId, organizationId),
        inArray(serviceOrderCertificateLink.serviceOrderId, ids),
        jobIsNotAmendment(),
      ),
    );
  const sourced = await reader
    .select({
      ...columns,
      serviceOrderId: calibrationJob.sourceServiceOrderId,
    })
    .from(calibrationJob)
    .leftJoin(
      jobCommercialSnapshot,
      and(
        eq(jobCommercialSnapshot.jobId, calibrationJob.id),
        eq(jobCommercialSnapshot.organizationId, organizationId),
      ),
    )
    .leftJoin(
      service,
      and(
        eq(service.id, calibrationJob.serviceId),
        eq(service.organizationId, organizationId),
      ),
    )
    .leftJoin(asset, assetJoin)
    .where(
      and(
        eq(calibrationJob.organizationId, organizationId),
        inArray(calibrationJob.sourceServiceOrderId, ids),
        jobIsNotAmendment(),
      ),
    );

  // A job with no snapshot yet is priced as the billing plan will capture its
  // snapshot (`ensureJobCommercialSnapshot`): the customer's agreement term
  // for the service, else the service's catalog price. One lookup per
  // (customer, unit, service).
  const agreementPrices = new Map<string, AgreementPrice | null>();
  for (const row of [...sourced, ...linked]) {
    if (row.snapshotId !== null) continue;
    const key = `${row.customerId}:${row.unitId}:${row.serviceId}`;
    if (agreementPrices.has(key)) continue;
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction: its statements run one after another.
    const resolution = await resolveApplicableAgreement(
      {
        organizationId,
        customerId: row.customerId,
        unitId: row.unitId,
        serviceId: row.serviceId,
      },
      reader,
    );
    agreementPrices.set(
      key,
      resolution?.term
        ? {
            priceCents: resolution.term.priceCents,
            currency: resolution.term.currency,
          }
        : null,
    );
  }

  const seen = new Set<string>();
  for (const row of [...sourced, ...linked]) {
    if (row.serviceOrderId === null) continue;
    const key = `${row.serviceOrderId}:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = byOrder.get(row.serviceOrderId) ?? [];
    list.push({
      id: row.id,
      jobNumber: row.jobNumber,
      status: row.status,
      ...calibrationPrice(
        row,
        agreementPrices.get(`${row.customerId}:${row.unitId}:${row.serviceId}`),
      ),
      serviceName: row.snapshotServiceName || row.catalogServiceName || null,
      instrumentNames: [row.assetName, row.assetModel].filter(
        (name): name is string => Boolean(name?.trim()),
      ),
    });
    byOrder.set(row.serviceOrderId, list);
  }
  for (const list of byOrder.values()) {
    // oxlint-disable-next-line unicorn/no-array-sort -- this function's own arrays; ES2022 (no toSorted)
    list.sort((a, b) => a.jobNumber.localeCompare(b.jobNumber));
  }
  return byOrder;
}

/** An agreement term's price for a service. */
type AgreementPrice = { priceCents: number; currency: string };

/**
 * The price the order's document charges for one calibration, as
 * `planServiceOrderBilling` computes it: the snapshot's price; a snapshot with
 * no price takes the service's price now (`priceSnapshotFromService`); a job
 * with no snapshot takes its agreement term, else the service's price (the
 * snapshot the plan captures).
 */
function calibrationPrice(
  row: {
    snapshotId: number | null;
    snapshotPriceCents: number | null;
    snapshotCurrency: string | null;
    servicePriceCents: number | null;
    serviceCurrency: string | null;
  },
  agreementTerm: AgreementPrice | null | undefined,
): { priceCents: number | null; currency: string | null } {
  if (row.snapshotId !== null && row.snapshotPriceCents !== null) {
    return {
      priceCents: row.snapshotPriceCents,
      currency: row.snapshotCurrency,
    };
  }
  if (row.snapshotId === null && agreementTerm) return agreementTerm;
  return row.servicePriceCents !== null
    ? { priceCents: row.servicePriceCents, currency: row.serviceCurrency }
    : { priceCents: null, currency: null };
}

const BILLED_JOB_STATUSES: readonly string[] = CERTIFICATE_ISSUED_JOB_STATUSES;

/**
 * A calibration the order's document charges: its certificate is issued
 * (APPROVED, or SUPERSEDED by an amendment, which keeps the same work). The
 * job machine (`packages/schemas/src/job-transitions.ts`) reaches these only
 * through `approve` and a successful render.
 */
export function isCalibrationBilled(status: string) {
  return BILLED_JOB_STATUSES.includes(status);
}

/**
 * A calibration that holds the order's billing back: still DRAFT,
 * IN_PROGRESS, REVIEW, REJECTED, GENERATING_PDF or RENDER_FAILED, so it may
 * still be approved (and charged) or canceled (and not). Billing the order
 * without it would leave it with no way to be charged (it is never avulsa),
 * and billing it unapproved would charge work not delivered. CANCELED is
 * neither billed nor pending.
 */
export function isCalibrationPending(status: string) {
  return status !== "CANCELED" && !isCalibrationBilled(status);
}

/**
 * The order's own amount, before its calibrations: the approved quote's
 * total, or the evaluation fee when it applies (a rejected quote). A quote
 * that was only sent is not charged.
 */
export function serviceOrderOwnAmountCents(order: {
  amountApprovedCents: number;
  evaluationFeeApplied: boolean;
  evaluationFeeCents: number;
}) {
  if (order.amountApprovedCents > 0) return order.amountApprovedCents;
  return order.evaluationFeeApplied ? order.evaluationFeeCents : 0;
}

/**
 * The currency of an order's own work (its quotes, items and evaluation fee)
 * when the caller does not read the order's `currency` column: every order
 * opened before the laboratory currency setting (migration 0148) is in reais.
 */
export const SERVICE_ORDER_OWN_CURRENCY = "BRL";

/**
 * What the billing-readiness views read for one order: its total (own amount
 * plus the billed calibrations' prices) and the inputs of
 * `evaluateOrderBlockers`.
 */
export function serviceOrderBillingFacts(
  order: Parameters<typeof serviceOrderOwnAmountCents>[0] & {
    /** The order's own currency (its column); BRL when absent. */
    currency?: string;
  },
  calibrations: readonly ServiceOrderCalibration[],
) {
  const billed = calibrations.filter((job) => isCalibrationBilled(job.status));
  const ownCents = serviceOrderOwnAmountCents(order);
  const ownCurrency = order.currency ?? SERVICE_ORDER_OWN_CURRENCY;
  const currency = resolveServiceOrderCurrency({
    hasOwnAmount: ownCents > 0,
    ownCurrency,
    calibrations: billed.flatMap((job) =>
      job.priceCents !== null && job.currency !== null
        ? [{ jobNumber: job.jobNumber, currency: job.currency }]
        : [],
    ),
  });
  return {
    amountCents:
      ownCents + billed.reduce((sum, job) => sum + (job.priceCents ?? 0), 0),
    certificateJobStatuses: calibrations.map((job) => job.status),
    unpricedCalibrationCount: billed.filter((job) => job.priceCents === null)
      .length,
    /** The document's currency; the order's own when its currencies conflict. */
    currency: currency.ok ? currency.currency : ownCurrency,
    /** Why the order cannot be billed in one currency, or null. */
    currencyConflict: currency.ok ? null : currency.message,
  };
}

/**
 * The one currency of an order's document (spec §3.6): the order's own work is
 * in the order's currency (the laboratory's when it was opened; reais for every
 * order opened before the setting), and each calibration is priced in its
 * snapshot's (or service's) currency. A document carries one currency, so an
 * order whose prices are in more than one is refused
 * (`service_order_currency_mixed`) instead of summing two currencies; an order
 * with no own amount bills in its calibrations' one currency.
 */
export function resolveServiceOrderCurrency(input: {
  hasOwnAmount: boolean;
  /** The order's own currency; BRL when absent. */
  ownCurrency?: string;
  calibrations: readonly { jobNumber: string; currency: string }[];
}): { ok: true; currency: string } | { ok: false; message: string } {
  const ownCurrency = input.ownCurrency ?? SERVICE_ORDER_OWN_CURRENCY;
  const own = input.hasOwnAmount ? ownCurrency : null;
  const first = input.calibrations[0];
  const currency = own ?? first?.currency ?? ownCurrency;
  const other = input.calibrations.find((job) => job.currency !== currency);
  if (!other) return { ok: true, currency };
  const message = own
    ? `A calibração ${other.jobNumber} desta OS tem preço em ${other.currency}, e o valor da própria OS é em ${own}. Uma OS é faturada em uma só moeda: ajuste o preço do serviço ou o acordo comercial da calibração antes de faturar.`
    : `As calibrações ${first?.jobNumber} (${currency}) e ${other.jobNumber} (${other.currency}) desta OS têm preços em moedas diferentes. Uma OS é faturada em uma só moeda: ajuste o preço do serviço ou o acordo comercial antes de faturar.`;
  return { ok: false, message };
}

/** Where a calibration is billed already, outside the order that asks. */
export type PriorBilling = {
  jobId: number;
  jobNumber: string;
  documentNumber: string | null;
  /** The order whose document bills it; null when it is billed alone. */
  serviceOrderNumber: string | null;
};

/**
 * For each request, the live billings of its jobs outside `exceptOrderId`
 * (the order about to bill or claim them), one per job, by job number: a
 * standalone item (no order), an item of another order naming the job, or
 * another non-canceled order that claims the job and already has a live
 * document (a document written before the order's document named its
 * calibrations). Any of these means the work is billed, so billing or
 * claiming it again would charge it twice. Batched: one read for every
 * order of a readiness view.
 */
async function findPriorBillings(
  reader: Reader,
  organizationId: string,
  requests: readonly { exceptOrderId: number; jobIds: readonly number[] }[],
): Promise<Map<number, PriorBilling[]>> {
  const result = new Map<number, PriorBilling[]>();
  const allIds = [...new Set(requests.flatMap((request) => request.jobIds))];
  if (allIds.length === 0) return result;

  const items = await reader
    .select({
      jobId: calibrationJob.id,
      jobNumber: calibrationJob.jobId,
      documentNumber: billingDocument.documentNumber,
      itemServiceOrderId: billingDocumentItem.serviceOrderId,
      serviceOrderNumber: serviceOrder.serviceOrderNumber,
    })
    .from(billingDocumentItem)
    .innerJoin(
      billingDocument,
      eq(billingDocumentItem.documentId, billingDocument.id),
    )
    .innerJoin(calibrationJob, eq(calibrationJob.id, billingDocumentItem.jobId))
    .leftJoin(
      serviceOrder,
      and(
        eq(serviceOrder.id, billingDocumentItem.serviceOrderId),
        eq(serviceOrder.organizationId, organizationId),
      ),
    )
    .where(
      and(
        eq(billingDocumentItem.organizationId, organizationId),
        eq(billingDocument.organizationId, organizationId),
        eq(calibrationJob.organizationId, organizationId),
        inArray(billingDocumentItem.jobId, allIds),
        inArray(billingDocument.status, LIVE_BILLING_DOCUMENT_STATUSES),
      ),
    )
    .orderBy(calibrationJob.jobId, billingDocument.id);

  // Other orders that claim a job and are billed as a whole.
  const claims = await findOrderClaims(reader, organizationId, allIds);
  const claimOrderIds = [
    ...new Set(claims.map((claim) => claim.serviceOrderId)),
  ];
  const billedOrders = claimOrderIds.length
    ? await reader
        .select({
          serviceOrderId: billingDocumentItem.serviceOrderId,
          documentNumber: billingDocument.documentNumber,
        })
        .from(billingDocumentItem)
        .innerJoin(
          billingDocument,
          eq(billingDocument.id, billingDocumentItem.documentId),
        )
        .where(
          and(
            eq(billingDocumentItem.organizationId, organizationId),
            eq(billingDocument.organizationId, organizationId),
            inArray(billingDocumentItem.serviceOrderId, claimOrderIds),
            inArray(billingDocument.status, LIVE_BILLING_DOCUMENT_STATUSES),
          ),
        )
        .orderBy(billingDocument.id)
    : [];
  const documentOfOrder = new Map<number, string | null>();
  for (const row of billedOrders) {
    if (row.serviceOrderId === null || documentOfOrder.has(row.serviceOrderId))
      continue;
    documentOfOrder.set(row.serviceOrderId, row.documentNumber);
  }

  for (const request of requests) {
    const ids = new Set(request.jobIds);
    const found = new Map<number, PriorBilling>();
    for (const item of items) {
      if (!ids.has(item.jobId) || found.has(item.jobId)) continue;
      if (item.itemServiceOrderId === request.exceptOrderId) continue;
      found.set(item.jobId, {
        jobId: item.jobId,
        jobNumber: item.jobNumber,
        documentNumber: item.documentNumber,
        serviceOrderNumber: item.serviceOrderNumber,
      });
    }
    for (const claim of claims) {
      if (!ids.has(claim.jobId) || found.has(claim.jobId)) continue;
      if (claim.serviceOrderId === request.exceptOrderId) continue;
      if (!documentOfOrder.has(claim.serviceOrderId)) continue;
      found.set(claim.jobId, {
        jobId: claim.jobId,
        jobNumber: claim.jobNumber,
        documentNumber: documentOfOrder.get(claim.serviceOrderId) ?? null,
        serviceOrderNumber: claim.serviceOrderNumber,
      });
    }
    result.set(
      request.exceptOrderId,
      // oxlint-disable-next-line unicorn/no-array-sort -- fresh array; the api build targets ES2022 (no toSorted)
      [...found.values()].sort((a, b) =>
        a.jobNumber.localeCompare(b.jobNumber),
      ),
    );
  }
  return result;
}

async function findPriorBilling(
  reader: Reader,
  organizationId: string,
  jobIds: readonly number[],
  exceptOrderId: number,
): Promise<PriorBilling | null> {
  const billings = await findPriorBillings(reader, organizationId, [
    { exceptOrderId, jobIds },
  ]);
  return billings.get(exceptOrderId)?.[0] ?? null;
}

/**
 * For the readiness views (spec §3.6): the calibrations of each order that
 * are billed elsewhere — alone, or by another order that claims them. Billing
 * the order refuses while any is (`service_order_jobs_already_billed`), so
 * the order reads BLOCKED naming each one and its document, never BILLED
 * through a document that is not its own. Canceled calibrations are left out,
 * as the billing plan leaves them out.
 */
export function loadCalibrationsBilledElsewhere(
  reader: Reader,
  organizationId: string,
  calibrationsByOrder: ReadonlyMap<number, readonly ServiceOrderCalibration[]>,
): Promise<Map<number, PriorBilling[]>> {
  return findPriorBillings(
    reader,
    organizationId,
    [...calibrationsByOrder].map(([orderId, calibrations]) => ({
      exceptOrderId: orderId,
      jobIds: calibrations
        .filter((job) => job.status !== "CANCELED")
        .map((job) => job.id),
    })),
  );
}

function billedWhere(billed: {
  documentNumber: string | null;
  serviceOrderNumber: string | null;
}) {
  const document = documentLabel(billed.documentNumber);
  return billed.serviceOrderNumber
    ? `pela OS ${billed.serviceOrderNumber} ${document}`
    : `avulsa ${document}`;
}

function documentLabel(documentNumber: string | null) {
  return documentNumber ? `no documento ${documentNumber}` : "em um rascunho";
}

/**
 * Refuses to bill a service order while one of these calibrations of it is
 * already billed elsewhere — on its own, or through another order that also
 * claims it (`service_order_jobs_already_billed`): billing the order would
 * charge that work twice. Voiding the other document lifts it.
 */
export async function assertServiceOrderJobsNotBilledElsewhere(
  reader: Reader,
  organizationId: string,
  serviceOrderId: number,
  jobIds: readonly number[],
) {
  const billed = await findPriorBilling(
    reader,
    organizationId,
    jobIds,
    serviceOrderId,
  );
  if (billed) {
    throw invalid(
      "service_order_jobs_already_billed",
      `A calibração ${billed.jobNumber} desta OS já foi faturada ${billedWhere(billed)}. Anule esse documento antes de faturar a OS.`,
    );
  }
}

/**
 * Refuses to link a calibration to a service order while it is already billed
 * — on its own or through another order
 * (`service_order_certificate_already_billed`).
 */
export async function assertJobNotBilledAlone(
  reader: Reader,
  organizationId: string,
  jobId: number,
  serviceOrderId: number,
  action: ClaimAction = "link",
) {
  const billed = await findPriorBilling(
    reader,
    organizationId,
    [jobId],
    serviceOrderId,
  );
  if (billed) {
    throw invalid(
      "service_order_certificate_already_billed",
      action === "reopen"
        ? `A calibração ${billed.jobNumber} desta OS já foi faturada ${billedWhere(billed)} enquanto a OS estava cancelada. Anule esse documento antes de reabrir a OS.`
        : `A calibração ${billed.jobNumber} já foi faturada ${billedWhere(billed)}. Anule esse documento antes de vinculá-la a esta OS.`,
    );
  }
}

/**
 * How a calibration comes to be claimed by an order: linked to it, or the
 * order reopened (a canceled order claims nothing; reopened, it claims its
 * calibrations again).
 */
type ClaimAction = "link" | "reopen";

/**
 * The order's live billing document, if any: the one it points at, or one
 * with an item of the order.
 */
async function findServiceOrderLiveDocument(
  reader: Reader,
  organizationId: string,
  order: { id: number; billingDocumentId: number | null },
): Promise<{ id: number; documentNumber: string | null } | null> {
  const [live] = await reader
    .select({
      id: billingDocument.id,
      documentNumber: billingDocument.documentNumber,
    })
    .from(billingDocument)
    .leftJoin(
      billingDocumentItem,
      and(
        eq(billingDocumentItem.documentId, billingDocument.id),
        eq(billingDocumentItem.organizationId, organizationId),
      ),
    )
    .where(
      and(
        eq(billingDocument.organizationId, organizationId),
        inArray(billingDocument.status, LIVE_BILLING_DOCUMENT_STATUSES),
        or(
          order.billingDocumentId === null
            ? undefined
            : eq(billingDocument.id, order.billingDocumentId),
          eq(billingDocumentItem.serviceOrderId, order.id),
        ),
      ),
    )
    .orderBy(billingDocument.id)
    .limit(1);
  return live ?? null;
}

/**
 * Refuses to unlink a calibration from a service order that already has a
 * live billing document (`service_order_already_billed`): the order's
 * document covers it, and unlinked it would be offered for billing again.
 */
export async function assertServiceOrderNotBilled(
  reader: Reader,
  organizationId: string,
  order: { id: number; billingDocumentId: number | null },
) {
  if (await findServiceOrderLiveDocument(reader, organizationId, order)) {
    throw invalid(
      "service_order_already_billed",
      "A OS já foi faturada: suas calibrações fazem parte da cobrança e não podem ser desvinculadas. Anule o documento da OS antes.",
    );
  }
}

/**
 * Refuses a calibration joining a service order that already has a live
 * billing document (`service_order_billed_late_calibration`), opened from it
 * ("Abrir calibração") or linked to it: the order's document is written, so
 * the new calibration would belong to the order (never avulsa) and still
 * never be charged. Voiding the order's document (it is billed again with the
 * calibration) or opening a new order lifts it.
 */
export async function assertServiceOrderTakesCalibrations(
  reader: Reader,
  organizationId: string,
  order: {
    id: number;
    billingDocumentId: number | null;
    serviceOrderNumber: string;
  },
  action: "open" | "link",
) {
  const live = await findServiceOrderLiveDocument(
    reader,
    organizationId,
    order,
  );
  if (!live) return;
  const document = live.documentNumber
    ? `no documento ${live.documentNumber}`
    : "em um rascunho";
  throw invalid(
    "service_order_billed_late_calibration",
    action === "open"
      ? `A OS ${order.serviceOrderNumber} já foi faturada ${document}: uma calibração aberta agora não seria cobrada. Anule o documento da OS para incluí-la ou abra uma nova OS para esta calibração.`
      : `A OS ${order.serviceOrderNumber} já foi faturada ${document}: uma calibração vinculada agora não seria cobrada. Anule o documento da OS para incluí-la ou vincule a calibração a uma nova OS.`,
  );
}

/**
 * Locks the calibrations an order is about to charge (`FOR NO KEY UPDATE`, by
 * id so two billings never wait on each other in opposite orders). Two orders
 * that claim one calibration and bill at once are serialised here: the second
 * waits for the first to commit, then reads its document and refuses
 * (`service_order_jobs_already_billed`) instead of charging the work twice.
 * A no-key lock still lets rows that only reference the job be written.
 */
export async function lockCalibrationsForBilling(
  locker: Pick<OrgExecutor, "select">,
  organizationId: string,
  jobIds: readonly number[],
) {
  if (jobIds.length === 0) return;
  await locker
    .select({ id: calibrationJob.id })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.organizationId, organizationId),
        inArray(calibrationJob.id, [...jobIds]),
      ),
    )
    .orderBy(calibrationJob.id)
    .for("no key update");
}

/**
 * Refuses to link a calibration to an order while another non-canceled order
 * already claims it — opened from it or linked to it
 * (`service_order_certificate_already_claimed`). A calibration billed by two
 * orders is a dead end: whichever bills first charges it, and the other stays
 * blocked until that document is voided, which blocks the first again. An
 * amendment is never charged, so it may be linked anywhere.
 */
export async function assertJobNotClaimedByAnotherOrder(
  reader: Reader,
  organizationId: string,
  job: { id: number; supersedesId: number | null },
  serviceOrderId: number,
  action: ClaimAction = "link",
) {
  if (job.supersedesId !== null) return;
  const claims = await findOrderClaims(reader, organizationId, [job.id]);
  const other = claims.find((claim) => claim.serviceOrderId !== serviceOrderId);
  if (other) {
    throw invalid(
      "service_order_certificate_already_claimed",
      action === "reopen"
        ? `A calibração ${other.jobNumber} desta OS passou a pertencer à OS ${other.serviceOrderNumber} enquanto esta estava cancelada: uma calibração é cobrada por uma única OS. Desvincule-a da OS ${other.serviceOrderNumber} antes de reabrir esta.`
        : `A calibração ${other.jobNumber} já pertence à OS ${other.serviceOrderNumber}, que a fatura: uma calibração é cobrada por uma única OS.`,
    );
  }
}

/**
 * Reopening a canceled order (spec §3.6, rule 4): a canceled order claims
 * nothing, so while it was canceled another order may have taken one of its
 * calibrations (linked it) or the calibration may have been billed on its own.
 * Reopened as it is, two orders would claim one calibration — whichever bills
 * first charges it and the other stays blocked until that document is voided,
 * a dead end. So the reopen is refused while any of its calibrations (opened
 * from it or linked to it; amendments and canceled calibrations are never
 * charged) is claimed by another non-canceled order
 * (`service_order_certificate_already_claimed`) or billed elsewhere
 * (`service_order_certificate_already_billed`), naming the calibration and
 * the other order or document. The caller holds the order's row lock; the
 * calibrations are locked here (order → calibration, as billing and link lock
 * them), so a link or a standalone document racing the reopen is serialised.
 */
export async function assertServiceOrderCalibrationsUnclaimed(
  locker: Pick<OrgExecutor, "select">,
  organizationId: string,
  serviceOrderId: number,
) {
  const calibrations = (
    (
      await loadServiceOrderCalibrations(locker, organizationId, [
        serviceOrderId,
      ])
    ).get(serviceOrderId) ?? []
  ).filter((job) => job.status !== "CANCELED");
  if (calibrations.length === 0) return;
  await lockCalibrationsForBilling(
    locker,
    organizationId,
    calibrations.map((job) => job.id),
  );
  for (const job of calibrations) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction: its statements run one after another.
    await assertJobNotClaimedByAnotherOrder(
      locker,
      organizationId,
      // loadServiceOrderCalibrations leaves amendments out.
      { id: job.id, supersedesId: null },
      serviceOrderId,
      "reopen",
    );
    // oxlint-disable-next-line eslint/no-await-in-loop -- one transaction: its statements run one after another.
    await assertJobNotBilledAlone(
      locker,
      organizationId,
      job.id,
      serviceOrderId,
      "reopen",
    );
  }
}
