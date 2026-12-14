import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  asset,
  calibrationJob,
  commercialAgreement,
  commercialAgreementServiceTerm,
  customer,
  material,
  organizationUnit,
  service,
  serviceOrder,
  serviceOrderExecution,
  serviceOrderExecutionItem,
} from "@calibra-facil/db/schema";
import {
  normalizeContaAzulConnectionConfig,
  type IntegrationPayablePayload,
  type IntegrationBillingDocumentPayload,
  type IntegrationCatalogItemPayload,
  type IntegrationContractPayload,
  type IntegrationServiceOrderPayload,
} from "@calibra-facil/shared";
import { and, desc, eq, gt, inArray, isNotNull } from "drizzle-orm";
import { loadBillingDocumentPayloadsForIntegration } from "../finance";
import { buildPessoaExternalId } from "./payloads-parties";
import {
  agreementInUnitCondition,
  unitScopeCondition,
  type IntegrationUnitScope,
} from "./unit-scope";
import {
  OPEN_JOB_STATUSES,
  CERTIFICATE_ISSUED_JOB_STATUSES,
} from "@calibra-facil/schemas";

export async function loadServiceOrderPayloads(
  organizationId: string,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
): Promise<IntegrationServiceOrderPayload[]> {
  const rows = await executor
    .select({
      id: calibrationJob.id,
      unitId: calibrationJob.unitId,
      unitName: organizationUnit.name,
      jobId: calibrationJob.jobId,
      status: calibrationJob.status,
      customerId: customer.id,
      customerName: customer.name,
      serviceId: service.id,
      assetName: asset.name,
      assetTag: asset.tag,
      serviceName: service.name,
      servicePrice: service.price,
      serviceCurrency: service.currency,
      performedAt: calibrationJob.performedAt,
      approvedAt: calibrationJob.approvedAt,
      updatedAt: calibrationJob.updatedAt,
    })
    .from(calibrationJob)
    .leftJoin(customer, eq(calibrationJob.customerId, customer.id))
    .leftJoin(asset, eq(calibrationJob.assetId, asset.id))
    .leftJoin(service, eq(calibrationJob.serviceId, service.id))
    .leftJoin(organizationUnit, eq(calibrationJob.unitId, organizationUnit.id))
    .where(
      and(
        eq(calibrationJob.organizationId, organizationId),
        unitScopeCondition(calibrationJob.unitId, unitId),
        inArray(calibrationJob.status, [
          ...OPEN_JOB_STATUSES,
          ...CERTIFICATE_ISSUED_JOB_STATUSES,
        ]),
      ),
    )
    .limit(limit)
    .orderBy(desc(calibrationJob.updatedAt));
  return rows.map((row) => ({
    externalId: `service_order:${row.id}`,
    organizationId,
    unitId: row.unitId,
    unitName: row.unitName ?? null,
    jobId: row.jobId,
    status: row.status,
    customerExternalId: row.customerId ? `customer:${row.customerId}` : null,
    customerName: row.customerName ?? null,
    serviceExternalId: row.serviceId ? `service:${row.serviceId}` : null,
    assetName: row.assetName ?? null,
    assetTag: row.assetTag ?? null,
    serviceName: row.serviceName ?? null,
    servicePriceCents: row.servicePrice ?? null,
    currency: row.serviceCurrency ?? null,
    performedAt: row.performedAt?.toISOString?.() ?? null,
    approvedAt: row.approvedAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  }));
}

export async function loadBillingDocumentPayloads(
  organizationId: string,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
): Promise<IntegrationBillingDocumentPayload[]> {
  return loadBillingDocumentPayloadsForIntegration(
    organizationId,
    limit,
    executor,
    unitId,
  );
}

