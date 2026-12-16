import { errorMessage } from "@calibra-facil/shared/telemetry";
import { readLabTimeZone } from "../../lib/lab-time-zone";
import { labToday } from "@calibra-facil/shared/calendar-date";
import { withOrg } from "../../lib/org-context";
import type { OrgDb, OrgExecutor } from "@calibra-facil/db/for-org";
import {
  type CustomerAddress,
  type CustomerCompliance,
  billingDocument,
  billingDocumentItem,
  commercialAgreement,
  customer,
  financialAuditLog,
  jobCommercialSnapshot,
  organizationUnit,
  receivableInstallment,
  calibrationJob,
  service,
  serviceOrder,
  serviceOrderQuote,
  serviceOrderQuoteItem,
} from "@calibra-facil/db/schema";
import {
  type BillingBlocker,
  type BillingReviewWarning,
  type BillingDocumentStatus,
  type CommercialAgreementStatus,
  DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
  calculateFinancialDueDate,
  resolveIssuedDueDate,
  getBillingBlockerCodeLabel,
  isCalendarDatePast,
  isServiceOrderBillable,
  type FinancialStatus,
  type IntegrationBillingDocumentPayload,
  ISSUED_BILLING_DOCUMENT_STATUSES,
} from "@calibra-facil/shared";
import {
  and,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { BILLING_DOCUMENT_MACHINE } from "@calibra-facil/schemas/machines";
import type { IntegrationsEnv } from "./integrations/integrations-env";
import { buildUnitScopeCondition } from "../../lib/units";
import { orgDb } from "../../lib/org-db";
import {
  getIntegrationRecord,
  writeIntegrationEvent,
} from "./integrations/records";
import { pushBillingDocument } from "./integrations/billing-push";
import {
  findUnitFinancialErp,
  unitScopeCondition,
  type IntegrationUnitScope,
} from "./integrations/unit-scope";
import {
  assertServiceOrderJobsNotBilledElsewhere,
  isCalibrationBilled,
  isCalibrationPending,
  loadServiceOrderCalibrations,
  lockCalibrationsForBilling,
  resolveServiceOrderCurrency,
} from "./job-billing-ownership";
import {
  findQuoteCalibrationOverlaps,
  loadApprovedQuotes,
  quoteReviewWarnings,
  serviceOrderOwnLines,
} from "./order-billing-preview";
import { resolveApplicableAgreement } from "./agreement-terms";
import { DomainError, invalid } from "../../lib/domain-errors";
import {
  extractPgErrorCode,
  isTransientDatabaseError,
} from "../../lib/db-errors";
import { settleOpenAutomaticSends } from "./automatic-send-open-order";
import { applyDocumentTaxes, freezeDocumentTaxes } from "./billing-taxes";
import { getLabCalendarDay } from "@calibra-facil/shared/calendar-date";
import { customerPrimaryIdentifier } from "../../lib/party-identifiers";

type FinanceDbExecutor = Pick<OrgExecutor, "insert" | "select" | "update">;

type FinanceRawExecutor = Pick<
  OrgExecutor,
  "execute" | "insert" | "select" | "update"
>;

export type JobFinancialContext = {
  documentId: number | null;
  financialStatus: FinancialStatus;
  invoiceDocumentNumber: string | null;
  invoiceEligibility: boolean;
  overdueBalanceFlag: boolean;
};

export type CustomerFinancialSummary = {
  openDocumentsCount: number;
  overdueDocumentsCount: number;
  openBalanceCents: number;
  overdueBalanceCents: number;
  overdueBalanceFlag: boolean;
};

export type ActiveCommercialAgreementSummary = {
  id: number;
  publicId: string;
  agreementCode: string | null;
  title: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  currency: string;
  defaultPaymentTermDays: number;
};

const OPERATIONAL_FINANCE_SYSTEM_VERSION = "finance-v1";

export function evaluateOrderBlockers(input: {
  customer: {
    taxId: string | null;
    email: string | null;
    address: CustomerAddress | null;
  };
  certificateJobStatuses: string[];
  amountCents: number;
  unpricedCalibrationCount?: number;
  calibrationsBilledElsewhere?: readonly {
    jobNumber: string;
    documentNumber: string | null;
    serviceOrderNumber: string | null;
  }[];
  unmappedCatalogPartCount?: number;
  currencyConflict?: string | null;
}): BillingBlocker[] {
  const blockers: BillingBlocker[] = [];
  const { customer: c, certificateJobStatuses, amountCents } = input;

  if (!c.taxId?.trim()) {
    blockers.push({
      code: "BLOCKED_BY_CUSTOMER_DATA",
      label: "CPF/CNPJ do cliente ausente",
      owner: "finance",
      fixAction: "Informe o CPF ou CNPJ do cliente",
      scope: "customer",
    });
  }
  if (!c.email?.trim()) {
    blockers.push({
      code: "BLOCKED_BY_CUSTOMER_DATA",
      label: "E-mail do cliente ausente",
      owner: "finance",
      fixAction: "Informe um e-mail válido para o cliente",
      scope: "customer",
    });
  }
  const addressIncomplete =
    !c.address || !c.address.city?.trim() || !c.address.subdivision?.trim();
  if (addressIncomplete) {
    blockers.push({
      code: "BLOCKED_BY_CUSTOMER_DATA",
      label: "Endereço do cliente incompleto",
      owner: "finance",
      fixAction: "Complete cidade e estado no endereço do cliente",
      scope: "customer",
    });
  }

  const pendingCalibrations =
    certificateJobStatuses.filter(isCalibrationPending).length;
  if (pendingCalibrations > 0) {
    blockers.push({
      code: "BLOCKED_BY_CERTIFICATE_STATUS",
      label:
        pendingCalibrations === 1
          ? "1 calibração da OS ainda não aprovada"
          : `${pendingCalibrations} calibrações da OS ainda não aprovadas`,
      owner: "lab_ops",
      fixAction: "Aprove ou cancele as calibrações da OS antes de faturá-la",
      scope: "order",
    });
  }

  if (amountCents <= 0) {
    blockers.push({
      code: "BLOCKED_BY_UNMAPPED_SERVICE",
      label: getBillingBlockerCodeLabel("BLOCKED_BY_UNMAPPED_SERVICE"),
      owner: "admin",
      fixAction: "Defina o valor aprovado ou o mapeamento do serviço",
      scope: "all_future",
    });
  }

  const unpricedCalibrations = input.unpricedCalibrationCount ?? 0;
  if (unpricedCalibrations > 0) {
    blockers.push({
      code: "BLOCKED_BY_UNMAPPED_SERVICE",
      label:
        unpricedCalibrations === 1
          ? "1 calibração da OS sem preço de serviço"
          : `${unpricedCalibrations} calibrações da OS sem preço de serviço`,
      owner: "admin",
      fixAction: "Defina o preço do serviço das calibrações da OS",
      scope: "order",
    });
  }

  for (const billed of input.calibrationsBilledElsewhere ?? []) {
    const where = billed.serviceOrderNumber
      ? `pela OS ${billed.serviceOrderNumber}`
      : "à parte";
    const document = billed.documentNumber
      ? `no documento ${billed.documentNumber}`
      : "em um rascunho";
    blockers.push({
      code: "BLOCKED_BY_POLICY",
      label: `Calibração ${billed.jobNumber} já faturada ${where} ${document}: anule-o para faturar a OS`,
      owner: "finance",
      fixAction: billed.documentNumber
        ? `Anule o documento ${billed.documentNumber} para faturar a OS com a calibração`
        : "Anule o rascunho que fatura a calibração para faturar a OS",
      scope: "order",
    });
  }

  if (input.currencyConflict) {
    blockers.push({
      code: "BLOCKED_BY_POLICY",
      label: input.currencyConflict,
      owner: "commercial",
      fixAction:
        "Deixe os preços da OS e das suas calibrações na mesma moeda antes de faturar",
      scope: "order",
    });
  }

  const unmappedParts = input.unmappedCatalogPartCount ?? 0;
  if (unmappedParts > 0) {
    blockers.push({
      code: "BLOCKED_BY_UNMAPPED_SERVICE",
      label:
        unmappedParts === 1
          ? "1 peça sem material do catálogo vinculado"
          : `${unmappedParts} peças sem material do catálogo vinculado`,
      owner: "commercial",
      fixAction: "Vincule as peças do orçamento a materiais do catálogo",
      scope: "order",
    });
  }

  return blockers;
}

export interface ServiceOrderBillingDocumentLinkInput {
  serviceOrderId: number;
  directBillingDocumentId: number | null;
}

export interface ResolvedBillingDocumentLink {
  documentId: number;
  status: string;
  exportStatus: string;
}

export function resolveServiceOrderBillingDocumentLinks(
  inputs: ServiceOrderBillingDocumentLinkInput[],
  organizationId: string,
  executor: Pick<OrgExecutor, "select">,
): Promise<Map<number, ResolvedBillingDocumentLink>> {
  return resolveBillingDocumentLinksOn(executor, inputs, organizationId);
}

async function resolveBillingDocumentLinksOn(
  executor: Pick<OrgExecutor, "select">,
  inputs: ServiceOrderBillingDocumentLinkInput[],
  organizationId: string,
): Promise<Map<number, ResolvedBillingDocumentLink>> {
  const serviceOrderIds = inputs.map((input) => input.serviceOrderId);

  const linkItems = serviceOrderIds.length
    ? await executor
        .select({
          documentId: billingDocumentItem.documentId,
          serviceOrderId: billingDocumentItem.serviceOrderId,
        })
        .from(billingDocumentItem)
        .innerJoin(
          billingDocument,
          eq(billingDocumentItem.documentId, billingDocument.id),
        )
        .where(
          and(
            eq(billingDocument.organizationId, organizationId),
            ne(billingDocument.status, "VOID"),
            inArray(billingDocumentItem.serviceOrderId, serviceOrderIds),
          ),
        )
    : [];

  const candidateDocIds = new Set<number>();
  for (const input of inputs) {
    if (input.directBillingDocumentId) {
      candidateDocIds.add(input.directBillingDocumentId);
    }
  }
  for (const item of linkItems) candidateDocIds.add(item.documentId);

  const docs = candidateDocIds.size
    ? await executor
        .select({
          id: billingDocument.id,
          status: billingDocument.status,
          exportStatus: billingDocument.exportStatus,
        })
        .from(billingDocument)
        .where(
          and(
            inArray(billingDocument.id, [...candidateDocIds]),
            eq(billingDocument.organizationId, organizationId),
            ne(billingDocument.status, "VOID"),
          ),
        )
    : [];
  const docById = new Map(docs.map((doc) => [doc.id, doc]));

  const docIdByOrderId = new Map<number, number>();
  for (const item of linkItems) {
    if (item.serviceOrderId) {
      docIdByOrderId.set(item.serviceOrderId, item.documentId);
    }
  }

  const resolved = new Map<number, ResolvedBillingDocumentLink>();
  for (const input of inputs) {
    const direct = input.directBillingDocumentId
      ? docById.get(input.directBillingDocumentId)
      : undefined;
    const viaItem = docIdByOrderId.get(input.serviceOrderId);
    const doc = direct ?? (viaItem ? docById.get(viaItem) : undefined);
    if (doc) {
      resolved.set(input.serviceOrderId, {
        documentId: doc.id,
        status: doc.status,
        exportStatus: doc.exportStatus,
      });
    }
  }

  return resolved;
}

function getAgreementDisplayCode(agreement: {
  agreementCode: string | null;
  id: number;
}) {
  return agreement.agreementCode?.trim() || `Contrato #${agreement.id}`;
}

function toLowerBillingDocumentStatus(
  status: BillingDocumentStatus,
): IntegrationBillingDocumentPayload["status"] {
  switch (status) {
    case "DRAFT":
      return "draft";
    case "ISSUED":
      return "issued";
    case "PAID":
      return "paid";
    case "OVERDUE":
      return "overdue";
    case "VOID":
      return "void";
  }

  throw new Error(`Status de documento financeiro invalido: ${status}`);
}

export async function loadCustomerActiveCommercialAgreement(
  organizationId: string,
  customerId: number,
  executor: Pick<OrgExecutor, "select">,
): Promise<ActiveCommercialAgreementSummary | null> {
  const now = labToday(
    new Date(),
    await readLabTimeZone(executor, organizationId),
  );
  const [agreement] = await executor
    .select({
      id: commercialAgreement.id,
      publicId: commercialAgreement.publicId,
      agreementCode: commercialAgreement.agreementCode,
      title: commercialAgreement.title,
      effectiveFrom: commercialAgreement.effectiveFrom,
      effectiveTo: commercialAgreement.effectiveTo,
      currency: commercialAgreement.currency,
      defaultPaymentTermDays: commercialAgreement.defaultPaymentTermDays,
    })
    .from(commercialAgreement)
    .where(
      and(
        eq(commercialAgreement.organizationId, organizationId),
        eq(commercialAgreement.customerId, customerId),
        eq(
          commercialAgreement.status,
          "ACTIVE" satisfies CommercialAgreementStatus,
        ),
        lte(commercialAgreement.effectiveFrom, now),
        or(
          isNull(commercialAgreement.effectiveTo),
          gte(commercialAgreement.effectiveTo, now),
        ),
      ),
    )
    .orderBy(
      desc(commercialAgreement.effectiveFrom),
      desc(commercialAgreement.id),
    )
    .limit(1);
  if (!agreement) {
    return null;
  }
  return {
    ...agreement,
    effectiveFrom: agreement.effectiveFrom.toISOString(),
    effectiveTo: agreement.effectiveTo?.toISOString() ?? null,
  };
}

export function syncComplianceWithActiveAgreement(
  currentCompliance: CustomerCompliance | null | undefined,
  activeAgreement: ActiveCommercialAgreementSummary | null,
): CustomerCompliance {
  const baseCompliance: CustomerCompliance = {
    qualificationStatus: currentCompliance?.qualificationStatus ?? "pending",
    qualityRequirementsAcknowledged:
      currentCompliance?.qualityRequirementsAcknowledged ?? false,
    qualificationDate: currentCompliance?.qualificationDate,
    qualificationExpiresAt: currentCompliance?.qualificationExpiresAt,
    contractAgreementId: currentCompliance?.contractAgreementId,
    contractNumber: currentCompliance?.contractNumber,
    contractSignedAt: currentCompliance?.contractSignedAt,
    contractExpiresAt: currentCompliance?.contractExpiresAt,
    qualityRequirementsAcknowledgedAt:
      currentCompliance?.qualityRequirementsAcknowledgedAt,
    notes: currentCompliance?.notes,
  };

  if (!activeAgreement) {
    return {
      ...baseCompliance,
      contractAgreementId: undefined,
      contractNumber: undefined,
      contractSignedAt: undefined,
      contractExpiresAt: undefined,
      qualityRequirementsAcknowledged: false,
      qualityRequirementsAcknowledgedAt: undefined,
    };
  }

  const agreementChanged =
    baseCompliance.contractAgreementId !== activeAgreement.id;

  return {
    ...baseCompliance,
    contractAgreementId: activeAgreement.id,
    contractNumber: getAgreementDisplayCode(activeAgreement),
    contractExpiresAt: activeAgreement.effectiveTo ?? undefined,
    ...(agreementChanged
      ? {
          contractSignedAt: undefined,
          qualityRequirementsAcknowledged: false,
          qualityRequirementsAcknowledgedAt: undefined,
        }
      : {}),
  };
}

type EnsureJobCommercialSnapshotParams = {
  actorUserId?: string | null;
  customerId: number;
  jobId: number;
  organizationId: string;
  serviceId: number;
  unitId: number;
};

export function ensureJobCommercialSnapshot(
  params: EnsureJobCommercialSnapshotParams,
  executor: FinanceDbExecutor,
) {
  return ensureSnapshotOn(executor, params);
}

async function ensureSnapshotOn(
  runner: FinanceDbExecutor,
  params: EnsureJobCommercialSnapshotParams,
) {
  const [existing] = await runner
    .select()
    .from(jobCommercialSnapshot)
    .where(
      and(
        eq(jobCommercialSnapshot.jobId, params.jobId),
        eq(jobCommercialSnapshot.organizationId, params.organizationId),
      ),
    )
    .limit(1);

  if (existing) {
    return existing;
  }

  const [serviceData] = await runner
    .select({
      id: service.id,
      name: service.name,
      price: service.price,
      currency: service.currency,
    })
    .from(service)
    .where(
      and(
        eq(service.id, params.serviceId),
        eq(service.organizationId, params.organizationId),
      ),
    )
    .limit(1);

  if (!serviceData) {
    throw new Error("Servico nao encontrado para snapshot comercial");
  }

  const agreementResolution = await resolveApplicableAgreement(
    {
      organizationId: params.organizationId,
      customerId: params.customerId,
      unitId: params.unitId,
      serviceId: params.serviceId,
    },
    runner,
  );

  const [snapshot] = await runner
    .insert(jobCommercialSnapshot)
    .values({
      jobId: params.jobId,
      organizationId: params.organizationId,
      customerId: params.customerId,
      unitId: params.unitId,
      serviceId: params.serviceId,
      agreementId: agreementResolution?.agreement.id ?? null,
      sourceType: agreementResolution ? "AGREEMENT" : "SERVICE_CATALOG",
      serviceName: serviceData.name,
      priceCents:
        agreementResolution?.term?.priceCents ?? serviceData.price ?? null,
      currency: agreementResolution?.term?.currency ?? serviceData.currency,
      paymentTermDays:
        agreementResolution?.agreement.defaultPaymentTermDays ??
        DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
      capturedBySystemVersion: OPERATIONAL_FINANCE_SYSTEM_VERSION,
    })
    .returning();

  if (!snapshot) {
    throw new Error("Falha ao criar snapshot comercial");
  }

  if (params.actorUserId) {
    await runner.insert(financialAuditLog).values({
      organizationId: params.organizationId,
      entityType: "snapshot",
      entityId: String(snapshot.id),
      action: "snapshot.create",
      changes: {
        jobId: params.jobId,
        sourceType: snapshot.sourceType,
        agreementId: snapshot.agreementId,
        priceCents: snapshot.priceCents,
        paymentTermDays: snapshot.paymentTermDays,
      },
      performedBy: params.actorUserId,
    });
  }

  return snapshot;
}

type EnsureJobCommercialSnapshotFromJobParams = {
  actorUserId?: string | null;
  jobId: number;
  organizationId: string;
};

export function ensureJobCommercialSnapshotFromJob(
  params: EnsureJobCommercialSnapshotFromJobParams,
  executor: FinanceDbExecutor,
) {
  return ensureSnapshotFromJobOn(executor, params);
}

async function ensureSnapshotFromJobOn(
  runner: FinanceDbExecutor,
  params: EnsureJobCommercialSnapshotFromJobParams,
) {
  const [job] = await runner
    .select({
      id: calibrationJob.id,
      customerId: calibrationJob.customerId,
      unitId: calibrationJob.unitId,
      serviceId: calibrationJob.serviceId,
    })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.id, params.jobId),
        eq(calibrationJob.organizationId, params.organizationId),
      ),
    )
    .limit(1);

  if (!job) {
    throw new Error("Job nao encontrado para snapshot comercial");
  }

  return ensureJobCommercialSnapshot(
    {
      actorUserId: params.actorUserId,
      jobId: job.id,
      organizationId: params.organizationId,
      customerId: job.customerId,
      unitId: job.unitId,
      serviceId: job.serviceId,
    },
    runner,
  );
}

