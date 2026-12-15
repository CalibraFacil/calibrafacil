import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingCreditNote,
  billingCreditNoteItem,
  billingCreditNoteTaxLine,
  billingDocument,
  customer,
  financialAuditLog,
  organizationUnit,
} from "@calibra-facil/db/schema";
import {
  ISSUED_BILLING_DOCUMENT_STATUSES,
  type BillingCreditNoteStatus,
  type CreditNoteReasonCode,
} from "@calibra-facil/shared";
import {
  creditNoteNumber,
  creditNoteNumberPrefix,
  creditNoteRuleFor,
  type CreditNoteRule,
} from "@calibra-facil/shared/country/credit-notes";
import {
  CreditNoteError,
  convertTaxTotal,
  creditBalance,
  creditNoteLegalMentions,
  normalizeExchangeRate,
  normalizeRatePercent,
  planCreditNote,
  type CreditPlan,
  type CreditRequest,
  type CreditSourceDocument,
  type PriorCreditLine,
  type TaxSummaryLine,
} from "@calibra-facil/shared/tax";
import { getLabCalendarDay } from "@calibra-facil/shared/calendar-date";
import { BILLING_CREDIT_NOTE_MACHINE } from "@calibra-facil/schemas/machines";
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  sql,
  type SQL,
} from "drizzle-orm";
import { conflict, invalid, notFound } from "../../lib/domain-errors";
import { readLabTimeZone } from "../../lib/lab-time-zone";
import type { OrgContext } from "../../lib/org-context";
import { buildUnitScopeCondition } from "../../lib/units";
import type { MemberData } from "../../middleware/permission";
import {
  requireDocumentInUnitScope,
  requireLabDocument,
} from "./billing-document-access";
import type { BillingDocumentRecord } from "./billing-document-print";
import { loadDocumentTaxContext } from "./billing-taxes";
import { assertNoLiveClearance } from "./einvoice-delivery/live-clearance";

const ISSUED_ORIGINAL: readonly string[] = ISSUED_BILLING_DOCUMENT_STATUSES;

function isCreditableStatus(status: string): boolean {
  return ISSUED_ORIGINAL.includes(status);
}

function documentCreditRule(
  document: Pick<BillingDocumentRecord, "sellerCountry">,
): CreditNoteRule {
  return creditNoteRuleFor(document.sellerCountry);
}

function creditSourceOf(document: BillingDocumentRecord): CreditSourceDocument {
  return {
    subtotalCents: document.subtotalCents,
    discountCents: document.discountCents,
    taxCents: document.taxCents,
    totalCents: document.totalCents,
    items: document.items.map((item) => ({
      id: item.id,
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalCents: item.totalCents,
      taxes: item.taxes,
    })),
  };
}

const listColumns = {
  id: billingCreditNote.id,
  publicId: billingCreditNote.publicId,
  creditNoteNumber: billingCreditNote.creditNoteNumber,
  status: billingCreditNote.status,
  instrument: billingCreditNote.instrument,
  scope: billingCreditNote.scope,
  reasonCode: billingCreditNote.reasonCode,
  documentId: billingCreditNote.documentId,
  documentPublicId: billingDocument.publicId,
  documentNumber: billingDocument.documentNumber,
  customerId: billingCreditNote.customerId,
  customerName: customer.name,
  unitId: billingCreditNote.unitId,
  unitName: organizationUnit.name,
  issueDate: billingCreditNote.issueDate,
  currency: billingCreditNote.currency,
  subtotalCents: billingCreditNote.subtotalCents,
  taxCents: billingCreditNote.taxCents,
  totalCents: billingCreditNote.totalCents,
  createdAt: billingCreditNote.createdAt,
};

