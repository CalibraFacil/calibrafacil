import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingDocument,
  billingDocumentItem,
  calibrationJob,
  customer,
  financialAuditLog,
  jobCommercialSnapshot,
  organizationUnit,
  paymentReceipt,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import { and, desc, eq } from "drizzle-orm";
import {
  normalizeExchangeRate,
  resolveTaxPlan,
  taxCodeOptions,
  taxLineKey,
  type TaxSummaryLine,
  type TaxWarning,
} from "@calibra-facil/shared/tax";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import {
  documentTaxLines,
  documentTaxWarnings,
  loadDocumentTaxContext,
} from "./billing-taxes";
import { forbidden, invalid, notFound } from "../../lib/domain-errors";
import type { MemberData } from "../../middleware/permission";

export async function getDocumentById(
  o: OrgDb,
  organizationId: string,
  documentId: number,
) {
  const [document] = await o
    .select({
      id: billingDocument.id,
      publicId: billingDocument.publicId,
      organizationId: billingDocument.organizationId,
      customerId: billingDocument.customerId,
      customerName: customer.name,
      unitId: billingDocument.unitId,
      unitName: organizationUnit.name,
      agreementId: billingDocument.agreementId,
      documentNumber: billingDocument.documentNumber,
      status: billingDocument.status,
      issueDate: billingDocument.issueDate,
      dueDate: billingDocument.dueDate,
      currency: billingDocument.currency,
      subtotalCents: billingDocument.subtotalCents,
      discountCents: billingDocument.discountCents,
      taxCents: billingDocument.taxCents,
      totalCents: billingDocument.totalCents,
      taxTreatment: billingDocument.taxTreatment,
      taxJurisdiction: billingDocument.taxJurisdiction,
      taxCurrency: billingDocument.taxCurrency,
      taxCurrencyRate: billingDocument.taxCurrencyRate,
      taxCurrencyRateSource: billingDocument.taxCurrencyRateSource,
      taxCurrencyTaxCents: billingDocument.taxCurrencyTaxCents,
      sellerSnapshot: billingDocument.sellerSnapshot,
      buyerSnapshot: billingDocument.buyerSnapshot,
      legalMentions: billingDocument.legalMentions,
      buyerReference: billingDocument.buyerReference,
      purchaseOrderReference: billingDocument.purchaseOrderReference,
      issuedBy: billingDocument.issuedBy,
      notes: billingDocument.notes,
      exportStatus: billingDocument.exportStatus,
      exportedAt: billingDocument.exportedAt,
      createdAt: billingDocument.createdAt,
      updatedAt: billingDocument.updatedAt,
      voidReason: billingDocument.voidReason,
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

  const [items, installments, receipts, audit, taxLines, context] =
    await Promise.all([
      o
        .select({
          id: billingDocumentItem.id,
          documentId: billingDocumentItem.documentId,
          jobId: billingDocumentItem.jobId,
          jobDisplayId: calibrationJob.jobId,
          jobCommercialSnapshotId: billingDocumentItem.jobCommercialSnapshotId,
          snapshotServiceName: jobCommercialSnapshot.serviceName,
          snapshotPriceCents: jobCommercialSnapshot.priceCents,
          description: billingDocumentItem.description,
          quantity: billingDocumentItem.quantity,
          unitPriceCents: billingDocumentItem.unitPriceCents,
          totalCents: billingDocumentItem.totalCents,
          sortOrder: billingDocumentItem.sortOrder,
        })
        .from(billingDocumentItem)
        .leftJoin(
          calibrationJob,
          eq(billingDocumentItem.jobId, calibrationJob.id),
        )
        .leftJoin(
          jobCommercialSnapshot,
          eq(
            billingDocumentItem.jobCommercialSnapshotId,
            jobCommercialSnapshot.id,
          ),
        )
        .where(eq(billingDocumentItem.documentId, document.id))
        .orderBy(billingDocumentItem.sortOrder, billingDocumentItem.id),
      o
        .select()
        .from(receivableInstallment)
        .where(eq(receivableInstallment.documentId, document.id))
        .orderBy(receivableInstallment.installmentNumber),
      o
        .select({
          id: paymentReceipt.id,
          installmentId: paymentReceipt.installmentId,
          amountCents: paymentReceipt.amountCents,
          paymentMethod: paymentReceipt.paymentMethod,
          reference: paymentReceipt.reference,
          notes: paymentReceipt.notes,
          receivedAt: paymentReceipt.receivedAt,
        })
        .from(paymentReceipt)
        .innerJoin(
          receivableInstallment,
          eq(paymentReceipt.installmentId, receivableInstallment.id),
        )
        .where(eq(receivableInstallment.documentId, document.id))
        .orderBy(desc(paymentReceipt.receivedAt)),
      o
        .select()
        .from(financialAuditLog)
        .where(
          and(
            eq(financialAuditLog.organizationId, organizationId),
            eq(financialAuditLog.entityType, "document"),
            eq(financialAuditLog.entityId, String(document.id)),
          ),
        )
        .orderBy(desc(financialAuditLog.performedAt)),
      documentTaxLines(o, [document.id]),
      loadDocumentTaxContext(o, {
        organizationId,
        customerId: document.customerId,
        unitId: document.unitId,
      }),
    ]);

  const summaryByKey = new Map<string, TaxSummaryLine>();
  for (const line of taxLines) {
    const key = taxLineKey(line);
    const row = summaryByKey.get(key) ?? {
      taxType: line.taxType,
      category: line.category,
      ratePercent: line.ratePercent,
      jurisdiction: line.jurisdiction,
      baseCents: 0,
      taxCents: 0,
    };
    row.baseCents += line.baseCents;
    row.taxCents += line.taxCents;
    summaryByKey.set(key, row);
  }
  const taxSummary = [...summaryByKey.values()];
  const isDraft = document.status === "DRAFT";
  const plan = resolveTaxPlan({
    seller: context.seller,
    buyer: context.buyer,
    onDate: calendarDateKey(document.issueDate ?? new Date()),
  });
  const taxWarnings: TaxWarning[] = isDraft
    ? documentTaxWarnings({
        context,
        plan,
        totals: {
          subtotalCents: document.subtotalCents,
          discountCents: document.discountCents,
          netCents: document.subtotalCents - document.discountCents,
          taxCents: document.taxCents,
          totalCents: document.totalCents,
          items: [],
          summary: taxSummary,
        },
        currency: document.currency,
        taxCurrencyRate: document.taxCurrencyRate,
      })
    : [];
  const taxCodes = isDraft
    ? taxCodeOptions({ seller: context.seller, buyer: context.buyer, plan })
    : [];

  return {
    ...document,
    taxCurrencyRate: document.taxCurrencyRate
      ? normalizeExchangeRate(document.taxCurrencyRate)
      : null,
    sellerCountry: document.sellerSnapshot?.country ?? context.sellerCountry,
    taxSummary,
    taxWarnings,
    taxCodes,
    items: items.map((item) => ({
      ...item,
      taxes: taxLines
        .filter((line) => line.itemId === item.id)
        .map((line) => ({
          taxType: line.taxType,
          category: line.category,
          ratePercent: line.ratePercent,
          jurisdiction: line.jurisdiction,
          exemptionReasonCode: line.exemptionReasonCode,
          exemptionText: line.exemptionText,
          baseCents: line.baseCents,
          taxCents: line.taxCents,
        })),
    })),
    installments,
    receipts,
    audit,
  };
}

export async function getDocumentByPublicId(
  o: OrgDb,
  organizationId: string,
  publicId: string,
) {
  const [row] = await o
    .select({ id: billingDocument.id })
    .from(billingDocument)
    .where(
      and(
        eq(billingDocument.publicId, publicId),
        eq(billingDocument.organizationId, organizationId),
      ),
    )
    .limit(1);

  if (!row) {
    return null;
  }

  return getDocumentById(o, organizationId, row.id);
}

function isDocumentOutsideActiveUnitScope(member: MemberData, unitId: number) {
  return member.selectedUnitScope !== "all" && unitId !== member.activeUnitId;
}

export function requireDocumentInUnitScope(member: MemberData, unitId: number) {
  if (isDocumentOutsideActiveUnitScope(member, unitId)) {
    throw forbidden(
      "billing_document_outside_unit_scope",
      "Documento fora do escopo da unidade ativa",
    );
  }
}

export async function requireLabDocument(
  o: OrgDb,
  member: MemberData,
  id: number,
) {
  const document = await getDocumentById(o, member.organizationId, id);
  if (!document) {
    throw notFound("billing_document_not_found", "Documento nao encontrado");
  }
  requireDocumentInUnitScope(member, document.unitId);
  return document;
}