export async function loadJobFinancialContexts(
  organizationId: string,
  jobIds: number[],
  executor: Pick<OrgExecutor, "select">,
) {
  if (jobIds.length === 0) {
    return new Map<number, JobFinancialContext>();
  }

  const rows = await executor
    .select({
      jobId: billingDocumentItem.jobId,
      documentId: billingDocument.id,
      documentNumber: billingDocument.documentNumber,
      documentStatus: billingDocument.status,
      dueDate: billingDocument.dueDate,
      installmentStatus: receivableInstallment.status,
    })
    .from(billingDocumentItem)
    .innerJoin(
      billingDocument,
      eq(billingDocumentItem.documentId, billingDocument.id),
    )
    .leftJoin(
      receivableInstallment,
      eq(receivableInstallment.documentId, billingDocument.id),
    )
    .where(
      and(
        eq(billingDocument.organizationId, organizationId),
        inArray(billingDocumentItem.jobId, jobIds),
      ),
    )
    .orderBy(desc(billingDocument.createdAt));

  const now = new Date();
  const timeZone = await readLabTimeZone(executor, organizationId);
  const result = new Map<number, JobFinancialContext>();

  for (const row of rows) {
    if (!row.jobId || result.has(row.jobId)) {
      continue;
    }

    const financialStatus =
      row.documentStatus === "VOID"
        ? "UNBILLED"
        : row.documentStatus === "ISSUED" &&
            isCalendarDatePast(row.dueDate, now, timeZone) &&
            row.installmentStatus !== "PAID"
          ? "OVERDUE"
          : row.documentStatus;

    result.set(row.jobId, {
      documentId: financialStatus === "UNBILLED" ? null : row.documentId,
      financialStatus,
      invoiceDocumentNumber:
        financialStatus === "UNBILLED" ? null : row.documentNumber,
      invoiceEligibility: financialStatus === "UNBILLED",
      overdueBalanceFlag: financialStatus === "OVERDUE",
    });
  }

  for (const jobId of jobIds) {
    if (!result.has(jobId)) {
      result.set(jobId, {
        documentId: null,
        financialStatus: "UNBILLED",
        invoiceDocumentNumber: null,
        invoiceEligibility: true,
        overdueBalanceFlag: false,
      });
    }
  }

  return result;
}