function listQuery(o: OrgDb, conditions: SQL[]) {
  return o
    .select(listColumns)
    .from(billingCreditNote)
    .innerJoin(
      billingDocument,
      eq(billingCreditNote.documentId, billingDocument.id),
    )
    .innerJoin(customer, eq(billingCreditNote.customerId, customer.id))
    .innerJoin(
      organizationUnit,
      eq(billingCreditNote.unitId, organizationUnit.id),
    )
    .where(and(...conditions))
    .orderBy(desc(billingCreditNote.createdAt), desc(billingCreditNote.id));
}

export function listCreditNotes(
  o: OrgDb,
  member: MemberData,
  filters: {
    status?: BillingCreditNoteStatus | undefined;
    customerId?: number | undefined;
    documentId?: number | undefined;
    query?: string | undefined;
  },
) {
  const conditions: SQL[] = [
    eq(billingCreditNote.organizationId, member.organizationId),
    buildUnitScopeCondition(billingCreditNote.unitId, member),
  ];
  if (filters.status)
    conditions.push(eq(billingCreditNote.status, filters.status));
  if (filters.customerId) {
    conditions.push(eq(billingCreditNote.customerId, filters.customerId));
  }
  if (filters.documentId) {
    conditions.push(eq(billingCreditNote.documentId, filters.documentId));
  }
  if (filters.query) {
    conditions.push(
      ilike(
        sql<string>`coalesce(${billingCreditNote.creditNoteNumber}, '') || ' ' || coalesce(${billingDocument.documentNumber}, '') || ' ' || ${customer.name}`,
        `%${filters.query}%`,
      ),
    );
  }
  return listQuery(o, conditions);
}

async function creditNoteTaxLines(o: OrgDb, creditNoteIds: readonly number[]) {
  if (creditNoteIds.length === 0) return [];
  const rows = await o
    .select({
      creditNoteId: billingCreditNoteTaxLine.creditNoteId,
      itemId: billingCreditNoteTaxLine.itemId,
      taxType: billingCreditNoteTaxLine.taxType,
      category: billingCreditNoteTaxLine.category,
      ratePercent: billingCreditNoteTaxLine.ratePercent,
      jurisdiction: billingCreditNoteTaxLine.jurisdiction,
      baseCents: billingCreditNoteTaxLine.baseCents,
      taxCents: billingCreditNoteTaxLine.taxCents,
      exemptionReasonCode: billingCreditNoteTaxLine.exemptionReasonCode,
      exemptionText: billingCreditNoteTaxLine.exemptionText,
    })
    .from(billingCreditNoteTaxLine)
    .where(inArray(billingCreditNoteTaxLine.creditNoteId, [...creditNoteIds]))
    .orderBy(
      asc(billingCreditNoteTaxLine.itemId),
      asc(billingCreditNoteTaxLine.sortOrder),
    );
  return rows.map((row) => ({
    ...row,
    ratePercent: normalizeRatePercent(row.ratePercent),
  }));
}

async function priorCreditLines(
  o: OrgDb,
  documentId: number,
): Promise<{
  lines: PriorCreditLine[];
  notes: { id: number; status: BillingCreditNoteStatus; totalCents: number }[];
}> {
  const notes = await o
    .select({
      id: billingCreditNote.id,
      status: billingCreditNote.status,
      totalCents: billingCreditNote.totalCents,
    })
    .from(billingCreditNote)
    .where(
      and(
        eq(billingCreditNote.documentId, documentId),
        ne(billingCreditNote.status, "VOID"),
      ),
    );
  const ids = notes.map((note) => note.id);
  if (ids.length === 0) return { lines: [], notes };
  const [items, taxes] = await Promise.all([
    o
      .select({
        id: billingCreditNoteItem.id,
        originalItemId: billingCreditNoteItem.originalItemId,
        creditedQuantity: billingCreditNoteItem.creditedQuantity,
        totalCents: billingCreditNoteItem.totalCents,
      })
      .from(billingCreditNoteItem)
      .where(inArray(billingCreditNoteItem.creditNoteId, ids)),
    creditNoteTaxLines(o, ids),
  ]);
  return {
    notes,
    lines: items.map((item) => ({
      originalItemId: item.originalItemId,
      creditedQuantity: item.creditedQuantity,
      netCents: item.totalCents,
      taxes: taxes.filter((tax) => tax.itemId === item.id),
    })),
  };
}

