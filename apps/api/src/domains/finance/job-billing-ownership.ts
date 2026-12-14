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

type Reader = Pick<OrgExecutor, "select">;

const ORDER_CLAIMS_JOB = ne(serviceOrder.status, "canceled");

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

export function jobIsNotAmendment() {
  return isNull(calibrationJob.supersedesId);
}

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
  // oxlint-disable-next-line unicorn/no-array-sort
  return [...linked, ...sourced].sort(
    (a, b) =>
      a.jobNumber.localeCompare(b.jobNumber) ||
      a.serviceOrderNumber.localeCompare(b.serviceOrderNumber),
  );
}

export type ServiceOrderOfJob = {
  serviceOrderId: number;
  unitId: number;
  billingDocumentId: number | null;
};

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
  // oxlint-disable-next-line unicorn/no-array-sort
  const linkedById = [...linked].sort(
    (a, b) => a.serviceOrderId - b.serviceOrderId,
  );
  const byId = new Map<number, ServiceOrderOfJob>();
  for (const row of [...sourced, ...linkedById]) {
    if (!byId.has(row.serviceOrderId)) byId.set(row.serviceOrderId, row);
  }
  return [...byId.values()];
}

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

export type ServiceOrderCalibration = {
  id: number;
  jobNumber: string;
  status: string;
  priceCents: number | null;
  currency: string | null;
  serviceName: string | null;
  instrumentNames: string[];
};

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

  const agreementPrices = new Map<string, AgreementPrice | null>();
  for (const row of [...sourced, ...linked]) {
    if (row.snapshotId !== null) continue;
    const key = `${row.customerId}:${row.unitId}:${row.serviceId}`;
    if (agreementPrices.has(key)) continue;
    // oxlint-disable-next-line eslint/no-await-in-loop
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
    // oxlint-disable-next-line unicorn/no-array-sort
    list.sort((a, b) => a.jobNumber.localeCompare(b.jobNumber));
  }
  return byOrder;
}

type AgreementPrice = { priceCents: number; currency: string };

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

export function isCalibrationBilled(status: string) {
  return BILLED_JOB_STATUSES.includes(status);
}

export function isCalibrationPending(status: string) {
  return status !== "CANCELED" && !isCalibrationBilled(status);
}

export function serviceOrderOwnAmountCents(order: {
  amountApprovedCents: number;
  evaluationFeeApplied: boolean;
  evaluationFeeCents: number;
}) {
  if (order.amountApprovedCents > 0) return order.amountApprovedCents;
  return order.evaluationFeeApplied ? order.evaluationFeeCents : 0;
}

export const SERVICE_ORDER_OWN_CURRENCY = "BRL";

export function serviceOrderBillingFacts(
  order: Parameters<typeof serviceOrderOwnAmountCents>[0] & {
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
    currency: currency.ok ? currency.currency : ownCurrency,
    currencyConflict: currency.ok ? null : currency.message,
  };
}

export function resolveServiceOrderCurrency(input: {
  hasOwnAmount: boolean;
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

export type PriorBilling = {
  jobId: number;
  jobNumber: string;
  documentNumber: string | null;
  serviceOrderNumber: string | null;
};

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
      // oxlint-disable-next-line unicorn/no-array-sort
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

type ClaimAction = "link" | "reopen";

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
    // oxlint-disable-next-line eslint/no-await-in-loop
    await assertJobNotClaimedByAnotherOrder(
      locker,
      organizationId,
      { id: job.id, supersedesId: null },
      serviceOrderId,
      "reopen",
    );
    // oxlint-disable-next-line eslint/no-await-in-loop
    await assertJobNotBilledAlone(
      locker,
      organizationId,
      job.id,
      serviceOrderId,
      "reopen",
    );
  }
}