export async function loadCustomerFinancialSummary(
  organizationId: string,
  customerId: number,
  executor: Pick<OrgExecutor, "select">,
): Promise<CustomerFinancialSummary> {
  const rows = await executor
    .select({
      documentStatus: billingDocument.status,
      totalCents: billingDocument.totalCents,
      dueDate: billingDocument.dueDate,
    })
    .from(billingDocument)
    .where(
      and(
        eq(billingDocument.organizationId, organizationId),
        eq(billingDocument.customerId, customerId),
        inArray(billingDocument.status, ["ISSUED", "OVERDUE", "PAID"]),
      ),
    );

  const now = new Date();
  const timeZone = await readLabTimeZone(executor, organizationId);
  let openDocumentsCount = 0;
  let overdueDocumentsCount = 0;
  let openBalanceCents = 0;
  let overdueBalanceCents = 0;

  for (const row of rows) {
    if (row.documentStatus === "PAID") {
      continue;
    }

    openDocumentsCount += 1;
    openBalanceCents += row.totalCents;

    if (
      row.documentStatus === "OVERDUE" ||
      isCalendarDatePast(row.dueDate, now, timeZone)
    ) {
      overdueDocumentsCount += 1;
      overdueBalanceCents += row.totalCents;
    }
  }

  return {
    openDocumentsCount,
    overdueDocumentsCount,
    openBalanceCents,
    overdueBalanceCents,
    overdueBalanceFlag: overdueDocumentsCount > 0,
  };
}

