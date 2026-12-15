export const EINVOICE_TYPE_CODES = {
  invoice: "380",
  credit_note: "381",
} as const;

export type EInvoiceKind = keyof typeof EINVOICE_TYPE_CODES;

export type VatCategoryCode = "S" | "Z" | "E" | "AE" | "O";

export type SchemedIdentifier = { value: string; scheme: string | null };

export type EInvoiceAddress = {
  line1: string | null;
  line2: string | null;
  line3: string | null;
  city: string | null;
  postalCode: string | null;
  subdivision: string | null;
  country: string;
};

export type EInvoiceContact = {
  name: string | null;
  phone: string | null;
  email: string | null;
};

export type EInvoiceParty = {
  name: string;
  tradingName: string | null;
  identifiers: SchemedIdentifier[];
  legalRegistration: SchemedIdentifier | null;
  vatId: string | null;
  taxRegistration: string | null;
  electronicAddress: SchemedIdentifier | null;
  address: EInvoiceAddress;
  contact: EInvoiceContact | null;
};

export type EInvoiceNote = { subjectCode: string | null; text: string };

export type EInvoiceVatBreakdown = {
  category: VatCategoryCode;
  ratePercent: string | null;
  taxableCents: number;
  taxCents: number;
  exemptionReason: string | null;
  exemptionCode: string | null;
};

export type EInvoiceAllowance = {
  amountCents: number;
  category: VatCategoryCode;
  ratePercent: string | null;
  reason: string;
  reasonCode: string;
};

export type EInvoiceLine = {
  id: string;
  quantity: number;
  unitCode: string;
  netCents: number;
  priceCents: number;
  name: string;
  category: VatCategoryCode;
  ratePercent: string | null;
};

export type EInvoicePayment = {
  meansCode: string;
  remittance: string | null;
  iban: string;
  accountName: string | null;
  bic: string | null;
};

export type EInvoiceTotals = {
  lineCents: number;
  allowanceCents: number;
  taxExclusiveCents: number;
  taxCents: number;
  taxInTaxCurrencyCents: number | null;
  taxInclusiveCents: number;
  prepaidCents: number;
  payableCents: number;
};

export type EInvoice = {
  kind: EInvoiceKind;
  number: string;
  issueDate: string;
  dueDate: string | null;
  deliveryDate: string | null;
  currency: string;
  taxCurrency: string | null;
  buyerReference: string | null;
  purchaseOrderReference: string | null;
  precedingInvoice: { number: string; issueDate: string | null } | null;
  notes: EInvoiceNote[];
  seller: EInvoiceParty;
  buyer: EInvoiceParty;
  payment: EInvoicePayment | null;
  allowances: EInvoiceAllowance[];
  lines: EInvoiceLine[];
  vatBreakdown: EInvoiceVatBreakdown[];
  totals: EInvoiceTotals;
};