export async function documentCredit(
  o: OrgDb,
  organizationId: string,
  document: BillingDocumentRecord,
) {
  const rule = documentCreditRule(document);
  const prior = await priorCreditLines(o, document.id);
  const balance = creditBalance(creditSourceOf(document), prior.lines);
  const block = !rule.allowed
    ? ("country_refuses" as const)
    : !isCreditableStatus(document.status)
      ? ("not_issued" as const)
      : balance.fullyCredited
        ? ("fully_credited" as const)
        : null;
  const creditNotes = await listQuery(o, [
    eq(billingCreditNote.organizationId, organizationId),
    eq(billingCreditNote.documentId, document.id),
  ]);
  const sumOf = (status: BillingCreditNoteStatus) =>
    prior.notes
      .filter((note) => note.status === status)
      .reduce((total, note) => total + note.totalCents, 0);
  return {
    documentId: document.id,
    sellerCountry: document.sellerCountry,
    rule,
    creditable: block === null,
    block,
    fullAvailable: block === null && !balance.anyCredited,
    currency: document.currency,
    totalCents: document.totalCents,
    creditedTotalCents: sumOf("ISSUED"),
    pendingTotalCents: sumOf("DRAFT"),
    remainingTotalCents: balance.remainingTotalCents,
    items: document.items.map((item, index) => {
      const itemBalance = balance.items[index];
      return {
        itemId: item.id,
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        netCents: itemBalance?.netCents ?? item.totalCents,
        remainingQuantity: itemBalance?.remainingQuantity ?? item.quantity,
        remainingNetCents: itemBalance?.remainingNetCents ?? item.totalCents,
      };
    }),
    creditNotes,
  };
}

function summaryOf(
  lines: readonly {
    taxType: TaxSummaryLine["taxType"];
    category: TaxSummaryLine["category"];
    ratePercent: string;
    jurisdiction: string | null;
    baseCents: number;
    taxCents: number;
  }[],
): TaxSummaryLine[] {
  const groups = new Map<string, TaxSummaryLine>();
  for (const line of lines) {
    const key = `${line.taxType}|${line.category}|${line.ratePercent}|${line.jurisdiction ?? ""}`;
    const row = groups.get(key) ?? {
      taxType: line.taxType,
      category: line.category,
      ratePercent: line.ratePercent,
      jurisdiction: line.jurisdiction,
      baseCents: 0,
      taxCents: 0,
    };
    row.baseCents += line.baseCents;
    row.taxCents += line.taxCents;
    groups.set(key, row);
  }
  return [...groups.values()];
}