async function getNextBillingDocumentSequence(
  organizationId: string,
  year: number,
  executor: FinanceRawExecutor,
) {
  const prefix = `FIN-${year}-`;
  const sequenceSql = sql<number>`coalesce(cast(substring(${billingDocument.documentNumber} from '[0-9]+$') as integer), 0)`;

  await executor.execute(
    sql`select pg_advisory_xact_lock(hashtext(${organizationId}), ${year} + 1000)`,
  );

  const [result] = await executor
    .select({ sequence: sequenceSql })
    .from(billingDocument)
    .where(
      and(
        eq(billingDocument.organizationId, organizationId),
        ilike(billingDocument.documentNumber, `${prefix}%`),
      ),
    )
    .orderBy(desc(sequenceSql))
    .limit(1)
    .for("update");

  return (result?.sequence ?? 0) + 1;
}

export async function generateBillingDocumentNumber(
  organizationId: string,
  executor: FinanceRawExecutor,
) {
  const { year } = getLabCalendarDay(
    new Date(),
    await readLabTimeZone(executor, organizationId),
  );
  const sequence = await getNextBillingDocumentSequence(
    organizationId,
    year,
    executor,
  );

  return `FIN-${year}-${sequence.toString().padStart(4, "0")}`;
}

export function loadBillingDocumentExportPayload(
  organizationId: string,
  documentId: number,
  executor: Pick<OrgExecutor, "select">,
): Promise<IntegrationBillingDocumentPayload | null> {
  return readBillingDocumentExportPayload(executor, organizationId, documentId);
}

