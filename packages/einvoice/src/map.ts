import {
  EN16931_CATEGORY_CODE,
  normalizeRatePercent,
  taxOnBase,
  type BillingPartySnapshot,
} from "@calibra-facil/shared/tax";
import {
  EINVOICE_FORMAT_SPECS,
  einvoiceFormatsForCountry,
  type EInvoiceFormat,
  type EInvoiceFormatSpec,
} from "./formats.js";
import {
  LEITWEG_ID_SCHEME,
  electronicAddressOf,
  isLeitwegId,
  legalRegistrationOf,
  partyIdentifiersOf,
  taxRegistrationOf,
  vatNumberOf,
} from "./identifiers.js";
import type {
  EInvoice,
  EInvoiceAddress,
  EInvoiceAllowance,
  EInvoiceContact,
  EInvoiceLine,
  EInvoiceNote,
  EInvoiceParty,
  EInvoicePayment,
  EInvoiceVatBreakdown,
  SchemedIdentifier,
  VatCategoryCode,
} from "./model.js";
import { problem, uniqueProblems, type EInvoiceProblem } from "./problems.js";
import type {
  EInvoiceSource,
  EInvoiceSourceContact,
  EInvoiceSourceTax,
} from "./source.js";

const NUMBER_FIRST_COUNTRIES = new Set(["FR", "GB", "IE", "LU", "US", "CA"]);

const UNIT_CODE = "C62";

const DISCOUNT_REASON = "Discount";
const DISCOUNT_REASON_CODE = "95";

const VALID_VATEX = new Set([
  "VATEX-EU-AE",
  "VATEX-EU-O",
  "VATEX-EU-G",
  "VATEX-EU-D",
  "VATEX-EU-F",
  "VATEX-EU-I",
  "VATEX-EU-J",
  "VATEX-EU-79-C",
  "VATEX-EU-132",
  "VATEX-EU-143",
  "VATEX-EU-148",
  "VATEX-EU-151",
  "VATEX-EU-309",
  "VATEX-FR-FRANCHISE",
  "VATEX-FR-CNWVAT",
]);

const CATEGORY_CODE: Readonly<Record<VatCategoryCode, string | null>> = {
  S: null,
  Z: null,
  E: null,
  AE: "VATEX-EU-AE",
  O: "VATEX-EU-O",
};

const DEFAULT_EXEMPTION_TEXT: Readonly<Record<VatCategoryCode, string | null>> =
  {
    S: null,
    Z: null,
    E: "Exempt from VAT",
    AE: "Reverse charge",
    O: "Not subject to VAT",
  };

const MENTION_FOR_CATEGORY: Readonly<Record<VatCategoryCode, string | null>> = {
  S: null,
  Z: null,
  E: null,
  AE: "reverse_charge",
  O: "outside_scope",
};

const NOTE_SUBJECT: Readonly<Record<string, string>> = {
  reverse_charge: "TXD",
  outside_scope: "TXD",
  zero_rated_export: "TXD",
  fr_late_payment: "PMD",
  fr_no_early_payment_discount: "AAB",
  fr_operation_category: "REG",
};

const SEPA_COUNTRIES = new Set([
  "AT",
  "BE",
  "BG",
  "CH",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GB",
  "GR",
  "HR",
  "HU",
  "IE",
  "IS",
  "IT",
  "LI",
  "LT",
  "LU",
  "LV",
  "MC",
  "MT",
  "NL",
  "NO",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
  "SM",
]);

function text(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
}

function streetLine(
  country: string,
  street: string | null,
  number: string | null,
): string | null {
  const s = text(street);
  const n = text(number);
  if (!s) return n;
  if (!n) return s;
  return NUMBER_FIRST_COUNTRIES.has(country) ? `${n} ${s}` : `${s} ${n}`;
}

function partyCountry(party: BillingPartySnapshot): string | null {
  return text(party.address.country) ?? text(party.country);
}

