import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingDocument,
  billingDocumentItem,
  billingDocumentTaxLine,
  customer,
  customerTaxExemption,
  organization,
  organizationTaxRegistration,
  organizationUnit,
  partyIdentifier,
} from "@calibra-facil/db/schema";
import {
  BILLING_PARTY_SNAPSHOT_VERSION,
  BLOCKING_TAX_WARNINGS,
  TAX_TYPES,
  TaxMathError,
  computeBillingTotals,
  convertTaxTotal,
  documentLegalMentions,
  effectiveTaxCountry,
  isValidExchangeRate,
  normalizeExchangeRate,
  normalizeRatePercent,
  requiredTaxCurrency,
  resolveTaxPlan,
  validateItemTaxes,
  type BillingPartySnapshot,
  type BillingTaxRegistrationSnapshot,
  type CurrentBillingPartySnapshot,
  type BuyerTaxContext,
  type LabTaxRegistration,
  type PartyKind,
  type SellerTaxContext,
  type TaxCategory,
  type TaxLineSpec,
  type TaxPlan,
  type TaxType,
  type TaxWarning,
  type BillingTotals,
} from "@calibra-facil/shared/tax";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import {
  getCountryProfile,
  IDENTIFIER_SCHEMES,
} from "@calibra-facil/shared/country";
import { invalid, notFound } from "../../lib/domain-errors";

type IdentifierRow = {
  scheme: string;
  value: string;
  display: string;
  issuingCountry: string | null;
  isPrimary: boolean;
};

const VAT_SCHEMES = new Set(["EU_VAT", "GB_VAT"]);

function isTaxType(value: string): value is TaxType {
  return TAX_TYPES.some((candidate) => candidate === value);
}

