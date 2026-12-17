import type { OrgDb } from "@calibra-facil/db/for-org";
import { alias } from "drizzle-orm/pg-core";
import {
  asset,
  assetType,
  calibrationJob,
  customer,
  markEntry,
  organization,
  organizationUnit,
  serviceOrder,
  serviceOrderAssetSnapshot,
  serviceOrderCertificateLink,
  serviceOrderDeliveryDocument,
  serviceOrderEvaluation,
  serviceOrderEventLog,
  serviceOrderExecution,
  serviceOrderExecutionItem,
  serviceOrderIntakeDocument,
  serviceOrderQuote,
  serviceOrderQuoteItem,
  serviceOrderTag,
  service,
  user,
} from "@calibra-facil/db/schema";
import { SERVICE_ORDER_STATUS } from "@calibra-facil/shared";
import { summarizeMarkNumbers } from "@calibra-facil/shared/country/marks";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { buildUnitScopeCondition } from "../../lib/units";
import {
  customerPrimaryIdentifier,
  labCnpjDisplay,
} from "../../lib/party-identifiers";

const MODEL_APPROVAL_SPEC_KEY = "portaria";

const jobTechnician = alias(user, "job_technician");

function takesModelApproval(definition: unknown): boolean {
  return (
    Array.isArray(definition) &&
    definition.some(
      (field: unknown) =>
        typeof field === "object" &&
        field !== null &&
        Reflect.get(field, "key") === MODEL_APPROVAL_SPEC_KEY,
    )
  );
}

