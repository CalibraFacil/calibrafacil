import { describe, expect, it } from "vitest";
import {
  CREDIT_NOTE_RULES,
  type CreditNoteRule,
} from "@calibra-facil/shared/country/credit-notes";
import type { BillingPartySnapshot } from "@calibra-facil/shared/tax";
import {
  IN_APP_INVOICE_COUNTRIES,
  renderBillingDocumentHtml,
  type BillingDocumentPrintInput,
} from "./BillingDocumentHtml.js";

function party(name: string, country: string): BillingPartySnapshot {
  return {
    version: 2,
    name,
    legalName: null,
    tradeName: null,
    kind: "company",
    country,
    address: {
      street: "1 Main Street",
      number: null,
      complement: null,
      locality: null,
      city: "City",
      subdivision: null,
      postalCode: "1000",
      country,
    },
    identifiers: [],
    taxRegistrations: [],
  };
}

function creditNote(
  overrides: Partial<BillingDocumentPrintInput>,
): BillingDocumentPrintInput {
  return {
    kind: "credit_note",
    credited: {
      documentNumber: "FIN-2026-0042",
      issueDate: "2026-12-01",
      reason: "Étalonnage facturé deux fois",
    },
    status: "ISSUED",
    documentNumber: "AV-2026-0001",
    issueDate: "2026-12-14",
    dueDate: null,
    currency: "EUR",
    seller: party("Métrologie SARL", "FR"),
    buyer: party("Kunde GmbH", "DE"),
    printedIdentifiers: { seller: [], buyer: [] },
    items: [
      {
        description: "Étalonnage manomètre",
        quantity: 1,
        unitPriceCents: 50000,
        totalCents: 50000,
        taxes: [
          {
            taxType: "VAT",
            category: "reverse_charge",
            ratePercent: "0",
            jurisdiction: "DE",
          },
        ],
      },
    ],
    subtotalCents: 50000,
    discountCents: 0,
    taxCents: 0,
    totalCents: 50000,
    taxSummary: [
      {
        taxType: "VAT",
        category: "reverse_charge",
        ratePercent: "0",
        jurisdiction: "DE",
        baseCents: 50000,
        taxCents: 0,
      },
    ],
    taxCurrency: null,
    taxCurrencyRate: null,
    taxCurrencyRateSource: null,
    taxCurrencyTaxCents: null,
    legalMentions: [
      { key: "reverse_charge", text: "Autoliquidation / Reverse charge" },
    ],
    notes: null,
    ...overrides,
  };
}

function isTaxCreditNote(rule: CreditNoteRule): boolean {
  return rule.allowed && rule.instrument === "credit_note";
}

describe("credit note PDF", { timeout: 30_000 }, () => {
  it("prints a French avoir with the original invoice, the reason and the reverse-charge wording, and no due date", () => {
    const html = renderBillingDocumentHtml(creditNote({}));
    expect(html).toContain("<h1>Avoir</h1>");
    expect(html).toContain("Facture d&#x27;origine");
    expect(html).toContain("FIN-2026-0042");
    expect(html).toContain("Motif");
    expect(html).toContain("Étalonnage facturé deux fois");
    expect(html).toContain("TVA autoliquidation");
    expect(html).toContain("Autoliquidation / Reverse charge");
    expect(html).not.toContain("Échéance");
    expect(html).not.toContain("Facture</h1>");
  });

  it("prints a German Rechnungskorrektur and stamps a void one", () => {
    const html = renderBillingDocumentHtml(
      creditNote({
        status: "VOID",
        documentNumber: "RK-2026-0003",
        seller: party("Kalibrier GmbH", "DE"),
        buyer: party("Kunde GmbH", "DE"),
      }),
    );
    expect(html).toContain("<h1>Rechnungskorrektur</h1>");
    expect(html).toContain("Ursprüngliche Rechnung");
    expect(html).toContain("Storniert");
  });

  it("prints a credit statement, not a tax credit note, where the app's PDF is a statement", () => {
    const html = renderBillingDocumentHtml(
      creditNote({
        documentNumber: "CN-2026-0001",
        seller: party("Calibration BV", "BE"),
        buyer: party("Customer NV", "BE"),
      }),
    );
    expect(html).toContain("<h1>Credit statement</h1>");
    expect(html).toContain("Original statement");
    expect(html).toContain("This document is not a tax credit note.");
  });

  it("issues a tax credit note exactly where the app issues the tax invoice", () => {
    const taxCreditCountries = new Set(
      Object.entries(CREDIT_NOTE_RULES)
        .filter(([, rule]) => isTaxCreditNote(rule))
        .map(([country]) => country),
    );
    expect(taxCreditCountries).toEqual(new Set(IN_APP_INVOICE_COUNTRIES));
  });

  it("keeps an invoice PDF unchanged when it is not a credit note", () => {
    const html = renderBillingDocumentHtml(
      creditNote({ kind: "invoice", credited: null, dueDate: "2027-01-13" }),
    );
    expect(html).toContain("<h1>Facture</h1>");
    expect(html).toContain("Échéance");
    expect(html).not.toContain("Motif");
  });
});