function addressOf(
  party: BillingPartySnapshot,
  country: string,
): EInvoiceAddress {
  const city = text(party.address.city);
  const locality = text(party.address.locality);
  return {
    line1: streetLine(country, party.address.street, party.address.number),
    line2: text(party.address.complement),
    line3: locality && locality !== city ? locality : null,
    city,
    postalCode: text(party.address.postalCode),
    subdivision: text(party.address.subdivision),
    country,
  };
}

function contactOf(
  contact: EInvoiceSourceContact | null,
): EInvoiceContact | null {
  if (!contact) return null;
  const result = {
    name: text(contact.name),
    phone: text(contact.phone),
    email: text(contact.email),
  };
  return result.name || result.phone || result.email ? result : null;
}

function categoryOf(tax: EInvoiceSourceTax): VatCategoryCode {
  const code = EN16931_CATEGORY_CODE[tax.category];
  if (code === "S" || code === "Z" || code === "E" || code === "AE") {
    return code;
  }
  return "O";
}

function rateOf(category: VatCategoryCode, ratePercent: string): string | null {
  if (category === "O") return null;
  if (category === "S") return normalizeRatePercent(ratePercent);
  return "0";
}

function ibanCountry(iban: string): string {
  return iban.slice(0, 2).toUpperCase();
}