export async function loadPayablePayloads(
  organizationId: string,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
): Promise<IntegrationPayablePayload[]> {
  const rows = await executor
    .select({
      serviceOrderId: serviceOrder.id,
      serviceOrderNumber: serviceOrder.serviceOrderNumber,
      currency: serviceOrder.currency,
      supplierDocument: serviceOrder.thirdPartyDocument,
      itemId: serviceOrderExecutionItem.id,
      description: serviceOrderExecutionItem.description,
      quantity: serviceOrderExecutionItem.quantity,
      unitCostCents: serviceOrderExecutionItem.unitCostCents,
      finishedAt: serviceOrderExecution.finishedAt,
      updatedAt: serviceOrder.updatedAt,
    })
    .from(serviceOrderExecutionItem)
    .innerJoin(
      serviceOrderExecution,
      eq(serviceOrderExecutionItem.executionId, serviceOrderExecution.id),
    )
    .innerJoin(
      serviceOrder,
      eq(serviceOrderExecution.serviceOrderId, serviceOrder.id),
    )
    .where(
      and(
        eq(serviceOrder.organizationId, organizationId),
        unitScopeCondition(serviceOrder.unitId, unitId),
        isNotNull(serviceOrder.thirdPartyName),
        isNotNull(serviceOrderExecution.finishedAt),
        gt(serviceOrderExecutionItem.unitCostCents, 0),
      ),
    )
    .limit(limit)
    .orderBy(desc(serviceOrderExecution.finishedAt));
  return rows
    .map((row) => {
      const amountCents = Math.round(
        Number(row.quantity ?? 1) * Number(row.unitCostCents ?? 0),
      );
      const payableDate = row.finishedAt ?? row.updatedAt;

      return {
        externalId: `payable:service_order_execution_item:${row.itemId}`,
        organizationId,
        supplierExternalId: buildPessoaExternalId({
          role: "supplier",
          sourceId: row.serviceOrderId,
          document: row.supplierDocument,
        }),
        documentNumber: row.serviceOrderNumber,
        issueDate: payableDate.toISOString(),
        dueDate: payableDate.toISOString(),
        competenceDate: payableDate.toISOString(),
        amountCents,
        currency: row.currency,
        categoryId: null,
        costCenterId: null,
        notes: `Custo terceirizado da OS ${row.serviceOrderNumber}: ${row.description}`,
      } satisfies IntegrationPayablePayload;
    })
    .filter((payload) => payload.amountCents > 0);
}

export async function loadCatalogItemPayloads(
  organizationId: string,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
): Promise<IntegrationCatalogItemPayload[]> {
  const serviceRows = await executor
    .select({
      id: service.id,
      name: service.name,
      description: service.description,
      price: service.price,
      currency: service.currency,
      isActive: service.isActive,
      updatedAt: service.updatedAt,
    })
    .from(service)
    .where(
      and(
        eq(service.organizationId, organizationId),
        unitScopeCondition(service.unitId, unitId),
      ),
    )
    .orderBy(desc(service.updatedAt))
    .limit(limit);
  const materialRows = await executor
    .select({
      id: material.id,
      name: material.name,
      description: material.description,
      sku: material.sku,
      unitPriceCents: material.unitPriceCents,
      currency: material.currency,
      isActive: material.isActive,
      updatedAt: material.updatedAt,
    })
    .from(material)
    .where(
      and(
        eq(material.organizationId, organizationId),
        unitScopeCondition(material.unitId, unitId),
      ),
    )
    .orderBy(desc(material.updatedAt))
    .limit(limit);
  const entries: Array<{
    updatedAt: Date;
    payload: IntegrationCatalogItemPayload;
  }> = [
    ...serviceRows.map((row) => ({
      updatedAt: row.updatedAt,
      payload: {
        externalId: `service:${row.id}`,
        organizationId,
        kind: "service" as const,
        code: `SVC-${row.id}`,
        name: row.name,
        description: row.description,
        priceCents: row.price,
        currency: row.currency,
        unitOfMeasureId: null,
        categoryId: null,
        fiscalMetadata: null,
        active: row.isActive,
      },
    })),
    ...materialRows.map((row) => ({
      updatedAt: row.updatedAt,
      payload: {
        externalId: `material:${row.id}`,
        organizationId,
        kind: "product" as const,
        code: row.sku ?? `MAT-${row.id}`,
        name: row.name,
        description: row.description,
        priceCents: row.unitPriceCents,
        currency: row.currency,
        unitOfMeasureId: null,
        categoryId: null,
        fiscalMetadata: null,
        active: row.isActive,
      },
    })),
  ];
  entries.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  return entries.slice(0, limit).map((entry) => entry.payload);
}