export async function getServiceOrderDetail(
  o: OrgDb,
  id: number,
  organizationId: string,
  unitCondition?: ReturnType<typeof buildUnitScopeCondition>,
) {
  const [order] = await o
    .select({
      id: serviceOrder.id,
      publicId: serviceOrder.publicId,
      organizationId: serviceOrder.organizationId,
      organizationName: organization.name,
      organizationCnpj: labCnpjDisplay,
      organizationPhone: organization.phone,
      organizationEmail: organization.email,
      organizationStreet: organization.street,
      organizationNumber: organization.number,
      organizationLocality: organization.locality,
      organizationCity: organization.city,
      organizationSubdivision: organization.subdivision,
      organizationPostalCode: organization.postalCode,
      unitId: serviceOrder.unitId,
      unitName: organizationUnit.name,
      serviceOrderNumber: serviceOrder.serviceOrderNumber,
      customerId: serviceOrder.customerId,
      customerPublicId: customer.publicId,
      customerName: customer.name,
      customerTaxId: customerPrimaryIdentifier,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      assetId: serviceOrder.assetId,
      assetPublicId: asset.publicId,
      assetName: asset.name,
      assetTag: asset.tag,
      assetSerialNumber: asset.serialNumber,
      assetMetrologyRegime: asset.metrologyRegime,
      assetModelId: asset.modelId,
      assetModelApproval: sql<
        string | null
      >`nullif(btrim(${asset.specifications} ->> ${MODEL_APPROVAL_SPEC_KEY}), '')`,
      assetTypeDefinition: assetType.definition,
      assetTypeSlug: assetType.slug,
      status: serviceOrder.status,
      priority: serviceOrder.priority,
      intakeType: serviceOrder.intakeType,
      isExternalService: serviceOrder.isExternalService,
      sourceServiceOrderId: serviceOrder.sourceServiceOrderId,
      responsibleTechnicianId: serviceOrder.responsibleTechnicianId,
      responsibleTechnicianName: user.name,
      openedAt: serviceOrder.openedAt,
      serviceStartedAt: serviceOrder.serviceStartedAt,
      evaluatedAt: serviceOrder.evaluatedAt,
      quotedAt: serviceOrder.quotedAt,
      approvedAt: serviceOrder.approvedAt,
      rejectedAt: serviceOrder.rejectedAt,
      repairStartedAt: serviceOrder.repairStartedAt,
      repairFinishedAt: serviceOrder.repairFinishedAt,
      readyAt: serviceOrder.readyAt,
      deliveredAt: serviceOrder.deliveredAt,
      deliveredToName: serviceOrder.deliveredToName,
      deliveredToDocument: serviceOrder.deliveredToDocument,
      deliveryNotes: serviceOrder.deliveryNotes,
      closedAt: serviceOrder.closedAt,
      canceledAt: serviceOrder.canceledAt,
      cancelReason: serviceOrder.cancelReason,
      claimedDefect: serviceOrder.claimedDefect,
      intakeCondition: serviceOrder.intakeCondition,
      accessories: serviceOrder.accessories,
      invoiceRemittanceNumber: serviceOrder.invoiceRemittanceNumber,
      invoiceRemittanceKey: serviceOrder.invoiceRemittanceKey,
      invoiceRemittanceIssuedAt: serviceOrder.invoiceRemittanceIssuedAt,
      carrierName: serviceOrder.carrierName,
      carrierDocument: serviceOrder.carrierDocument,
      thirdPartyName: serviceOrder.thirdPartyName,
      thirdPartyDocument: serviceOrder.thirdPartyDocument,
      thirdPartyPhone: serviceOrder.thirdPartyPhone,
      deliveryMethod: serviceOrder.deliveryMethod,
      internalNotes: serviceOrder.internalNotes,
      clientVisibleNotes: serviceOrder.clientVisibleNotes,
      currency: serviceOrder.currency,
      totalQuotedCents: serviceOrder.totalQuotedCents,
      totalApprovedCents: serviceOrder.totalApprovedCents,
      evaluationFeeCents: serviceOrder.evaluationFeeCents,
      evaluationFeeApplied: serviceOrder.evaluationFeeApplied,
      warrantyUntil: serviceOrder.warrantyUntil,
      warrantyTerms: serviceOrder.warrantyTerms,
      closingReason: serviceOrder.closingReason,
      billingDocumentId: serviceOrder.billingDocumentId,
      createdAt: serviceOrder.createdAt,
      updatedAt: serviceOrder.updatedAt,
    })
    .from(serviceOrder)
    .innerJoin(customer, eq(serviceOrder.customerId, customer.id))
    .innerJoin(asset, eq(serviceOrder.assetId, asset.id))
    .leftJoin(assetType, eq(asset.assetTypeId, assetType.id))
    .innerJoin(organization, eq(serviceOrder.organizationId, organization.id))
    .innerJoin(organizationUnit, eq(serviceOrder.unitId, organizationUnit.id))
    .leftJoin(user, eq(serviceOrder.responsibleTechnicianId, user.id))
    .where(
      and(
        eq(serviceOrder.id, id),
        eq(serviceOrder.organizationId, organizationId),
        unitCondition,
      ),
    )
    .limit(1);

  if (!order) return null;

  const [
    snapshot,
    intakeDocuments,
    tags,
    deliveryDocuments,
    evaluations,
    quotes,
    executionRows,
    events,
    certificateLinks,
    calibrations,
  ] = await Promise.all([
    o
      .select()
      .from(serviceOrderAssetSnapshot)
      .where(
        and(
          eq(serviceOrderAssetSnapshot.serviceOrderId, id),
          eq(serviceOrderAssetSnapshot.organizationId, order.organizationId),
        ),
      )
      .limit(1),
    o
      .select()
      .from(serviceOrderIntakeDocument)
      .where(
        and(
          eq(serviceOrderIntakeDocument.serviceOrderId, id),
          eq(serviceOrderIntakeDocument.organizationId, order.organizationId),
        ),
      )
      .orderBy(desc(serviceOrderIntakeDocument.version)),
    o
      .select()
      .from(serviceOrderTag)
      .where(
        and(
          eq(serviceOrderTag.serviceOrderId, id),
          eq(serviceOrderTag.organizationId, order.organizationId),
        ),
      )
      .orderBy(desc(serviceOrderTag.id)),
    o
      .select()
      .from(serviceOrderDeliveryDocument)
      .where(
        and(
          eq(serviceOrderDeliveryDocument.serviceOrderId, id),
          eq(serviceOrderDeliveryDocument.organizationId, order.organizationId),
        ),
      )
      .orderBy(desc(serviceOrderDeliveryDocument.version)),
    o
      .select()
      .from(serviceOrderEvaluation)
      .where(
        and(
          eq(serviceOrderEvaluation.serviceOrderId, id),
          eq(serviceOrderEvaluation.organizationId, order.organizationId),
        ),
      )
      .orderBy(desc(serviceOrderEvaluation.evaluatedAt)),
    o
      .select()
      .from(serviceOrderQuote)
      .where(
        and(
          eq(serviceOrderQuote.serviceOrderId, id),
          eq(serviceOrderQuote.organizationId, order.organizationId),
        ),
      )
      .orderBy(desc(serviceOrderQuote.version)),
    o
      .select()
      .from(serviceOrderExecution)
      .where(
        and(
          eq(serviceOrderExecution.serviceOrderId, id),
          eq(serviceOrderExecution.organizationId, order.organizationId),
        ),
      )
      .limit(1),
    o
      .select({
        id: serviceOrderEventLog.id,
        organizationId: serviceOrderEventLog.organizationId,
        unitId: serviceOrderEventLog.unitId,
        serviceOrderId: serviceOrderEventLog.serviceOrderId,
        actorType: serviceOrderEventLog.actorType,
        actorId: serviceOrderEventLog.actorId,
        actorName: user.name,
        eventType: serviceOrderEventLog.eventType,
        oldValue: serviceOrderEventLog.oldValue,
        newValue: serviceOrderEventLog.newValue,
        metadata: serviceOrderEventLog.metadata,
        ipAddress: serviceOrderEventLog.ipAddress,
        userAgent: serviceOrderEventLog.userAgent,
        createdAt: serviceOrderEventLog.createdAt,
      })
      .from(serviceOrderEventLog)
      .leftJoin(user, eq(serviceOrderEventLog.actorId, user.id))
      .where(
        and(
          eq(serviceOrderEventLog.serviceOrderId, id),
          eq(serviceOrderEventLog.organizationId, order.organizationId),
        ),
      )
      .orderBy(desc(serviceOrderEventLog.createdAt)),
    o
      .select({
        id: serviceOrderCertificateLink.id,
        certificateJobId: serviceOrderCertificateLink.certificateJobId,
        jobId: calibrationJob.jobId,
        certificateUrl: calibrationJob.certificateUrl,
        status: calibrationJob.status,
        linkedAt: serviceOrderCertificateLink.linkedAt,
      })
      .from(serviceOrderCertificateLink)
      .innerJoin(
        calibrationJob,
        eq(serviceOrderCertificateLink.certificateJobId, calibrationJob.id),
      )
      .where(
        and(
          eq(serviceOrderCertificateLink.serviceOrderId, id),
          eq(serviceOrderCertificateLink.organizationId, order.organizationId),
        ),
      ),
    o
      .select({
        id: calibrationJob.id,
        publicId: calibrationJob.publicId,
        jobId: calibrationJob.jobId,
        status: calibrationJob.status,
        serviceName: service.name,
        technicianName: jobTechnician.name,
        dueDate: calibrationJob.dueDate,
        approvedAt: calibrationJob.approvedAt,
      })
      .from(calibrationJob)
      .leftJoin(service, eq(calibrationJob.serviceId, service.id))
      .leftJoin(
        jobTechnician,
        eq(calibrationJob.technicianId, jobTechnician.id),
      )
      .where(
        and(
          eq(calibrationJob.sourceServiceOrderId, id),
          eq(calibrationJob.organizationId, order.organizationId),
        ),
      )
      .orderBy(asc(calibrationJob.createdAt), asc(calibrationJob.id)),
  ]);

  const quoteItems = quotes.length
    ? await o
        .select()
        .from(serviceOrderQuoteItem)
        .where(
          and(
            inArray(
              serviceOrderQuoteItem.quoteId,
              quotes.map((quote) => quote.id),
            ),
            eq(serviceOrderQuoteItem.organizationId, order.organizationId),
          ),
        )
        .orderBy(serviceOrderQuoteItem.sortOrder, serviceOrderQuoteItem.id)
    : [];
  const execution = executionRows[0] ?? null;
  const executionItems = execution
    ? await o
        .select()
        .from(serviceOrderExecutionItem)
        .where(
          and(
            eq(serviceOrderExecutionItem.executionId, execution.id),
            eq(serviceOrderExecutionItem.organizationId, order.organizationId),
          ),
        )
        .orderBy(
          serviceOrderExecutionItem.sortOrder,
          serviceOrderExecutionItem.id,
        )
    : [];

  const markEntries = await o
    .select({
      action: markEntry.action,
      markType: markEntry.markType,
      numberText: markEntry.numberText,
    })
    .from(markEntry)
    .where(
      and(
        eq(markEntry.organizationId, order.organizationId),
        eq(markEntry.serviceOrderId, id),
        isNull(markEntry.revertedAt),
      ),
    )
    .orderBy(asc(markEntry.performedAt), asc(markEntry.id));

  const { assetTypeDefinition, assetTypeSlug, ...orderFields } = order;
  return {
    ...orderFields,
    assetTakesModelApproval: takesModelApproval(assetTypeDefinition),
    calibrations,
    statusLabel: SERVICE_ORDER_STATUS.label(order.status),
    assetSnapshot: snapshot[0] ? { ...snapshot[0], assetTypeSlug } : null,
    intakeDocuments,
    tags,
    deliveryDocuments,
    evaluations,
    quotes: quotes.map((quote) => ({
      ...quote,
      items: quoteItems.filter((item) => item.quoteId === quote.id),
    })),
    execution: execution ? { ...execution, items: executionItems } : null,
    events,
    certificateLinks,
    markNumbers: summarizeMarkNumbers(markEntries),
  };
}

