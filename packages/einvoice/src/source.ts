import type {
  BillingLegalMentionSnapshot,
  BillingPartySnapshot,
  TaxCategory,
  TaxType,
} from "@calibra-facil/shared/tax";
import type { EInvoiceKind } from "./model.js";

export type EInvoiceSourceTax = {
  taxType: TaxType;
  category: TaxCategory;
  ratePercent: string;
  baseCents: number;
  taxCents: number;
  exemptionReasonCode: string | null;
  exemptionText: string | null;
};

export type EInvoiceSourceItem = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  taxes: readonly EInvoiceSourceTax[];
};

export type EInvoiceSourceContact = {
  name: string | null;
  phone: string | null;
  email: string | null;
};

export type EInvoiceBankAccount = {
  iban: string;
  bic: string | null;
  accountName: string | null;
};

export type EInvoiceSource = {
  kind: EInvoiceKind;
  number: string;
  issueDate: string;
  dueDate: string | null;
  deliveryDate: string | null;
  currency: string;
  buyerReference: string | null;
  purchaseOrderReference: string | null;
  precedingInvoice: { number: string; issueDate: string | null } | null;
  seller: BillingPartySnapshot;
  buyer: BillingPartySnapshot;
  sellerContact: EInvoiceSourceContact | null;
  buyerContact: EInvoiceSourceContact | null;
  sellerEndpoint: string | null;
  buyerEndpoint: string | null;
  bankAccount: EInvoiceBankAccount | null;
  items: readonly EInvoiceSourceItem[];
  discountCents: number;
  totalCents: number;
  taxCurrency: string | null;
  taxCurrencyTaxCents: number | null;
  legalMentions: readonly BillingLegalMentionSnapshot[];
  notes: string | null;
};