async function readBillingDocumentExportPayload(
  reader: Pick<OrgExecutor, "select">,
  organizationId: string,
  documentId: number,
): Promise<IntegrationBillingDocumentPayload | null> {
  const [document] = await reader
    .select({
      id: billingDocument.id,
      documentNumber: billingDocument.documentNumber,
      organizationId: billingDocument.organizationId,
      unitId: billingDocument.unitId,
      unitName: organizationUnit.name,
      customerId: billingDocument.customerId,
      customerName: customer.name,
      totalCents: billingDocument.totalCents,
      currency: billingDocument.currency,
      issueDate: billingDocument.issueDate,
      dueDate: billingDocument.dueDate,
      status: billingDocument.status,
    })
    .from(billingDocument)
    .innerJoin(customer, eq(billingDocument.customerId, customer.id))
    .innerJoin(
      organizationUnit,
      eq(billingDocument.unitId, organizationUnit.id),
    )
    .where(
      and(
        eq(billingDocument.id, documentId),
        eq(billingDocument.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!document) {
    return null;
  }

  const items = await reader
    .select({
      id: billingDocumentItem.id,
      description: billingDocumentItem.description,
      quantity: billingDocumentItem.quantity,
      unitPriceCents: billingDocumentItem.unitPriceCents,
      totalCents: billingDocumentItem.totalCents,
      materialId: billingDocumentItem.materialId,
      jobDisplayId: calibrationJob.jobId,
      serviceId: calibrationJob.serviceId,
    })
    .from(billingDocumentItem)
    .leftJoin(calibrationJob, eq(billingDocumentItem.jobId, calibrationJob.id))
    .where(eq(billingDocumentItem.documentId, document.id))
    .orderBy(billingDocumentItem.sortOrder, billingDocumentItem.id);

  return {
    externalId: `billing_document:${document.id}`,
    documentNumber: document.documentNumber,
    organizationId: document.organizationId,
    unitId: document.unitId,
    unitName: document.unitName,
    customerExternalId: `customer:${document.customerId}`,
    customerName: document.customerName,
    totalCents: document.totalCents,
    currency: document.currency,
    issueDate: document.issueDate?.toISOString?.() ?? null,
    dueDate: document.dueDate?.toISOString?.() ?? null,
    status: toLowerBillingDocumentStatus(document.status),
    items: items.map((item) => ({
      lineId: `billing_document_item:${item.id}`,
      jobId: item.jobDisplayId ?? null,
      catalogItemExternalId: item.serviceId
        ? `service:${item.serviceId}`
        : item.materialId
          ? `material:${item.materialId}`
          : null,
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalCents: item.totalCents,
    })),
  };
}

export async function loadBillingDocumentPayloadsForIntegration(
  organizationId: string,
  limit: number,
  executor: Pick<OrgExecutor, "select">,
  unitId: IntegrationUnitScope,
) {
  const documents = await executor
    .select({
      id: billingDocument.id,
    })
    .from(billingDocument)
    .where(
      and(
        eq(billingDocument.organizationId, organizationId),
        inArray(billingDocument.status, ISSUED_BILLING_DOCUMENT_STATUSES),
        unitScopeCondition(billingDocument.unitId, unitId),
      ),
    )
    .orderBy(desc(billingDocument.issueDate), desc(billingDocument.createdAt))
    .limit(limit);
  const payloads = await Promise.all(
    documents.map((document) =>
      loadBillingDocumentExportPayload(organizationId, document.id, executor),
    ),
  );
  return payloads.filter(
    (payload): payload is IntegrationBillingDocumentPayload => payload !== null,
  );
}

class NoActiveErpIntegration extends Error {
  constructor() {
    super("Nenhuma integração ERP ativa encontrada");
    this.name = "NoActiveErpIntegration";
  }
}

export async function exportBillingDocumentToPrimaryIntegration(params: {
  documentId: number;
  env: IntegrationsEnv;
  organizationId: string;
}) {
  const { record, payload } = await orgDb(params.organizationId).transaction(
    async (o) => {
      const [document] = await o
        .select({ unitId: billingDocument.unitId })
        .from(billingDocument)
        .where(
          and(
            eq(billingDocument.id, params.documentId),
            eq(billingDocument.organizationId, params.organizationId),
          ),
        )
        .limit(1);
      if (!document) return { record: null, payload: null };
      const active = await findUnitFinancialErp(
        o,
        params.organizationId,
        document.unitId,
      );
      if (!active) return { record: null, payload: null };

      const loaded = await getIntegrationRecord(
        params.organizationId,
        active.integrationId,
        o,
      );
      const exportPayload = loaded
        ? await loadBillingDocumentExportPayload(
            params.organizationId,
            params.documentId,
            o,
          )
        : null;
      return { record: loaded, payload: exportPayload };
    },
  );

  if (!record) {
    throw new NoActiveErpIntegration();
  }
  if (!payload) {
    throw new Error("Documento financeiro nao encontrado");
  }

  let remoteEntityId: string | null;
  try {
    remoteEntityId = await pushBillingDocument({
      record,
      payload,
      env: params.env,
    });
  } catch (error) {
    await orgDb(params.organizationId).transaction(async (o) => {
      await o
        .update(billingDocument)
        .set({
          exportStatus: "FAILED",
          updatedAt: new Date(),
        })
        .where(eq(billingDocument.id, params.documentId));
      await writeIntegrationEvent(
        {
          integrationId: record.integration.id,
          organizationId: params.organizationId,
          level: "error",
          event: "finance.document_export.failed",
          message: `Falha ao exportar documento financeiro ${payload.externalId}`,
          details: {
            documentId: params.documentId,
            provider: record.integration.provider,
            error: errorMessage(error),
          },
        },
        o,
      );
    });
    throw error;
  }

  await orgDb(params.organizationId).transaction(async (o) => {
    await o
      .update(billingDocument)
      .set({
        exportStatus: "EXPORTED",
        exportedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(billingDocument.id, params.documentId));
    await writeIntegrationEvent(
      {
        integrationId: record.integration.id,
        organizationId: params.organizationId,
        level: "info",
        event: "finance.document_export.completed",
        message: `Documento financeiro ${payload.externalId} exportado com sucesso`,
        details: { documentId: params.documentId, remoteEntityId },
      },
      o,
    );
  });

  return payload;
}

export function buildDefaultDueDate(
  paymentTermDays = DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
) {
  return calculateFinancialDueDate(new Date(), paymentTermDays);
}

type FinanceUnitScope = Parameters<typeof buildUnitScopeCondition>[1];

export interface SendServiceOrderResult {
  serviceOrderId: number;
  ok: boolean;
  billingDocumentId: number | null;
  error: string | null;
  alreadyBilled?: boolean;
  deferred?: ServiceOrderSendDeferral;
  exportStatus?: "exported" | "not_configured" | "failed";
  exportError?: string | null;
}

type ServiceOrderSendDeferral =
  | "order_not_ready"
  | "calibrations_pending"
  | "review_needed"
  | "blocked"
  | "retry";

const SENT_BY_PERSON_REASON =
  'Faturada por uma pessoa ("Enviar"): o envio automático foi encerrado.';

export function settleAutomaticSendsOnManualBilling(
  o: OrgDb,
  params: {
    organizationId: string;
    serviceOrderId: number;
    actorUserId: string;
    billingDocumentId: number;
  },
) {
  return settleOpenAutomaticSends(o, {
    organizationId: params.organizationId,
    serviceOrderId: params.serviceOrderId,
    outcome: "skipped_already_sent",
    actorUserId: params.actorUserId,
    reason: SENT_BY_PERSON_REASON,
    providerResponseSummary: { billingDocumentId: params.billingDocumentId },
  });
}

const AUTOMATIC_SEND_FIXABLE_REFUSALS: ReadonlySet<string> = new Set([
  "service_order_calibration_unpriced",
  "service_order_currency_mixed",
  "service_order_jobs_already_billed",
]);

class ServiceOrderSendDeferred extends Error {
  constructor(
    readonly reason: ServiceOrderSendDeferral,
    message: string,
  ) {
    super(message);
    this.name = "ServiceOrderSendDeferred";
  }
}

class ServiceOrderAlreadyBilled extends Error {
  constructor(readonly billingDocumentId: number) {
    super("Ordem de serviço já faturada");
  }
}

export type ServiceOrderBillingSource = {
  id: number;
  serviceOrderNumber: string;
  totalApprovedCents: number;
  currency?: string;
  evaluationFeeApplied: boolean;
  evaluationFeeCents: number;
};

type ServiceOrderBillingLine = {
  jobId: number | null;
  serviceOrderId: number;
  jobCommercialSnapshotId: number | null;
  materialId: number | null;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  sortOrder: number;
};

export type ServiceOrderBillingPlan = {
  lines: ServiceOrderBillingLine[];
  ownCents: number;
  reviewWarnings: BillingReviewWarning[];
  subtotalCents: number;
  calibrationJobIds: number[];
  currency: string;
  paymentTermDays: number;
  agreementId: number | null;
};

async function priceSnapshotFromService(
  o: FinanceDbExecutor,
  params: {
    organizationId: string;
    snapshot: typeof jobCommercialSnapshot.$inferSelect;
    actorUserId: string | null;
  },
): Promise<typeof jobCommercialSnapshot.$inferSelect> {
  const { organizationId, snapshot, actorUserId } = params;
  const [current] = await o
    .select({ price: service.price, currency: service.currency })
    .from(service)
    .where(
      and(
        eq(service.id, snapshot.serviceId),
        eq(service.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (current?.price === null || current?.price === undefined) return snapshot;
  const [priced] = await o
    .update(jobCommercialSnapshot)
    .set({ priceCents: current.price, currency: current.currency })
    .where(
      and(
        eq(jobCommercialSnapshot.id, snapshot.id),
        eq(jobCommercialSnapshot.organizationId, organizationId),
        isNull(jobCommercialSnapshot.priceCents),
      ),
    )
    .returning();
  if (!priced) return snapshot;
  if (actorUserId) {
    await o.insert(financialAuditLog).values({
      organizationId,
      entityType: "snapshot",
      entityId: String(snapshot.id),
      action: "snapshot.reprice",
      changes: {
        jobId: snapshot.jobId,
        source: "SERVICE_CATALOG",
        priceCents: { old: null, new: priced.priceCents },
        currency: { old: snapshot.currency, new: priced.currency },
      },
      performedBy: actorUserId,
    });
  }
  return priced;
}

function jobList(jobNumbers: readonly string[]) {
  return jobNumbers.length === 1
    ? `A calibração ${jobNumbers[0]}`
    : `As calibrações ${jobNumbers.join(", ")}`;
}

export async function planServiceOrderBilling(
  o: FinanceDbExecutor,
  params: {
    organizationId: string;
    order: ServiceOrderBillingSource;
    actorUserId: string | null;
  },
): Promise<ServiceOrderBillingPlan> {
  const { organizationId, order, actorUserId } = params;
  const claimed =
    (await loadServiceOrderCalibrations(o, organizationId, [order.id])).get(
      order.id,
    ) ?? [];
  await lockCalibrationsForBilling(
    o,
    organizationId,
    claimed.map((job) => job.id),
  );
  const calibrations =
    (await loadServiceOrderCalibrations(o, organizationId, [order.id])).get(
      order.id,
    ) ?? [];
  const live = calibrations.filter((job) => job.status !== "CANCELED");

  await assertServiceOrderJobsNotBilledElsewhere(
    o,
    organizationId,
    order.id,
    live.map((job) => job.id),
  );

  const pending = live.filter((job) => isCalibrationPending(job.status));
  if (pending.length > 0) {
    const several = pending.length > 1;
    throw invalid(
      "service_order_calibrations_pending",
      `${jobList(pending.map((job) => job.jobNumber))} desta OS ${several ? "ainda não foram aprovadas" : "ainda não foi aprovada"}. ${several ? "Aprove-as ou cancele-as" : "Aprove-a ou cancele-a"} antes de faturar a OS.`,
    );
  }

  const approvedQuote =
    (await loadApprovedQuotes(o, organizationId, [order.id])).get(order.id) ??
    null;
  const quoteItems = approvedQuote?.items ?? [];
  const own = serviceOrderOwnLines(order, approvedQuote, quoteItems);
  const ownCents = own.ownCents;
  const lines: ServiceOrderBillingLine[] = own.lines.map((line, index) => ({
    jobId: null,
    serviceOrderId: order.id,
    jobCommercialSnapshotId: null,
    materialId: line.materialId,
    description: line.description,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    totalCents: line.totalCents,
    sortOrder: index,
  }));

  const billed = live.filter((job) => isCalibrationBilled(job.status));
  const snapshots: Awaited<
    ReturnType<typeof ensureJobCommercialSnapshotFromJob>
  >[] = [];
  const unpriced: string[] = [];
  const pricedCurrencies: { jobNumber: string; currency: string }[] = [];
  let calibrationCents = 0;
  for (const job of billed) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const captured = await ensureJobCommercialSnapshotFromJob(
      { actorUserId, jobId: job.id, organizationId },
      o,
    );
    const snapshot =
      captured.priceCents === null
        ? // oxlint-disable-next-line eslint/no-await-in-loop
          await priceSnapshotFromService(o, {
            organizationId,
            snapshot: captured,
            actorUserId,
          })
        : captured;
    snapshots.push(snapshot);
    const priceCents = snapshot.priceCents;
    if (priceCents === null) {
      unpriced.push(job.jobNumber);
      continue;
    }
    pricedCurrencies.push({
      jobNumber: job.jobNumber,
      currency: snapshot.currency,
    });
    calibrationCents += priceCents;
    lines.push({
      jobId: job.id,
      serviceOrderId: order.id,
      jobCommercialSnapshotId: snapshot.id,
      materialId: null,
      description: snapshot.serviceName || job.jobNumber,
      quantity: 1,
      unitPriceCents: priceCents,
      totalCents: priceCents,
      sortOrder: lines.length,
    });
  }
  if (unpriced.length > 0) {
    throw invalid(
      "service_order_calibration_unpriced",
      `${jobList(unpriced)} desta OS não ${unpriced.length > 1 ? "têm" : "tem"} preço de serviço. Defina o preço do serviço no catálogo antes de faturar a OS.`,
    );
  }
  const currency = resolveServiceOrderCurrency({
    hasOwnAmount: ownCents > 0,
    ownCurrency: order.currency,
    calibrations: pricedCurrencies,
  });
  if (!currency.ok) {
    throw invalid("service_order_currency_mixed", currency.message);
  }

  return {
    lines,
    ownCents,
    reviewWarnings: quoteReviewWarnings(
      findQuoteCalibrationOverlaps(quoteItems, billed),
    ),
    subtotalCents: ownCents + calibrationCents,
    calibrationJobIds: billed.map((job) => job.id),
    currency: currency.currency,
    paymentTermDays: Math.max(
      DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
      ...snapshots.map((snapshot) => snapshot.paymentTermDays),
    ),
    agreementId:
      snapshots.find((snapshot) => snapshot.agreementId)?.agreementId ?? null,
  };
}

async function sendServiceOrderToFinance(params: {
  organizationId: string;
  serviceOrderId: number;
  actorUserId: string;
  scope: FinanceUnitScope;
  env: IntegrationsEnv;
  automatic?: boolean;
}): Promise<SendServiceOrderResult> {
  const { organizationId, serviceOrderId, actorUserId, scope, env } = params;
  try {
    const documentId = await withOrg(
      organizationId,
      { userId: actorUserId, ipAddress: null },
      async ({ o, tx }) => {
        const [order] = await o
          .select({
            id: serviceOrder.id,
            number: serviceOrder.serviceOrderNumber,
            status: serviceOrder.status,
            closingReason: serviceOrder.closingReason,
            customerId: serviceOrder.customerId,
            unitId: serviceOrder.unitId,
            amountApprovedCents: serviceOrder.totalApprovedCents,
            currency: serviceOrder.currency,
            evaluationFeeApplied: serviceOrder.evaluationFeeApplied,
            evaluationFeeCents: serviceOrder.evaluationFeeCents,
            billingDocumentId: serviceOrder.billingDocumentId,
            taxId: customerPrimaryIdentifier,
            email: customer.email,
            address: customer.address,
          })
          .from(serviceOrder)
          .innerJoin(customer, eq(serviceOrder.customerId, customer.id))
          .where(
            and(
              eq(serviceOrder.organizationId, organizationId),
              eq(serviceOrder.id, serviceOrderId),
              buildUnitScopeCondition(serviceOrder.unitId, scope),
            ),
          )
          .limit(1)
          .for("update", { of: serviceOrder });

        if (!order) {
          throw new Error("Ordem de serviço não encontrada");
        }
        if (!isServiceOrderBillable(order.status, order.closingReason)) {
          const message = "Ordem de serviço não está pronta para faturamento";
          if (params.automatic) {
            throw new ServiceOrderSendDeferred("order_not_ready", message);
          }
          throw new Error(message);
        }

        let existingDoc: { id: number; status: BillingDocumentStatus } | null =
          null;
        if (order.billingDocumentId) {
          const [doc] = await o
            .select({ id: billingDocument.id, status: billingDocument.status })
            .from(billingDocument)
            .where(
              and(
                eq(billingDocument.id, order.billingDocumentId),
                ne(billingDocument.status, "VOID"),
              ),
            )
            .limit(1);
          existingDoc = doc ?? null;
        }

        if (existingDoc && params.automatic) {
          throw new ServiceOrderAlreadyBilled(existingDoc.id);
        }
        if (existingDoc) {
          if (existingDoc.status === "DRAFT") {
            await issueDraftBillingDocument(o, tx, {
              organizationId,
              documentId: existingDoc.id,
              actorUserId,
            });
          }
          await settleAutomaticSendsOnManualBilling(o, {
            organizationId,
            serviceOrderId,
            actorUserId,
            billingDocumentId: existingDoc.id,
          });
          return existingDoc.id;
        }

        const plan = await planServiceOrderBilling(o, {
          organizationId,
          order: {
            id: order.id,
            serviceOrderNumber: order.number,
            totalApprovedCents: order.amountApprovedCents,
            currency: order.currency,
            evaluationFeeApplied: order.evaluationFeeApplied,
            evaluationFeeCents: order.evaluationFeeCents,
          },
          actorUserId,
        }).catch((error: unknown) => {
          if (params.automatic && error instanceof DomainError) {
            if (error.code === "service_order_calibrations_pending") {
              throw new ServiceOrderSendDeferred(
                "calibrations_pending",
                error.message,
              );
            }
            if (AUTOMATIC_SEND_FIXABLE_REFUSALS.has(error.code)) {
              throw new ServiceOrderSendDeferred("blocked", error.message);
            }
          }
          throw error;
        });

        const [reviewWarning] = plan.reviewWarnings;
        if (params.automatic && reviewWarning) {
          throw new ServiceOrderSendDeferred(
            "review_needed",
            reviewWarning.label,
          );
        }

        const blockers = evaluateOrderBlockers({
          customer: {
            taxId: order.taxId,
            email: order.email,
            address: order.address,
          },
          certificateJobStatuses: [],
          amountCents: plan.subtotalCents,
        });
        if (blockers.length > 0) {
          const message = blockers[0]!.label;
          if (params.automatic) {
            throw new ServiceOrderSendDeferred("blocked", message);
          }
          throw new Error(message);
        }

        const subtotalCents = plan.subtotalCents;
        const currency = plan.currency;
        const issueDate = new Date();
        const documentNumber = await generateBillingDocumentNumber(
          organizationId,
          tx,
        );
        const dueDate = calculateFinancialDueDate(
          issueDate,
          plan.paymentTermDays,
        );

        const [document] = await o
          .insert(billingDocument)
          .values({
            organizationId,
            customerId: order.customerId,
            unitId: order.unitId,
            agreementId: plan.agreementId,
            documentNumber,
            status: "ISSUED",
            issueDate,
            dueDate,
            currency,
            subtotalCents,
            discountCents: 0,
            totalCents: subtotalCents,
            issuedBy: actorUserId,
            createdBy: actorUserId,
            updatedBy: actorUserId,
          })
          .returning();

        if (!document) {
          throw new Error("Falha ao criar documento financeiro");
        }

        await o.insert(billingDocumentItem).values(
          plan.lines.map((line) => ({
            ...line,
            organizationId,
            documentId: document.id,
          })),
        );

        await applyDocumentTaxes(o, {
          documentId: document.id,
          mode: { kind: "defaults" },
        });
        const frozen = await freezeDocumentTaxes(o, {
          documentId: document.id,
          enforceBlockingWarnings: false,
        });

        await o.insert(receivableInstallment).values({
          organizationId,
          documentId: document.id,
          installmentNumber: 1,
          status: "OPEN",
          dueDate,
          amountCents: frozen.totals.totalCents,
          currency,
        });

        const pointed = await o
          .update(serviceOrder)
          .set({ billingDocumentId: document.id, updatedAt: issueDate })
          .where(
            and(
              eq(serviceOrder.id, order.id),
              eq(serviceOrder.organizationId, organizationId),
              order.billingDocumentId === null
                ? isNull(serviceOrder.billingDocumentId)
                : eq(serviceOrder.billingDocumentId, order.billingDocumentId),
            ),
          )
          .returning({ id: serviceOrder.id });
        if (pointed.length === 0) {
          throw new Error(
            "A OS foi faturada por outra operação ao mesmo tempo. Atualize a página.",
          );
        }

        await o.insert(financialAuditLog).values({
          organizationId,
          entityType: "service_order",
          entityId: String(order.id),
          action: "service_order.sent_to_finance",
          changes: {
            billingDocumentId: document.id,
            subtotalCents,
            jobIds: plan.calibrationJobIds,
          },
          performedBy: actorUserId,
        });

        if (!params.automatic) {
          await settleAutomaticSendsOnManualBilling(o, {
            organizationId,
            serviceOrderId,
            actorUserId,
            billingDocumentId: document.id,
          });
        }

        return document.id;
      },
    );

    try {
      await exportBillingDocumentToPrimaryIntegration({
        organizationId,
        documentId,
        env,
      });
    } catch (exportError) {
      const notConfigured = exportError instanceof NoActiveErpIntegration;
      return {
        serviceOrderId,
        ok: true,
        billingDocumentId: documentId,
        error: null,
        exportStatus: notConfigured ? "not_configured" : "failed",
        exportError: errorMessage(exportError),
      };
    }

    return {
      serviceOrderId,
      ok: true,
      billingDocumentId: documentId,
      error: null,
      exportStatus: "exported",
      exportError: null,
    };
  } catch (error) {
    if (error instanceof ServiceOrderSendDeferred) {
      return {
        serviceOrderId,
        ok: false,
        billingDocumentId: null,
        error: error.message,
        deferred: error.reason,
      };
    }
    if (error instanceof ServiceOrderAlreadyBilled) {
      return {
        serviceOrderId,
        ok: false,
        billingDocumentId: error.billingDocumentId,
        error: null,
        alreadyBilled: true,
      };
    }
    if (params.automatic && isTransientDatabaseError(error)) {
      return {
        serviceOrderId,
        ok: false,
        billingDocumentId: null,
        error: `Falha temporária do banco de dados (${extractPgErrorCode(error) ?? "conexão"}): o envio automático tenta de novo na próxima execução.`,
        deferred: "retry",
      };
    }
    return {
      serviceOrderId,
      ok: false,
      billingDocumentId: null,
      error: errorMessage(error),
    };
  }
}

async function issueDraftBillingDocument(
  o: OrgDb,
  tx: FinanceRawExecutor,
  params: {
    organizationId: string;
    documentId: number;
    actorUserId: string;
  },
) {
  const { organizationId, documentId, actorUserId } = params;
  const [existing] = await o
    .select({
      status: billingDocument.status,
      dueDate: billingDocument.dueDate,
      totalCents: billingDocument.totalCents,
      currency: billingDocument.currency,
    })
    .from(billingDocument)
    .where(eq(billingDocument.id, documentId))
    .limit(1)
    .for("update");
  if (!existing) {
    throw new Error("Documento financeiro não encontrado");
  }
  const issuedStatus = BILLING_DOCUMENT_MACHINE.requireTargetOf(
    existing.status,
    "issue",
  );
  const frozen = await freezeDocumentTaxes(o, {
    documentId,
    enforceBlockingWarnings: false,
  });

  const issueDate = new Date();
  const documentNumber = await generateBillingDocumentNumber(
    organizationId,
    tx,
  );
  const effectiveDueDate = resolveIssuedDueDate(
    existing.dueDate,
    issueDate,
    DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
    await readLabTimeZone(o, organizationId),
  );

  await o
    .update(billingDocument)
    .set({
      documentNumber,
      status: issuedStatus,
      issueDate,
      dueDate: effectiveDueDate,
      issuedBy: actorUserId,
      updatedBy: actorUserId,
      updatedAt: issueDate,
    })
    .where(eq(billingDocument.id, documentId));

  const [existingInstallment] = await o
    .select({ id: receivableInstallment.id })
    .from(receivableInstallment)
    .where(eq(receivableInstallment.documentId, documentId))
    .limit(1);

  if (!existingInstallment) {
    await o.insert(receivableInstallment).values({
      organizationId,
      documentId,
      installmentNumber: 1,
      status: "OPEN",
      dueDate: effectiveDueDate,
      amountCents: frozen.totals.totalCents,
      currency: existing.currency,
    });
  }
}

export async function sendServiceOrdersToFinance(params: {
  organizationId: string;
  serviceOrderIds: number[];
  actorUserId: string;
  scope: FinanceUnitScope;
  env: IntegrationsEnv;
  automatic?: boolean;
}): Promise<SendServiceOrderResult[]> {
  const results: SendServiceOrderResult[] = [];
  for (const serviceOrderId of params.serviceOrderIds) {
    results.push(
      await sendServiceOrderToFinance({
        organizationId: params.organizationId,
        serviceOrderId,
        actorUserId: params.actorUserId,
        scope: params.scope,
        env: params.env,
        ...(params.automatic ? { automatic: true } : {}),
      }),
    );
  }
  return results;
}