export async function getCreditNoteById(
  o: OrgDb,
  organizationId: string,
  id: number,
) {
  const [row] = await o
    .select({
      ...listColumns,
      organizationId: billingCreditNote.organizationId,
      series: billingCreditNote.series,
      reason: billingCreditNote.reason,
      notes: billingCreditNote.notes,
      discountCents: billingCreditNote.discountCents,
      taxTreatment: billingCreditNote.taxTreatment,
      taxJurisdiction: billingCreditNote.taxJurisdiction,
      taxCurrency: billingCreditNote.taxCurrency,
      taxCurrencyRate: billingCreditNote.taxCurrencyRate,
      taxCurrencyRateSource: billingCreditNote.taxCurrencyRateSource,
      taxCurrencyTaxCents: billingCreditNote.taxCurrencyTaxCents,
      sellerSnapshot: billingCreditNote.sellerSnapshot,
      buyerSnapshot: billingCreditNote.buyerSnapshot,
      legalMentions: billingCreditNote.legalMentions,
      buyerReference: billingCreditNote.buyerReference,
      purchaseOrderReference: billingCreditNote.purchaseOrderReference,
      issuedBy: billingCreditNote.issuedBy,
      voidReason: billingCreditNote.voidReason,
      documentIssueDate: billingDocument.issueDate,
      documentStatus: billingDocument.status,
      documentTotalCents: billingDocument.totalCents,
      documentSellerCountry: sql<
        string | null
      >`${billingDocument.sellerSnapshot}->>'country'`,
    })
    .from(billingCreditNote)
    .innerJoin(
      billingDocument,
      eq(billingCreditNote.documentId, billingDocument.id),
    )
    .innerJoin(customer, eq(billingCreditNote.customerId, customer.id))
    .innerJoin(
      organizationUnit,
      eq(billingCreditNote.unitId, organizationUnit.id),
    )
    .where(
      and(
        eq(billingCreditNote.id, id),
        eq(billingCreditNote.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) return null;

  const [items, taxes, audit, live] = await Promise.all([
    o
      .select({
        id: billingCreditNoteItem.id,
        originalItemId: billingCreditNoteItem.originalItemId,
        description: billingCreditNoteItem.description,
        quantity: billingCreditNoteItem.quantity,
        unitPriceCents: billingCreditNoteItem.unitPriceCents,
        totalCents: billingCreditNoteItem.totalCents,
        creditedQuantity: billingCreditNoteItem.creditedQuantity,
      })
      .from(billingCreditNoteItem)
      .where(eq(billingCreditNoteItem.creditNoteId, row.id))
      .orderBy(
        asc(billingCreditNoteItem.sortOrder),
        asc(billingCreditNoteItem.id),
      ),
    creditNoteTaxLines(o, [row.id]),
    o
      .select({
        id: financialAuditLog.id,
        action: financialAuditLog.action,
        changes: financialAuditLog.changes,
        reason: financialAuditLog.reason,
        performedBy: financialAuditLog.performedBy,
        performedAt: financialAuditLog.performedAt,
      })
      .from(financialAuditLog)
      .where(
        and(
          eq(financialAuditLog.organizationId, organizationId),
          eq(financialAuditLog.entityType, "credit_note"),
          eq(financialAuditLog.entityId, String(row.id)),
        ),
      )
      .orderBy(desc(financialAuditLog.performedAt), desc(financialAuditLog.id)),
    row.sellerSnapshot || row.documentSellerCountry
      ? Promise.resolve(null)
      : loadDocumentTaxContext(o, {
          organizationId,
          customerId: row.customerId,
          unitId: row.unitId,
        }),
  ]);

  const sellerCountry =
    row.sellerSnapshot?.country ??
    row.documentSellerCountry ??
    live?.sellerCountry ??
    "BR";
  return {
    id: row.id,
    publicId: row.publicId,
    organizationId: row.organizationId,
    creditNoteNumber: row.creditNoteNumber,
    status: row.status,
    instrument: row.instrument,
    scope: row.scope,
    reasonCode: row.reasonCode,
    series: row.series,
    reason: row.reason,
    notes: row.notes,
    documentId: row.documentId,
    documentPublicId: row.documentPublicId,
    documentNumber: row.documentNumber,
    customerId: row.customerId,
    customerName: row.customerName,
    unitId: row.unitId,
    unitName: row.unitName,
    issueDate: row.issueDate,
    currency: row.currency,
    subtotalCents: row.subtotalCents,
    discountCents: row.discountCents,
    taxCents: row.taxCents,
    totalCents: row.totalCents,
    taxTreatment: row.taxTreatment,
    taxJurisdiction: row.taxJurisdiction,
    taxCurrency: row.taxCurrency,
    taxCurrencyRate: row.taxCurrencyRate
      ? normalizeExchangeRate(row.taxCurrencyRate)
      : null,
    taxCurrencyRateSource: row.taxCurrencyRateSource,
    taxCurrencyTaxCents: row.taxCurrencyTaxCents,
    sellerSnapshot: row.sellerSnapshot,
    buyerSnapshot: row.buyerSnapshot,
    legalMentions: row.legalMentions,
    buyerReference: row.buyerReference,
    purchaseOrderReference: row.purchaseOrderReference,
    issuedBy: row.issuedBy,
    voidReason: row.voidReason,
    createdAt: row.createdAt,
    sellerCountry,
    rule: creditNoteRuleFor(sellerCountry),
    document: {
      id: row.documentId,
      publicId: row.documentPublicId,
      documentNumber: row.documentNumber,
      issueDate: row.documentIssueDate,
      status: row.documentStatus,
      totalCents: row.documentTotalCents,
    },
    items: items.map((item) => ({
      ...item,
      taxes: taxes
        .filter((tax) => tax.itemId === item.id)
        .map((tax) => ({
          taxType: tax.taxType,
          category: tax.category,
          ratePercent: tax.ratePercent,
          jurisdiction: tax.jurisdiction,
          exemptionReasonCode: tax.exemptionReasonCode,
          exemptionText: tax.exemptionText,
          baseCents: tax.baseCents,
          taxCents: tax.taxCents,
        })),
    })),
    taxSummary: summaryOf(taxes),
    audit,
  };
}

export type CreditNoteRecord = NonNullable<
  Awaited<ReturnType<typeof getCreditNoteById>>
>;

export async function getCreditNoteByPublicId(
  o: OrgDb,
  organizationId: string,
  publicId: string,
) {
  const [row] = await o
    .select({ id: billingCreditNote.id })
    .from(billingCreditNote)
    .where(
      and(
        eq(billingCreditNote.publicId, publicId),
        eq(billingCreditNote.organizationId, organizationId),
      ),
    )
    .limit(1);
  return row ? getCreditNoteById(o, organizationId, row.id) : null;
}

export async function requireLabCreditNote(
  o: OrgDb,
  member: MemberData,
  id: number,
): Promise<CreditNoteRecord> {
  const creditNote = await getCreditNoteById(o, member.organizationId, id);
  if (!creditNote) {
    throw notFound("credit_note_not_found", "Nota de crédito não encontrada");
  }
  requireDocumentInUnitScope(member, creditNote.unitId);
  return creditNote;
}

async function lockDocument(o: Pick<OrgDb, "select">, documentId: number) {
  const [row] = await o
    .select({ status: billingDocument.status })
    .from(billingDocument)
    .where(eq(billingDocument.id, documentId))
    .limit(1)
    .for("update");
  return row?.status ?? null;
}

async function lockCreditNote(o: Pick<OrgDb, "select">, id: number) {
  const [row] = await o
    .select({ status: billingCreditNote.status })
    .from(billingCreditNote)
    .where(eq(billingCreditNote.id, id))
    .limit(1)
    .for("update");
  return row?.status ?? null;
}

function refusalMessage(rule: CreditNoteRule): string {
  if (rule.allowed) return "";
  return rule.refusal === "nfse_cancel_substitute"
    ? "No Brasil a NFS-e é corrigida por cancelamento ou substituição, não por nota de crédito"
    : "No México o crédito é um CFDI de egresso, emitido pelo ERP ou pelo PAC";
}

function planOrThrow(
  document: BillingDocumentRecord,
  prior: readonly PriorCreditLine[],
  request: CreditRequest,
): CreditPlan {
  try {
    return planCreditNote(creditSourceOf(document), prior, request);
  } catch (error) {
    if (!(error instanceof CreditNoteError)) throw error;
    switch (error.code) {
      case "credit_full_after_partial":
        throw invalid(
          "credit_note_full_after_partial",
          "O documento já tem nota de crédito: credite o restante por linha ou por valor",
        );
      case "credit_exceeds_remaining":
        throw invalid(
          "credit_note_exceeds_remaining",
          "O crédito passa do que ainda resta na linha",
        );
      case "credit_nothing_left":
        throw invalid(
          "credit_note_nothing_left",
          "O documento já foi creditado por inteiro",
        );
      default:
        throw invalid("credit_note_lines_invalid", error.message);
    }
  }
}

export async function createCreditNote(
  ctx: OrgContext,
  member: MemberData,
  documentId: number,
  input: {
    request: CreditRequest;
    reasonCode: CreditNoteReasonCode;
    reason: string;
    notes?: string | undefined;
  },
): Promise<number> {
  const lockedStatus = await lockDocument(ctx.o, documentId);
  if (!lockedStatus) {
    throw notFound("billing_document_not_found", "Documento nao encontrado");
  }
  const document = await requireLabDocument(ctx.o, member, documentId);
  const rule = documentCreditRule(document);
  if (!rule.allowed) {
    throw invalid("credit_note_country_refused", refusalMessage(rule));
  }
  if (!isCreditableStatus(lockedStatus)) {
    throw invalid(
      "credit_note_document_not_creditable",
      "Só um documento emitido e não anulado recebe nota de crédito",
    );
  }
  const prior = await priorCreditLines(ctx.o, documentId);
  const plan = planOrThrow(document, prior.lines, input.request);
  const taxCurrencyTaxCents = document.taxCurrency
    ? convertTaxTotal(plan.taxCents, document.taxCurrencyRate)
    : null;

  const [created] = await ctx.o
    .insert(billingCreditNote)
    .values({
      organizationId: member.organizationId,
      documentId,
      customerId: document.customerId,
      unitId: document.unitId,
      series: rule.series,
      instrument: rule.instrument,
      status: BILLING_CREDIT_NOTE_MACHINE.requireTargetOf(null, "create"),
      scope: plan.scope,
      reasonCode: input.reasonCode,
      reason: input.reason.trim(),
      currency: document.currency,
      subtotalCents: plan.subtotalCents,
      discountCents: plan.discountCents,
      taxCents: plan.taxCents,
      totalCents: plan.totalCents,
      taxTreatment: document.taxTreatment,
      taxJurisdiction: document.taxJurisdiction,
      taxCurrency: document.taxCurrency,
      taxCurrencyRate: document.taxCurrency ? document.taxCurrencyRate : null,
      taxCurrencyRateSource: document.taxCurrency
        ? document.taxCurrencyRateSource
        : null,
      taxCurrencyTaxCents,
      sellerSnapshot: document.sellerSnapshot,
      buyerSnapshot: document.buyerSnapshot,
      legalMentions: creditNoteLegalMentions(document.legalMentions),
      buyerReference: document.buyerReference,
      purchaseOrderReference: document.purchaseOrderReference,
      notes: input.notes?.trim() || null,
      createdBy: ctx.actor.userId,
      updatedBy: ctx.actor.userId,
    })
    .returning({ id: billingCreditNote.id });
  if (!created) throw new Error("Falha ao criar a nota de crédito");

  const lines = await ctx.o
    .insert(billingCreditNoteItem)
    .values(
      plan.items.map((item, index) => ({
        organizationId: member.organizationId,
        creditNoteId: created.id,
        originalItemId: item.originalItemId,
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        totalCents: item.totalCents,
        creditedQuantity: item.creditedQuantity,
        sortOrder: index,
      })),
    )
    .returning({
      id: billingCreditNoteItem.id,
      sortOrder: billingCreditNoteItem.sortOrder,
    });
  const lineIdAt = new Map(lines.map((line) => [line.sortOrder, line.id]));
  const taxRows = plan.items.flatMap((item, index) => {
    const itemId = lineIdAt.get(index);
    if (itemId === undefined) {
      throw new Error("Falha ao criar a linha da nota de crédito");
    }
    return item.taxes.map((tax, taxIndex) => ({
      organizationId: member.organizationId,
      creditNoteId: created.id,
      itemId,
      taxType: tax.taxType,
      category: tax.category,
      ratePercent: tax.ratePercent,
      jurisdiction: tax.jurisdiction,
      baseCents: tax.baseCents,
      taxCents: tax.taxCents,
      exemptionReasonCode: tax.exemptionReasonCode,
      exemptionText: tax.exemptionText,
      sortOrder: taxIndex,
    }));
  });
  if (taxRows.length > 0) {
    await ctx.o.insert(billingCreditNoteTaxLine).values(taxRows);
  }

  const changes = {
    documentId,
    documentNumber: document.documentNumber,
    scope: plan.scope,
    reasonCode: input.reasonCode,
    lines: plan.items.map((item) => ({
      originalItemId: item.originalItemId,
      creditedQuantity: item.creditedQuantity,
      netCents: item.totalCents,
    })),
    subtotalCents: plan.subtotalCents,
    taxCents: plan.taxCents,
    totalCents: plan.totalCents,
  };
  await ctx.audit("financialCreditNote", created.id, {
    action: "credit_note.create",
    changes,
    reason: input.reason.trim(),
  });
  await ctx.audit("financialDocument", documentId, {
    action: "document.credit_note_create",
    changes: { creditNoteId: created.id, ...changes },
    reason: input.reason.trim(),
  });
  return created.id;
}

async function nextCreditNoteNumber(
  ctx: OrgContext,
  series: string,
): Promise<string> {
  const { year } = getLabCalendarDay(
    new Date(),
    await readLabTimeZone(ctx.o, ctx.org),
  );
  const prefix = creditNoteNumberPrefix(series, year);
  await ctx.tx.execute(
    sql`select pg_advisory_xact_lock(hashtext(${`${ctx.org}:credit-note:${series}`}), ${year})`,
  );
  const sequenceSql = sql<number>`coalesce(cast(substring(${billingCreditNote.creditNoteNumber} from '[0-9]+$') as integer), 0)`;
  const [last] = await ctx.o
    .select({ sequence: sequenceSql })
    .from(billingCreditNote)
    .where(
      and(
        eq(billingCreditNote.organizationId, ctx.org),
        sql`starts_with(${billingCreditNote.creditNoteNumber}, ${prefix})`,
      ),
    )
    .orderBy(desc(sequenceSql))
    .limit(1);
  return creditNoteNumber(series, year, (last?.sequence ?? 0) + 1);
}

export async function issueCreditNote(
  ctx: OrgContext,
  member: MemberData,
  id: number,
): Promise<void> {
  const existing = await requireLabCreditNote(ctx.o, member, id);
  const documentStatus = await lockDocument(ctx.o, existing.documentId);
  const lockedStatus = await lockCreditNote(ctx.o, id);
  if (
    !lockedStatus ||
    !BILLING_CREDIT_NOTE_MACHINE.canTransition(lockedStatus, "issue")
  ) {
    throw invalid(
      "credit_note_not_draft",
      "A nota de crédito já foi emitida ou anulada",
    );
  }
  if (!existing.rule.allowed) {
    throw invalid("credit_note_country_refused", refusalMessage(existing.rule));
  }
  if (!documentStatus || !isCreditableStatus(documentStatus)) {
    throw invalid(
      "credit_note_document_not_creditable",
      "Só um documento emitido e não anulado recebe nota de crédito",
    );
  }

  const live =
    existing.sellerSnapshot && existing.buyerSnapshot
      ? null
      : await loadDocumentTaxContext(ctx.o, {
          organizationId: member.organizationId,
          customerId: existing.customerId,
          unitId: existing.unitId,
        });
  const number = await nextCreditNoteNumber(ctx, existing.series);
  const issuedAt = new Date();
  const updated = await ctx.o
    .update(billingCreditNote)
    .set({
      creditNoteNumber: number,
      status: BILLING_CREDIT_NOTE_MACHINE.requireTargetOf(
        lockedStatus,
        "issue",
      ),
      issueDate: issuedAt,
      sellerSnapshot: existing.sellerSnapshot ?? live?.sellerSnapshot ?? null,
      buyerSnapshot: existing.buyerSnapshot ?? live?.buyerSnapshot ?? null,
      buyerReference: existing.buyerReference ?? live?.buyerReference ?? null,
      issuedBy: ctx.actor.userId,
      updatedBy: ctx.actor.userId,
      updatedAt: issuedAt,
    })
    .where(
      and(
        eq(billingCreditNote.id, id),
        eq(billingCreditNote.status, lockedStatus),
      ),
    )
    .returning({ id: billingCreditNote.id });
  if (updated.length === 0) {
    throw conflict(
      "status_transition_conflict",
      "A nota de crédito mudou enquanto era emitida",
    );
  }

  const changes = {
    creditNoteNumber: number,
    issueDate: issuedAt.toISOString(),
    documentId: existing.documentId,
    documentNumber: existing.documentNumber,
    totalCents: existing.totalCents,
    taxCents: existing.taxCents,
  };
  await ctx.audit("financialCreditNote", id, {
    action: "credit_note.issue",
    changes,
  });
  await ctx.audit("financialDocument", existing.documentId, {
    action: "document.credit_note_issue",
    changes: { creditNoteId: id, ...changes },
  });
}

export async function voidCreditNote(
  ctx: OrgContext,
  member: MemberData,
  id: number,
  reason: string,
): Promise<void> {
  const existing = await requireLabCreditNote(ctx.o, member, id);
  const lockedStatus = await lockCreditNote(ctx.o, id);
  if (
    !lockedStatus ||
    !BILLING_CREDIT_NOTE_MACHINE.canTransition(lockedStatus, "void")
  ) {
    throw invalid(
      "credit_note_already_void",
      "A nota de crédito já está anulada",
    );
  }
  if (lockedStatus === "ISSUED") {
    await assertNoLiveClearance(ctx.o, { creditNoteId: id });
  }
  if (
    lockedStatus === "ISSUED" &&
    (!existing.rule.allowed || !existing.rule.voidIssued)
  ) {
    throw invalid(
      "credit_note_void_not_allowed",
      "Neste país uma nota de crédito emitida não é anulada: emita uma nova fatura para desfazê-la",
    );
  }
  const updated = await ctx.o
    .update(billingCreditNote)
    .set({
      status: BILLING_CREDIT_NOTE_MACHINE.requireTargetOf(lockedStatus, "void"),
      voidReason: reason.trim(),
      voidedBy: ctx.actor.userId,
      updatedBy: ctx.actor.userId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(billingCreditNote.id, id),
        eq(billingCreditNote.status, lockedStatus),
      ),
    )
    .returning({ id: billingCreditNote.id });
  if (updated.length === 0) {
    throw conflict(
      "status_transition_conflict",
      "A nota de crédito mudou enquanto era anulada",
    );
  }
  const changes = {
    from: lockedStatus,
    creditNoteNumber: existing.creditNoteNumber,
    documentId: existing.documentId,
    totalCents: existing.totalCents,
  };
  await ctx.audit("financialCreditNote", id, {
    action:
      lockedStatus === "DRAFT" ? "credit_note.discard" : "credit_note.void",
    changes,
    reason: reason.trim(),
  });
  await ctx.audit("financialDocument", existing.documentId, {
    action:
      lockedStatus === "DRAFT"
        ? "document.credit_note_discard"
        : "document.credit_note_void",
    changes: { creditNoteId: id, ...changes },
    reason: reason.trim(),
  });
}

export async function assertNoLiveCreditNotes(
  o: OrgDb,
  documentId: number,
): Promise<void> {
  const [live] = await o
    .select({ number: billingCreditNote.creditNoteNumber })
    .from(billingCreditNote)
    .where(
      and(
        eq(billingCreditNote.documentId, documentId),
        ne(billingCreditNote.status, "VOID"),
      ),
    )
    .limit(1);
  if (live) {
    throw invalid(
      "billing_document_has_credit_notes",
      "O documento tem nota de crédito: anule ou descarte a nota antes de anular o documento",
    );
  }
}