function vatCountryOf(identifiers: readonly IdentifierRow[]): string | null {
  const vat = identifiers.find((row) => VAT_SCHEMES.has(row.scheme));
  if (!vat) return null;
  if (vat.scheme === "GB_VAT") return "GB";
  const prefix = (vat.issuingCountry ?? vat.value.slice(0, 2)).toUpperCase();
  return prefix === "EL" ? "GR" : prefix;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function addressOf(address: Record<string, unknown> | null | undefined) {
  const source = address ?? {};
  return {
    street: textOrNull(source.street),
    number: textOrNull(source.number),
    complement: textOrNull(source.complement),
    locality: textOrNull(source.locality) ?? textOrNull(source.neighbourhood),
    city: textOrNull(source.city),
    subdivision: textOrNull(source.subdivision),
    postalCode: textOrNull(source.postalCode) ?? textOrNull(source.cep),
    country: textOrNull(source.country),
  };
}

function snapshotIdentifiers(rows: readonly IdentifierRow[]) {
  return [...rows]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
    .map((row) => ({
      scheme: row.scheme,
      value: row.value,
      display: row.display,
      issuingCountry: row.issuingCountry,
    }));
}

export type DocumentTaxContext = {
  sellerCountry: string;
  seller: SellerTaxContext;
  buyer: BuyerTaxContext;
  sellerSnapshot: CurrentBillingPartySnapshot;
  buyerSnapshot: CurrentBillingPartySnapshot;
  mentionOverrides: Record<string, string>;
  buyerReference: string | null;
};

async function identifierRows(
  o: OrgDb,
  where: ReturnType<typeof and>,
): Promise<IdentifierRow[]> {
  return o
    .select({
      scheme: partyIdentifier.scheme,
      value: partyIdentifier.value,
      display: partyIdentifier.display,
      issuingCountry: partyIdentifier.issuingCountry,
      isPrimary: partyIdentifier.isPrimary,
    })
    .from(partyIdentifier)
    .where(where)
    .orderBy(asc(partyIdentifier.id));
}

export async function loadLabTaxRegistrations(
  o: OrgDb,
): Promise<(LabTaxRegistration & { id: number })[]> {
  const rows = await o
    .select({
      id: organizationTaxRegistration.id,
      country: organizationTaxRegistration.country,
      subdivision: organizationTaxRegistration.subdivision,
      taxType: organizationTaxRegistration.taxType,
      registrationNumber: organizationTaxRegistration.registrationNumber,
      ratePercent: organizationTaxRegistration.ratePercent,
      appliesToCalibration: organizationTaxRegistration.appliesToCalibration,
    })
    .from(organizationTaxRegistration)
    .orderBy(
      asc(organizationTaxRegistration.country),
      asc(organizationTaxRegistration.subdivision),
      asc(organizationTaxRegistration.taxType),
    );
  return rows.flatMap((row) =>
    isTaxType(row.taxType)
      ? [
          {
            ...row,
            taxType: row.taxType,
            ratePercent:
              row.ratePercent === null
                ? null
                : normalizeRatePercent(row.ratePercent),
          },
        ]
      : [],
  );
}

export async function loadDocumentTaxContext(
  o: OrgDb,
  params: { organizationId: string; customerId: number; unitId: number },
): Promise<DocumentTaxContext> {
  const [lab] = await o
    .select({
      name: organization.name,
      country: organization.country,
      street: organization.street,
      number: organization.number,
      complement: organization.complement,
      locality: organization.locality,
      neighbourhood: organization.neighbourhood,
      city: organization.city,
      subdivision: organization.subdivision,
      postalCode: organization.postalCode,
      cep: organization.cep,
      billingMentions: organization.billingMentions,
    })
    .from(organization)
    .where(eq(organization.id, params.organizationId))
    .limit(1);
  if (!lab) throw notFound("not_found", "Laboratório não encontrado");

  const [unit] = await o
    .select({
      name: organizationUnit.name,
      legalName: organizationUnit.legalName,
      country: organizationUnit.country,
      street: organizationUnit.street,
      number: organizationUnit.number,
      complement: organizationUnit.complement,
      locality: organizationUnit.locality,
      neighbourhood: organizationUnit.neighbourhood,
      city: organizationUnit.city,
      subdivision: organizationUnit.subdivision,
      postalCode: organizationUnit.postalCode,
      cep: organizationUnit.cep,
    })
    .from(organizationUnit)
    .where(eq(organizationUnit.id, params.unitId))
    .limit(1);

  const [buyerRow] = await o
    .select({
      name: customer.name,
      tradeName: customer.tradeName,
      country: customer.country,
      address: customer.address,
      partyKind: customer.partyKind,
      taxTreatment: customer.taxTreatment,
      taxExemptionReason: customer.taxExemptionReason,
      buyerReference: customer.buyerReference,
    })
    .from(customer)
    .where(eq(customer.id, params.customerId))
    .limit(1);
  if (!buyerRow) throw notFound("customer_not_found", "Cliente não encontrado");

  const [
    labIdentifiers,
    unitIdentifiers,
    buyerIdentifiers,
    registrations,
    exemptions,
  ] = await Promise.all([
    identifierRows(o, and(eq(partyIdentifier.ownerKind, "organization"))),
    identifierRows(
      o,
      and(
        eq(partyIdentifier.ownerKind, "unit"),
        eq(partyIdentifier.unitId, params.unitId),
      ),
    ),
    identifierRows(
      o,
      and(
        eq(partyIdentifier.ownerKind, "customer"),
        eq(partyIdentifier.customerId, params.customerId),
      ),
    ),
    loadLabTaxRegistrations(o),
    o
      .select({
        jurisdiction: customerTaxExemption.jurisdiction,
        certificateNumber: customerTaxExemption.certificateNumber,
        validUntil: customerTaxExemption.validUntil,
      })
      .from(customerTaxExemption)
      .where(eq(customerTaxExemption.customerId, params.customerId)),
  ]);

  const unitHasAddress = Boolean(
    unit?.country || unit?.subdivision || unit?.postalCode || unit?.cep,
  );
  const sellerSource = unitHasAddress && unit ? unit : lab;
  const sellerCountry = effectiveTaxCountry(unit?.country ?? lab.country);
  const sellerAddress = addressOf({ ...sellerSource, country: sellerCountry });
  const sellerIdentifiers = [
    ...unitIdentifiers,
    ...labIdentifiers.filter(
      (row) =>
        !unitIdentifiers.some((unitRow) => unitRow.scheme === row.scheme),
    ),
  ];

  const buyerAddressSource =
    buyerRow.address && typeof buyerRow.address === "object"
      ? buyerRow.address
      : {};
  const buyerAddress = addressOf(buyerAddressSource);
  const buyerCountry =
    textOrNull(buyerRow.country)?.toUpperCase() ??
    buyerAddress.country?.toUpperCase() ??
    null;
  const legacyState = textOrNull(
    "state" in buyerAddressSource ? buyerAddressSource.state : null,
  );
  const buyerSubdivision =
    buyerAddress.subdivision ??
    (legacyState && buyerCountry
      ? `${buyerCountry}-${legacyState.toUpperCase()}`
      : null);
  const buyerKind: PartyKind =
    buyerRow.partyKind ??
    (buyerIdentifiers.some((row) => row.scheme === "BR_CPF")
      ? "person"
      : "company");

  const registrationSnapshots: BillingTaxRegistrationSnapshot[] =
    registrations.flatMap((row) =>
      row.registrationNumber
        ? [
            {
              country: row.country,
              subdivision: row.subdivision,
              taxType: row.taxType,
              registrationNumber: row.registrationNumber,
            },
          ]
        : [],
    );

  return {
    sellerCountry,
    seller: {
      country: sellerCountry,
      subdivision: sellerAddress.subdivision,
      postalCode: sellerAddress.postalCode,
      vatNumberCountry: vatCountryOf(sellerIdentifiers),
      registrations,
    },
    buyer: {
      country: buyerCountry,
      subdivision: buyerSubdivision,
      postalCode: buyerAddress.postalCode,
      kind: buyerKind,
      vatNumberCountry: vatCountryOf(buyerIdentifiers),
      treatment: buyerRow.taxTreatment,
      exemptionReason: buyerRow.taxExemptionReason,
      exemptions: exemptions.map((row) => ({
        jurisdiction: row.jurisdiction,
        certificateNumber: row.certificateNumber,
        validUntil: row.validUntil ? calendarDateKey(row.validUntil) : null,
      })),
    },
    sellerSnapshot: {
      version: BILLING_PARTY_SNAPSHOT_VERSION,
      name: unit?.legalName ?? lab.name,
      legalName: unit?.legalName ?? null,
      tradeName: null,
      kind: "company",
      country: sellerCountry,
      address: sellerAddress,
      identifiers: snapshotIdentifiers(sellerIdentifiers),
      taxRegistrations: registrationSnapshots,
    },
    buyerSnapshot: {
      version: BILLING_PARTY_SNAPSHOT_VERSION,
      name: buyerRow.name,
      legalName: buyerRow.name,
      tradeName: textOrNull(buyerRow.tradeName),
      kind: buyerKind,
      country: buyerCountry,
      address: {
        ...buyerAddress,
        subdivision: buyerSubdivision,
        country: buyerCountry,
      },
      identifiers: snapshotIdentifiers(buyerIdentifiers),
      taxRegistrations: [],
    },
    mentionOverrides: lab.billingMentions ?? {},
    buyerReference: textOrNull(buyerRow.buyerReference),
  };
}

export const BUYER_IDENTIFIER_REQUIREMENTS: Readonly<
  Record<string, { schemes: readonly string[]; source: string }>
> = {
  FR: {
    schemes: ["FR_SIREN", "FR_SIRET"],
    source: "fr.md §3.1 (customer SIREN since 2026-09-01)",
  },
  ES: {
    schemes: ["ES_NIF", "EU_VAT"],
    source: "es.md §3 (NIF of the recipient)",
  },
  MX: { schemes: ["MX_RFC"], source: "mx.md §3 (RFC of the receiver)" },
  PL: {
    schemes: ["PL_NIP", "EU_VAT"],
    source: "pl.md §3 (NIP of the business buyer)",
  },
};

export function missingBuyerIdentifier(
  context: DocumentTaxContext,
): { schemes: readonly string[] } | null {
  if (context.buyer.kind === "person") return null;
  const requirement = BUYER_IDENTIFIER_REQUIREMENTS[context.sellerCountry];
  if (!requirement || context.buyer.country !== context.sellerCountry)
    return null;
  const has = context.buyerSnapshot.identifiers.some((row) =>
    requirement.schemes.includes(row.scheme),
  );
  return has ? null : { schemes: requirement.schemes };
}

export function documentTaxWarnings(input: {
  context: DocumentTaxContext;
  plan: TaxPlan;
  totals: BillingTotals;
  currency: string;
  taxCurrencyRate: string | null;
}): TaxWarning[] {
  const warnings = new Set<TaxWarning>(input.plan.warnings);
  if (missingBuyerIdentifier(input.context))
    warnings.add("buyer_identifier_missing");
  const taxCurrency = requiredTaxCurrency(
    input.context.sellerCountry,
    input.currency,
  );
  if (taxCurrency && input.totals.taxCents > 0 && !input.taxCurrencyRate) {
    warnings.add("tax_currency_rate_missing");
  }
  if (
    input.context.sellerCountry === "AT" &&
    input.context.buyer.country === "AT" &&
    input.context.buyer.kind !== "person" &&
    !input.context.buyer.vatNumberCountry &&
    input.totals.totalCents > 1_000_000
  ) {
    warnings.add("at_customer_vat_number_required");
  }
  return [...warnings];
}

type StoredItem = {
  id: number;
  totalCents: number;
  sortOrder: number;
};

async function readItemsAndLines(o: OrgDb, documentId: number) {
  const items: StoredItem[] = await o
    .select({
      id: billingDocumentItem.id,
      totalCents: billingDocumentItem.totalCents,
      sortOrder: billingDocumentItem.sortOrder,
    })
    .from(billingDocumentItem)
    .where(eq(billingDocumentItem.documentId, documentId))
    .orderBy(asc(billingDocumentItem.sortOrder), asc(billingDocumentItem.id));
  const lines = await o
    .select({
      itemId: billingDocumentTaxLine.itemId,
      taxType: billingDocumentTaxLine.taxType,
      category: billingDocumentTaxLine.category,
      ratePercent: billingDocumentTaxLine.ratePercent,
      jurisdiction: billingDocumentTaxLine.jurisdiction,
      exemptionReasonCode: billingDocumentTaxLine.exemptionReasonCode,
      exemptionText: billingDocumentTaxLine.exemptionText,
    })
    .from(billingDocumentTaxLine)
    .where(eq(billingDocumentTaxLine.documentId, documentId))
    .orderBy(
      asc(billingDocumentTaxLine.sortOrder),
      asc(billingDocumentTaxLine.id),
    );
  const byItem = new Map<number, TaxLineSpec[]>();
  for (const line of lines) {
    const list = byItem.get(line.itemId) ?? [];
    list.push({
      taxType: line.taxType,
      category: line.category,
      ratePercent: line.ratePercent,
      jurisdiction: line.jurisdiction,
      exemptionReasonCode: line.exemptionReasonCode,
      exemptionText: line.exemptionText,
    });
    byItem.set(line.itemId, list);
  }
  return { items, byItem };
}

function rethrowTaxError(error: unknown): never {
  if (error instanceof TaxMathError) throw invalid(error.code, error.message);
  throw error;
}

export type ApplyTaxesMode =
  | { kind: "defaults" }
  | {
      kind: "keep";
      itemTaxes?: ReadonlyMap<number, readonly TaxLineSpec[]>;
    };

export type AppliedTaxes = {
  totals: BillingTotals;
  plan: TaxPlan;
  context: DocumentTaxContext;
  warnings: TaxWarning[];
  taxCurrency: string | null;
  taxCurrencyRate: string | null;
};

export async function applyDocumentTaxes(
  o: OrgDb,
  params: {
    documentId: number;
    mode: ApplyTaxesMode;
    taxCurrencyRate?: { rate: string | null; source: string | null };
  },
): Promise<AppliedTaxes> {
  const [document] = await o
    .select({
      id: billingDocument.id,
      organizationId: billingDocument.organizationId,
      customerId: billingDocument.customerId,
      unitId: billingDocument.unitId,
      currency: billingDocument.currency,
      discountCents: billingDocument.discountCents,
      taxTreatment: billingDocument.taxTreatment,
      taxJurisdiction: billingDocument.taxJurisdiction,
      taxCurrencyRate: billingDocument.taxCurrencyRate,
      taxCurrencyRateSource: billingDocument.taxCurrencyRateSource,
      issueDate: billingDocument.issueDate,
    })
    .from(billingDocument)
    .where(eq(billingDocument.id, params.documentId))
    .limit(1);
  if (!document)
    throw notFound("billing_document_not_found", "Documento nao encontrado");

  const context = await loadDocumentTaxContext(o, {
    organizationId: document.organizationId,
    customerId: document.customerId,
    unitId: document.unitId,
  });
  const onDate = calendarDateKey(document.issueDate ?? new Date());
  const plan = resolveTaxPlan({
    seller: context.seller,
    buyer: context.buyer,
    onDate,
  });
  const { items, byItem } = await readItemsAndLines(o, document.id);

  const itemTaxes = items.map((item) => {
    if (params.mode.kind === "defaults") return plan.lines;
    const incoming = params.mode.itemTaxes?.get(item.id);
    if (incoming) return incoming;
    return byItem.get(item.id) ?? [];
  });

  let totals: BillingTotals;
  let validated: TaxLineSpec[][];
  try {
    validated = itemTaxes.map((taxes) =>
      taxes.length === 0 ? [] : validateItemTaxes(taxes, context.sellerCountry),
    );
    totals = computeBillingTotals({
      items: items.map((item, index) => ({
        amountCents: item.totalCents,
        taxes: validated[index] ?? [],
      })),
      discountCents: document.discountCents,
    });
  } catch (error) {
    rethrowTaxError(error);
  }

  const taxCurrency = requiredTaxCurrency(
    context.sellerCountry,
    document.currency,
  );
  const rateInput =
    params.taxCurrencyRate === undefined
      ? {
          rate: document.taxCurrencyRate,
          source: document.taxCurrencyRateSource,
        }
      : params.taxCurrencyRate;
  let taxCurrencyRate: string | null = null;
  if (taxCurrency && rateInput.rate) {
    if (!isValidExchangeRate(rateInput.rate)) {
      throw invalid(
        "exchange_rate_invalid",
        "Informe a taxa de câmbio como um número positivo",
      );
    }
    taxCurrencyRate = normalizeExchangeRate(rateInput.rate);
  }
  const taxCurrencyTaxCents = taxCurrency
    ? convertTaxTotal(totals.taxCents, taxCurrencyRate)
    : null;

  await o
    .delete(billingDocumentTaxLine)
    .where(eq(billingDocumentTaxLine.documentId, document.id));
  const rows = totals.items.flatMap((item, itemIndex) =>
    item.taxes.map((line, lineIndex) => ({
      organizationId: document.organizationId,
      documentId: document.id,
      itemId: items[itemIndex]!.id,
      taxType: line.taxType,
      category: line.category,
      ratePercent: line.ratePercent,
      jurisdiction: line.jurisdiction,
      baseCents: line.baseCents,
      taxCents: line.taxCents,
      exemptionReasonCode: line.exemptionReasonCode,
      exemptionText: line.exemptionText,
      sortOrder: lineIndex,
    })),
  );
  if (rows.length > 0) await o.insert(billingDocumentTaxLine).values(rows);

  const categories = new Set<TaxCategory>(
    totals.summary.map((row) => row.category),
  );
  const appliedTreatment =
    params.mode.kind === "defaults" || totals.summary.length === 0
      ? plan.treatment
      : treatmentFromCategories(categories, plan);

  await o
    .update(billingDocument)
    .set({
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: totals.taxCents,
      totalCents: totals.totalCents,
      taxTreatment: appliedTreatment,
      taxJurisdiction: plan.jurisdiction,
      taxCurrency,
      taxCurrencyRate: taxCurrency ? taxCurrencyRate : null,
      taxCurrencyRateSource:
        taxCurrency && taxCurrencyRate ? rateInput.source : null,
      taxCurrencyTaxCents,
      updatedAt: new Date(),
    })
    .where(eq(billingDocument.id, document.id));

  return {
    totals,
    plan,
    context,
    warnings: documentTaxWarnings({
      context,
      plan,
      totals,
      currency: document.currency,
      taxCurrencyRate,
    }),
    taxCurrency,
    taxCurrencyRate,
  };
}

function treatmentFromCategories(
  categories: ReadonlySet<TaxCategory>,
  plan: TaxPlan,
): TaxPlan["treatment"] {
  if (categories.has("standard")) return "domestic";
  if (categories.has("reverse_charge")) return "reverse_charge";
  if (categories.has("outside_scope") || categories.has("zero_rated"))
    return "export";
  if (categories.has("exempt")) return "exempt";
  return plan.treatment;
}

export async function freezeDocumentTaxes(
  o: OrgDb,
  params: { documentId: number; enforceBlockingWarnings: boolean },
): Promise<AppliedTaxes> {
  const applied = await applyDocumentTaxes(o, {
    documentId: params.documentId,
    mode: { kind: "keep" },
  });
  if (params.enforceBlockingWarnings) {
    const blocking = applied.warnings.filter((warning) =>
      BLOCKING_TAX_WARNINGS.includes(warning),
    );
    if (blocking.includes("tax_currency_rate_missing")) {
      throw invalid(
        "billing_tax_currency_rate_required",
        `Informe a taxa de câmbio para ${applied.taxCurrency ?? ""}: o total do imposto precisa constar nessa moeda`,
      );
    }
  }
  const exemptionTexts = applied.totals.summary.length
    ? applied.totals.items.flatMap((item) =>
        item.taxes.flatMap((tax) =>
          tax.exemptionText ? [tax.exemptionText] : [],
        ),
      )
    : [];
  const mentions = documentLegalMentions({
    sellerCountry: applied.context.sellerCountry,
    categories: applied.totals.summary.map((row) => row.category),
    exemptionTexts,
    overrides: applied.context.mentionOverrides,
  });
  await o
    .update(billingDocument)
    .set({
      sellerSnapshot: applied.context.sellerSnapshot,
      buyerSnapshot: applied.context.buyerSnapshot,
      legalMentions: mentions,
      buyerReference: sql`coalesce(${billingDocument.buyerReference}, ${applied.context.buyerReference})`,
    })
    .where(eq(billingDocument.id, params.documentId));
  return applied;
}

export async function documentTaxLines(
  o: OrgDb,
  documentIds: readonly number[],
) {
  if (documentIds.length === 0) return [];
  const rows = await o
    .select({
      id: billingDocumentTaxLine.id,
      documentId: billingDocumentTaxLine.documentId,
      itemId: billingDocumentTaxLine.itemId,
      taxType: billingDocumentTaxLine.taxType,
      category: billingDocumentTaxLine.category,
      ratePercent: billingDocumentTaxLine.ratePercent,
      jurisdiction: billingDocumentTaxLine.jurisdiction,
      baseCents: billingDocumentTaxLine.baseCents,
      taxCents: billingDocumentTaxLine.taxCents,
      exemptionReasonCode: billingDocumentTaxLine.exemptionReasonCode,
      exemptionText: billingDocumentTaxLine.exemptionText,
      sortOrder: billingDocumentTaxLine.sortOrder,
    })
    .from(billingDocumentTaxLine)
    .where(inArray(billingDocumentTaxLine.documentId, [...documentIds]))
    .orderBy(
      asc(billingDocumentTaxLine.itemId),
      asc(billingDocumentTaxLine.sortOrder),
    );
  return rows.map((row) => ({
    ...row,
    ratePercent: normalizeRatePercent(row.ratePercent),
  }));
}

export function printedIdentifiers(
  party: BillingPartySnapshot,
): { label: string; display: string }[] {
  const printable = new Set<string>([
    ...getCountryProfile(party.country).printing.invoice,
    "EU_VAT",
    "GB_VAT",
  ]);
  return party.identifiers
    .filter((identifier) => printable.has(identifier.scheme))
    .map((identifier) => {
      const scheme = Object.entries(IDENTIFIER_SCHEMES).find(
        ([key]) => key === identifier.scheme,
      );
      return {
        label: scheme ? scheme[1].localName : identifier.scheme,
        display: identifier.display,
      };
    });
}