export function compactIban(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

export function isValidIban(raw: string): boolean {
  const iban = compactIban(raw);
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
  let remainder = 0;
  for (const char of rearranged) {
    const digits = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of digits) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

function paymentOf(source: EInvoiceSource): EInvoicePayment | null {
  if (!source.bankAccount) return null;
  const iban = compactIban(source.bankAccount.iban);
  if (!isValidIban(iban)) return null;
  const sepa =
    source.currency === "EUR" && SEPA_COUNTRIES.has(ibanCountry(iban));
  return {
    meansCode: sepa ? "58" : "30",
    remittance: text(source.number),
    iban,
    accountName: text(source.bankAccount.accountName),
    bic:
      text(source.bankAccount.bic)?.replace(/\s+/g, "").toUpperCase() ?? null,
  };
}

type Group = {
  category: VatCategoryCode;
  ratePercent: string | null;
  taxableCents: number;
  taxCents: number;
  allowanceCents: number;
  exemptionTexts: string[];
  exemptionCodes: string[];
};

function mentionText(
  source: EInvoiceSource,
  key: string | null,
): string | null {
  if (!key) return null;
  return text(
    source.legalMentions.find((mention) => mention.key === key)?.text,
  );
}

function exemptionOf(
  source: EInvoiceSource,
  group: Group,
): { reason: string | null; code: string | null } {
  if (group.category === "S" || group.category === "Z") {
    return { reason: null, code: null };
  }
  const code =
    group.exemptionCodes.find((candidate) => VALID_VATEX.has(candidate)) ??
    CATEGORY_CODE[group.category];
  const reason =
    group.exemptionTexts[0] ??
    mentionText(source, MENTION_FOR_CATEGORY[group.category]) ??
    DEFAULT_EXEMPTION_TEXT[group.category];
  return { reason, code };
}

function notesOf(
  source: EInvoiceSource,
  spec: EInvoiceFormatSpec,
): EInvoiceNote[] {
  const notes: EInvoiceNote[] = [];
  for (const mention of source.legalMentions) {
    const body = text(mention.text);
    if (body) {
      notes.push({
        subjectCode: NOTE_SUBJECT[mention.key] ?? null,
        text: body,
      });
    }
  }
  const free = text(source.notes);
  if (free) notes.push({ subjectCode: null, text: free });
  if (spec.singleNote && notes.length > 1) {
    return [
      { subjectCode: null, text: notes.map((note) => note.text).join("\n") },
    ];
  }
  return notes;
}

function buyerEndpoint(
  source: EInvoiceSource,
  country: string | null,
  spec: EInvoiceFormatSpec,
  email: string | null,
): SchemedIdentifier | null {
  const reference = text(source.buyerReference);
  if (
    country === "DE" &&
    source.buyer.kind === "public_body" &&
    !text(source.buyerEndpoint) &&
    reference &&
    isLeitwegId(reference)
  ) {
    return { scheme: LEITWEG_ID_SCHEME, value: reference.toUpperCase() };
  }
  return electronicAddressOf({
    identifiers: source.buyer.identifiers,
    country,
    override: source.buyerEndpoint,
    email,
    allowEmail: spec.allowEmailEndpoint,
  });
}

export type EInvoiceBuild = {
  invoice: EInvoice | null;
  problems: EInvoiceProblem[];
};

export function buildEInvoice(
  source: EInvoiceSource,
  format: EInvoiceFormat,
  options: { allowProblems?: boolean } = {},
): EInvoiceBuild {
  const spec = EINVOICE_FORMAT_SPECS[format];
  const problems: EInvoiceProblem[] = [];
  const sellerCountry = partyCountry(source.seller);
  const buyerCountry = partyCountry(source.buyer);

  if (!einvoiceFormatsForCountry(sellerCountry).includes(format)) {
    problems.push(problem("format_not_offered"));
  }
  if (!sellerCountry) problems.push(problem("seller_country_missing"));
  if (!buyerCountry) problems.push(problem("buyer_country_missing"));
  if (source.kind === "credit_note" && !source.precedingInvoice) {
    problems.push(problem("credit_note_reference_missing"));
  }

  const groups = new Map<string, Group>();
  const lines: EInvoiceLine[] = [];
  source.items.forEach((item, index) => {
    const lineNumber = index + 1;
    if (item.quantity * item.unitPriceCents !== item.totalCents) {
      problems.push(problem("totals_inconsistent", lineNumber));
    }
    if (item.taxes.length === 0) {
      problems.push(problem("line_tax_missing", lineNumber));
      return;
    }
    if (item.taxes.length > 1) {
      problems.push(problem("line_multiple_taxes", lineNumber));
      return;
    }
    const [tax] = item.taxes;
    if (!tax) return;
    if (tax.taxType !== "VAT") {
      problems.push(problem("tax_not_vat", lineNumber));
      return;
    }
    const category = categoryOf(tax);
    const ratePercent = rateOf(category, tax.ratePercent);
    lines.push({
      id: String(lineNumber),
      quantity: item.quantity,
      unitCode: UNIT_CODE,
      netCents: item.totalCents,
      priceCents: item.unitPriceCents,
      name: text(item.description) ?? `Line ${lineNumber}`,
      category,
      ratePercent,
    });
    const key = `${category}:${ratePercent ?? ""}`;
    const group = groups.get(key) ?? {
      category,
      ratePercent,
      taxableCents: 0,
      taxCents: 0,
      allowanceCents: 0,
      exemptionTexts: [],
      exemptionCodes: [],
    };
    group.taxableCents += tax.baseCents;
    group.taxCents += tax.taxCents;
    group.allowanceCents += item.totalCents - tax.baseCents;
    const exemptionText = text(tax.exemptionText);
    if (exemptionText) group.exemptionTexts.push(exemptionText);
    const exemptionCode = text(tax.exemptionReasonCode);
    if (exemptionCode) group.exemptionCodes.push(exemptionCode);
    groups.set(key, group);
  });

  const categories = new Set(
    [...groups.values()].map((group) => group.category),
  );
  if (categories.has("O") && categories.size > 1) {
    problems.push(problem("outside_scope_mixed"));
  }
  const outsideScope = categories.has("O");

  const vatBreakdown: EInvoiceVatBreakdown[] = [];
  const allowances: EInvoiceAllowance[] = [];
  for (const group of groups.values()) {
    if (
      group.category === "S" &&
      group.ratePercent &&
      taxOnBase(group.taxableCents, group.ratePercent) !== group.taxCents
    ) {
      problems.push(problem("totals_inconsistent"));
    }
    if (group.category !== "S" && group.taxCents !== 0) {
      problems.push(problem("totals_inconsistent"));
    }
    const exemption = exemptionOf(source, group);
    vatBreakdown.push({
      category: group.category,
      ratePercent: group.ratePercent ?? "0",
      taxableCents: group.taxableCents,
      taxCents: group.taxCents,
      exemptionReason: exemption.reason,
      exemptionCode: exemption.code,
    });
    if (group.allowanceCents !== 0) {
      allowances.push({
        amountCents: group.allowanceCents,
        category: group.category,
        ratePercent: group.ratePercent,
        reason: DISCOUNT_REASON,
        reasonCode: DISCOUNT_REASON_CODE,
      });
    }
  }

  const lineCents = lines.reduce((sum, line) => sum + line.netCents, 0);
  const allowanceCents = allowances.reduce(
    (sum, allowance) => sum + allowance.amountCents,
    0,
  );
  const taxCents = vatBreakdown.reduce((sum, row) => sum + row.taxCents, 0);
  const taxExclusiveCents = lineCents - allowanceCents;
  const taxInclusiveCents = taxExclusiveCents + taxCents;
  if (
    problems.every((entry) => entry.code !== "line_tax_missing") &&
    (allowanceCents !== source.discountCents ||
      taxInclusiveCents !== source.totalCents)
  ) {
    problems.push(problem("totals_inconsistent"));
  }

  const taxCurrency =
    text(source.taxCurrency) && source.taxCurrency !== source.currency
      ? source.taxCurrency
      : null;
  if (taxCurrency && source.taxCurrencyTaxCents === null) {
    problems.push(problem("tax_currency_amount_missing"));
  }

  const sellerVat = vatNumberOf(source.seller.identifiers, sellerCountry);
  const buyerVat = vatNumberOf(source.buyer.identifiers, buyerCountry);
  const sellerTaxRegistration = taxRegistrationOf(source.seller.identifiers);
  const needsSellerTaxId = [...categories].some((category) => category !== "O");
  if (needsSellerTaxId && !sellerVat && !sellerTaxRegistration) {
    problems.push(problem("seller_vat_missing"));
  }
  if (categories.has("AE") && !sellerVat) {
    problems.push(problem("seller_vat_missing"));
  }
  const buyerLegal = legalRegistrationOf(source.buyer.identifiers);
  if (categories.has("AE") && !buyerVat && !buyerLegal) {
    problems.push(problem("buyer_vat_missing"));
  }

  const sellerContact = contactOf(source.sellerContact);
  const buyerContact = contactOf(source.buyerContact);
  const sellerAddress = addressOf(source.seller, sellerCountry ?? "");
  const buyerAddress = addressOf(source.buyer, buyerCountry ?? "");
  const sellerEndpoint = electronicAddressOf({
    identifiers: source.seller.identifiers,
    country: sellerCountry,
    override: source.sellerEndpoint,
    email: sellerContact?.email ?? null,
    allowEmail: spec.allowEmailEndpoint,
  });
  const buyerAddressEndpoint = buyerEndpoint(
    source,
    buyerCountry,
    spec,
    buyerContact?.email ?? null,
  );
  const sellerLegal = legalRegistrationOf(source.seller.identifiers);
  const payment = paymentOf(source);
  const buyerReference = text(source.buyerReference);
  const orderReference = text(source.purchaseOrderReference);

  const germanDomestic = sellerCountry === "DE" && buyerCountry === "DE";
  const xrechnungRules =
    spec.rules === "xrechnung" || (spec.rules === "peppol" && germanDomestic);

  if (spec.electronicAddresses) {
    if (!sellerEndpoint)
      problems.push(problem("seller_electronic_address_missing"));
    if (!buyerAddressEndpoint) {
      problems.push(problem("buyer_electronic_address_missing"));
    }
  }
  if (spec.rules === "peppol" && !buyerReference && !orderReference) {
    problems.push(problem("buyer_or_order_reference_missing"));
  }
  if (xrechnungRules) {
    if (!buyerReference) problems.push(problem("buyer_reference_missing"));
    if (!payment) problems.push(problem("bank_account_missing"));
    if (!sellerContact?.name || !sellerContact.phone || !sellerContact.email) {
      problems.push(problem("seller_contact_missing"));
    }
    if (!sellerAddress.city || !sellerAddress.postalCode) {
      problems.push(problem("seller_address_incomplete"));
    }
    if (!buyerAddress.city || !buyerAddress.postalCode) {
      problems.push(problem("buyer_address_incomplete"));
    }
  }
  if (spec.rules === "peppol" && sellerCountry === "NL") {
    if (
      !sellerAddress.line1 ||
      !sellerAddress.city ||
      !sellerAddress.postalCode
    ) {
      problems.push(problem("seller_address_incomplete"));
    }
    if (!payment) problems.push(problem("bank_account_missing"));
    if (buyerCountry === "NL") {
      if (
        !buyerAddress.line1 ||
        !buyerAddress.city ||
        !buyerAddress.postalCode
      ) {
        problems.push(problem("buyer_address_incomplete"));
      }
    }
  }
  if (spec.rules === "peppol" && sellerCountry === "IT") {
    if (
      !sellerAddress.line1 ||
      !sellerAddress.city ||
      !sellerAddress.postalCode
    ) {
      problems.push(problem("seller_address_incomplete"));
    }
  }

  const unique = uniqueProblems(problems);
  if (
    (unique.length > 0 && !options.allowProblems) ||
    !sellerCountry ||
    !buyerCountry
  ) {
    return { invoice: null, problems: unique };
  }

  const seller: EInvoiceParty = {
    name: text(source.seller.legalName) ?? source.seller.name,
    tradingName:
      text(source.seller.legalName) &&
      source.seller.legalName !== source.seller.name
        ? source.seller.name
        : null,
    identifiers: partyIdentifiersOf(source.seller.identifiers),
    legalRegistration: sellerLegal,
    vatId: outsideScope ? null : sellerVat,
    taxRegistration: sellerTaxRegistration,
    electronicAddress: sellerEndpoint,
    address: sellerAddress,
    contact: sellerContact,
  };
  const buyer: EInvoiceParty = {
    name: text(source.buyer.legalName) ?? source.buyer.name,
    tradingName:
      text(source.buyer.legalName) &&
      source.buyer.legalName !== source.buyer.name
        ? source.buyer.name
        : null,
    identifiers: partyIdentifiersOf(source.buyer.identifiers),
    legalRegistration: buyerLegal,
    vatId: outsideScope ? null : buyerVat,
    taxRegistration: null,
    electronicAddress: buyerAddressEndpoint,
    address: buyerAddress,
    contact: buyerContact,
  };

  return {
    invoice: {
      kind: source.kind,
      number: source.number,
      issueDate: source.issueDate,
      dueDate: text(source.dueDate),
      deliveryDate: text(source.deliveryDate),
      currency: source.currency,
      taxCurrency,
      buyerReference,
      purchaseOrderReference: orderReference,
      precedingInvoice: source.precedingInvoice,
      notes: notesOf(source, spec),
      seller,
      buyer,
      payment,
      allowances,
      lines,
      vatBreakdown,
      totals: {
        lineCents,
        allowanceCents,
        taxExclusiveCents,
        taxCents,
        taxInTaxCurrencyCents: taxCurrency ? source.taxCurrencyTaxCents : null,
        taxInclusiveCents,
        prepaidCents: 0,
        payableCents: taxInclusiveCents,
      },
    },
    problems: unique,
  };
}