export function filterContaAzulCatalogPayloadsByEnabledKinds(
  config: ReturnType<typeof normalizeContaAzulConnectionConfig>,
  payloads: IntegrationCatalogItemPayload[],
): IntegrationCatalogItemPayload[] {
  return payloads.filter((payload) =>
    payload.kind === "service"
      ? config.enabledTargets.services
      : config.enabledTargets.products,
  );
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export async function loadContractPayloads(
  organizationId: string,
  limit: number,
  executor: OrgDb,
  unitId: IntegrationUnitScope,
): Promise<IntegrationContractPayload[]> {
  const agreements = await executor
    .select({
      id: commercialAgreement.id,
      customerId: commercialAgreement.customerId,
      agreementCode: commercialAgreement.agreementCode,
      title: commercialAgreement.title,
      currency: commercialAgreement.currency,
      effectiveFrom: commercialAgreement.effectiveFrom,
      effectiveTo: commercialAgreement.effectiveTo,
      defaultPaymentTermDays: commercialAgreement.defaultPaymentTermDays,
      notes: commercialAgreement.notes,
    })
    .from(commercialAgreement)
    .where(
      and(
        eq(commercialAgreement.organizationId, organizationId),
        eq(commercialAgreement.status, "ACTIVE"),
        agreementInUnitCondition(
          organizationId,
          commercialAgreement.id,
          unitId,
        ),
      ),
    )
    .orderBy(desc(commercialAgreement.updatedAt))
    .limit(limit);
  const payloads: IntegrationContractPayload[] = [];
  for (const agreement of agreements) {
    const terms = await executor
      .select({
        id: commercialAgreementServiceTerm.id,
        serviceId: commercialAgreementServiceTerm.serviceId,
        priceCents: commercialAgreementServiceTerm.priceCents,
        currency: commercialAgreementServiceTerm.currency,
        isActive: commercialAgreementServiceTerm.isActive,
        serviceName: service.name,
      })
      .from(commercialAgreementServiceTerm)
      .innerJoin(
        service,
        eq(commercialAgreementServiceTerm.serviceId, service.id),
      )
      .where(
        and(
          eq(commercialAgreementServiceTerm.agreementId, agreement.id),
          eq(commercialAgreementServiceTerm.isActive, true),
          gt(commercialAgreementServiceTerm.priceCents, 0),
        ),
      );

    const totalCents = terms.reduce(
      (sum, term) => sum + Math.max(0, term.priceCents),
      0,
    );
    if (terms.length === 0 || totalCents <= 0) {
      continue;
    }

    const firstDueDate = addDays(
      agreement.effectiveFrom,
      agreement.defaultPaymentTermDays,
    )
      .toISOString()
      .slice(0, 10);

    payloads.push({
      externalId: `contract:${agreement.id}`,
      organizationId,
      customerExternalId: `customer:${agreement.customerId}`,
      contractNumber: agreement.agreementCode,
      recurrence: "monthly",
      issueDate: agreement.effectiveFrom.toISOString(),
      startsAt: agreement.effectiveFrom.toISOString(),
      endsAt: agreement.effectiveTo?.toISOString() ?? null,
      sellerExternalId: null,
      totalCents,
      currency: agreement.currency,
      categoryId: null,
      costCenterId: null,
      notes: [agreement.title, agreement.notes].filter(Boolean).join("\n"),
      items: terms.map((term) => ({
        lineId: `contract:${agreement.id}:term:${term.id}`,
        catalogItemExternalId: `service:${term.serviceId}`,
        description: term.serviceName,
        quantity: 1,
        unitPriceCents: term.priceCents,
        totalCents: term.priceCents,
      })),
      paymentTerms: {
        paymentMethodId: null,
        financialAccountId: null,
        paymentConditionLabel: "Recorrente mensal",
        dueDate: firstDueDate,
        dueDay: Number(firstDueDate.slice(8, 10)),
        firstDueDate,
        installments: [],
      },
    });
  }
  return payloads;
}