export type ServiceOrderDetailReadModel = NonNullable<
  Awaited<ReturnType<typeof getServiceOrderDetail>>
>;

export function toClientVisibleServiceOrderDetail(
  detail: ServiceOrderDetailReadModel,
) {
  const {
    internalNotes: _internalNotes,
    cancelReason: _cancelReason,
    carrierDocument: _carrierDocument,
    thirdPartyDocument: _thirdPartyDocument,
    calibrations: _calibrations,
    assetModelId: _assetModelId,
    assetModelApproval: _assetModelApproval,
    assetTakesModelApproval: _assetTakesModelApproval,
    events,
    ...safeDetail
  } = detail;

  return {
    ...safeDetail,
    events: events.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      createdAt: event.createdAt,
    })),
    evaluations: detail.evaluations.map((evaluation) => ({
      id: evaluation.id,
      diagnosis: evaluation.diagnosis,
      detectedIssues: evaluation.detectedIssues,
      clientVisibleNotes: evaluation.clientVisibleNotes,
      evaluatedAt: evaluation.evaluatedAt,
    })),
    quotes: detail.quotes
      .filter((quote) => quote.status !== "draft")
      .map((quote) => ({
        id: quote.id,
        quoteNumber: quote.quoteNumber,
        version: quote.version,
        status: quote.status,
        totalCents: quote.totalCents,
        approvedOptionalItemIds: quote.approvedOptionalItemIds,
        validUntil: quote.validUntil,
        clientMessage: quote.clientMessage,
        warrantyTerms: quote.warrantyTerms,
        items: quote.items.map((item) => ({
          id: item.id,
          type: item.type,
          optional: item.optional,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit,
          unitPriceCents: item.unitPriceCents,
          totalPriceCents: item.totalPriceCents,
          warrantyCovered: item.warrantyCovered,
        })),
      })),
  };
}
