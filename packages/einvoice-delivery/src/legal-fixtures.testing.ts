import type {
  AccountingDocumentInput,
  LegalDocumentInput,
  OutgoingDocument,
} from "./types";

export function accountingInput(
  overrides: Partial<AccountingDocumentInput> = {},
): AccountingDocumentInput {
  return {
    customer: {
      key: "8a0d3d6e-0000-4000-8000-000000000001",
      name: "Laboratorio Rossi S.r.l.",
      email: "amministrazione@example.test",
      taxNumber: "IT01234567897",
      address: {
        lines: ["Via Roma 10"],
        city: "Milano",
        region: "MI",
        postalCode: "20121",
        country: "IT",
      },
    },
    contactId: null,
    currency: "EUR",
    dueDate: "2026-12-31",
    reference: null,
    memo: "INV-2026-0042 · Laboratorio Rossi S.r.l.",
    lines: [
      {
        description: "Taratura manometro 0–10 bar",
        quantity: 2,
        unitPriceCents: 5000,
        amountCents: 10000,
        discountCents: 1000,
        taxCents: 1980,
        taxKey: "VAT:standard:22",
        taxable: true,
        providerTaxCode: "1",
      },
    ],
    discountCents: 1000,
    taxCents: 1980,
    totalCents: 10980,
    originalInvoiceId: null,
    ...overrides,
  };
}

export function legalInput(
  overrides: Partial<LegalDocumentInput> = {},
): LegalDocumentInput {
  return {
    issueDate: "2026-12-15",
    language: "it",
    buyer: {
      country: "IT",
      publicBody: false,
      person: false,
      vatNumber: "01234567897",
      fiscalCode: null,
      endpoint: "ABC1234",
      subdivision: "IT-MI",
    },
    lines: [{ ratePercent: "22", exemptionCode: null }],
    splitPayment: false,
    stampDutyCents: 0,
    originalLegalNumber: null,
    originalIssueDate: null,
    notes: null,
    ...overrides,
  };
}

export function legalDocument(
  overrides: Partial<OutgoingDocument> = {},
): OutgoingDocument {
  return {
    kind: "invoice",
    number: "INV-2026-0042",
    issueDate: "2026-12-15",
    trackingId: "0f6c2b8e-1111-4000-8000-000000000042",
    fileName: "INV-2026-0042.json",
    mimeType: "application/json",
    payload: "{}",
    syntax: "json",
    recipient: null,
    processingRule: null,
    voucher: null,
    accounting: accountingInput(),
    pdf: null,
    legal: legalInput(),
    ...overrides,
  };
}
