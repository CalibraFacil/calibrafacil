import { describe, expect, it } from "vitest";
import type { BillingPartySnapshot } from "@calibra-facil/shared/tax";
import type { PrintedIdentifier } from "./BillingDocumentHtml.js";
import {
  renderBillingDocumentHtml,
  type BillingDocumentPrintInput,
} from "./BillingDocumentHtml.js";

function party(
  name: string,
  country: string,
  identifiers: BillingPartySnapshot["identifiers"] = [],
  taxRegistrations: BillingPartySnapshot["taxRegistrations"] = [],
): BillingPartySnapshot {
  return {
    version: 2,
    name,
    legalName: null,
    tradeName: null,
    kind: "company",
    country,
    address: {
      street: "1 Rue de la Paix",
      number: null,
      complement: null,
      locality: null,
      city: "Paris",
      subdivision: null,
      postalCode: "75002",
      country,
    },
    identifiers,
    taxRegistrations,
  };
}

const LABELS: Record<string, string> = {
  FR_SIREN: "SIREN",
  EU_VAT: "VAT",
  GB_VAT: "VAT number",
  BR_CNPJ: "CNPJ",
  CA_GST_HST: "GST/HST",
};

function printed(party: BillingPartySnapshot): PrintedIdentifier[] {
  return party.identifiers.map((identifier) => ({
    label: LABELS[identifier.scheme] ?? identifier.scheme,
    display: identifier.display,
  }));
}

function data(
  overrides: Partial<BillingDocumentPrintInput>,
): BillingDocumentPrintInput {
  const merged = base(overrides);
  return {
    ...merged,
    printedIdentifiers: {
      seller: printed(merged.seller),
      buyer: printed(merged.buyer),
    },
  };
}

function base(
  overrides: Partial<BillingDocumentPrintInput>,
): Omit<BillingDocumentPrintInput, "printedIdentifiers"> {
  return {
    status: "ISSUED",
    documentNumber: "FAT-2026-0001",
    issueDate: "2026-12-14",
    dueDate: "2027-01-13",
    currency: "EUR",
    seller: party("Métrologie SARL", "FR", [
      {
        scheme: "FR_SIREN",
        value: "732829320",
        display: "732 829 320",
        issuingCountry: "FR",
      },
      {
        scheme: "EU_VAT",
        value: "FR44732829320",
        display: "FR 44 732829320",
        issuingCountry: "FR",
      },
    ]),
    buyer: party("Kunde GmbH", "DE", [
      {
        scheme: "EU_VAT",
        value: "DE136695976",
        display: "DE136695976",
        issuingCountry: "DE",
      },
    ]),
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
      {
        key: "fr_operation_category",
        text: "Catégorie de l'opération : prestation de services",
      },
    ],
    notes: null,
    ...overrides,
  };
}

function render(input: BillingDocumentPrintInput) {
  return renderBillingDocumentHtml(input);
}

describe("billing document PDF", () => {
  it("prints a French reverse-charge invoice with both VAT numbers, the SIREN and the mentions", () => {
    const html = render(data({}));
    expect(html).toContain("Facture");
    expect(html).toContain("SIREN: 732 829 320");
    expect(html).toContain("FR 44 732829320");
    expect(html).toContain("DE136695976");
    expect(html).toContain("TVA autoliquidation");
    expect(html).toContain("Autoliquidation / Reverse charge");
    expect(html).toContain(
      "Catégorie de l&#x27;opération : prestation de services",
    );
    expect(html).not.toContain("n&#x27;est pas une facture");
  });

  it("shows the VAT total in sterling on a UK invoice in euros", () => {
    const html = render(
      data({
        seller: party("Calibration Ltd", "GB", [
          {
            scheme: "GB_VAT",
            value: "GB980780684",
            display: "GB 980 7806 84",
            issuingCountry: "GB",
          },
        ]),
        buyer: party("Customer Ltd", "GB"),
        items: [
          {
            description: "Torque wrench calibration",
            quantity: 1,
            unitPriceCents: 10000,
            totalCents: 10000,
            taxes: [
              {
                taxType: "VAT",
                category: "standard",
                ratePercent: "20",
                jurisdiction: "GB",
              },
            ],
          },
        ],
        subtotalCents: 10000,
        taxCents: 2000,
        totalCents: 12000,
        taxSummary: [
          {
            taxType: "VAT",
            category: "standard",
            ratePercent: "20",
            jurisdiction: "GB",
            baseCents: 10000,
            taxCents: 2000,
          },
        ],
        taxCurrency: "GBP",
        taxCurrencyRate: "0.8541",
        taxCurrencyRateSource: "HMRC period rate",
        taxCurrencyTaxCents: 1708,
        legalMentions: [],
      }),
    );
    expect(html).toContain("Invoice");
    expect(html).toContain("VAT number: GB 980 7806 84");
    expect(html).toContain("VAT 20%");
    expect(html).toContain("Total tax in GBP");
    expect(html).toContain("£17.08");
    expect(html).toContain("HMRC period rate");
  });

  it("prints a German invoice with German labels and the reverse-charge wording of German VAT law", () => {
    const seller = party("Kalibrierlabor GmbH", "DE", [
      {
        scheme: "EU_VAT",
        value: "DE136695976",
        display: "DE136695976",
        issuingCountry: "DE",
      },
    ]);
    const html = render(
      data({
        seller,
        buyer: party("Client SARL", "FR", [
          {
            scheme: "EU_VAT",
            value: "FR44732829320",
            display: "FR 44 732829320",
            issuingCountry: "FR",
          },
        ]),
        items: [
          {
            description: "Kalibrierung Manometer",
            quantity: 1,
            unitPriceCents: 123450,
            totalCents: 123450,
            taxes: [
              {
                taxType: "VAT",
                category: "reverse_charge",
                ratePercent: "0",
                jurisdiction: "FR",
              },
            ],
          },
        ],
        subtotalCents: 123450,
        totalCents: 123450,
        legalMentions: [
          {
            key: "reverse_charge",
            text: "Steuerschuldnerschaft des Leistungsempfängers / Reverse charge",
          },
        ],
      }),
    );
    expect(html).toContain('<html lang="de"');
    expect(html).toContain("Rechnung");
    expect(html).toContain("Rechnungsnummer");
    expect(html).toContain("Leistungsempfänger");
    expect(html).toContain("Gesamtbetrag brutto");
    expect(html).toContain("1.234,50");
    expect(html).toContain("14.12.2026");
    expect(html).toContain(
      "Steuerschuldnerschaft des Leistungsempfängers / Reverse charge",
    );
    expect(html).not.toContain("Invoice");
    expect(html).not.toContain("Bill to");
  });

  it("prints an Austrian invoice in German with Austria's number format", () => {
    const html = render(
      data({
        seller: party("Kalibrierlabor Wien GmbH", "AT"),
        buyer: party("Kunde GmbH", "AT"),
        items: [
          {
            description: "Kalibrierung Waage",
            quantity: 1,
            unitPriceCents: 123450,
            totalCents: 123450,
            taxes: [
              {
                taxType: "VAT",
                category: "standard",
                ratePercent: "20",
                jurisdiction: "AT",
              },
            ],
          },
        ],
        subtotalCents: 123450,
        taxCents: 24690,
        totalCents: 148140,
        taxSummary: [
          {
            taxType: "VAT",
            category: "standard",
            ratePercent: "20",
            jurisdiction: "AT",
            baseCents: 123450,
            taxCents: 24690,
          },
        ],
        legalMentions: [],
      }),
    );
    expect(html).toContain('<html lang="de"');
    expect(html).toContain("Rechnung");
    expect(html).toContain("USt. 20%");
    expect(html).toContain("Bemessungsgrundlage €\u00a01.234,50");
    expect(html).toContain("Nettobetrag");
    expect(html).not.toContain("Invoice");
  });

  it("prints GST and QST with the lab's registration numbers for a Quebec customer, in French", () => {
    const html = render(
      data({
        currency: "CAD",
        seller: party(
          "Étalonnage Inc.",
          "CA",
          [
            {
              scheme: "CA_GST_HST",
              value: "123456789RT0001",
              display: "123456789 RT0001",
              issuingCountry: "CA",
            },
          ],
          [
            {
              country: "CA",
              subdivision: "CA-QC",
              taxType: "QST",
              registrationNumber: "1234567890TQ0001",
            },
          ],
        ),
        buyer: {
          ...party("Client QC", "CA"),
          address: { ...party("x", "CA").address, subdivision: "CA-QC" },
        },
        items: [
          {
            description: "Étalonnage",
            quantity: 1,
            unitPriceCents: 100000,
            totalCents: 100000,
            taxes: [
              {
                taxType: "GST",
                category: "standard",
                ratePercent: "5",
                jurisdiction: "CA",
              },
              {
                taxType: "QST",
                category: "standard",
                ratePercent: "9.975",
                jurisdiction: "CA-QC",
              },
            ],
          },
        ],
        subtotalCents: 100000,
        taxCents: 14975,
        totalCents: 114975,
        taxSummary: [
          {
            taxType: "GST",
            category: "standard",
            ratePercent: "5",
            jurisdiction: "CA",
            baseCents: 100000,
            taxCents: 5000,
          },
          {
            taxType: "QST",
            category: "standard",
            ratePercent: "9.975",
            jurisdiction: "CA-QC",
            baseCents: 100000,
            taxCents: 9975,
          },
        ],
        legalMentions: [],
      }),
    );
    expect(html).toContain("Facture");
    expect(html).toContain("123456789 RT0001");
    expect(html).toContain(
      "N° d&#x27;inscription QST (CA-QC): 1234567890TQ0001",
    );
    expect(html).toContain("GST 5%");
    expect(html).toContain("QST 9,975%");
  });

  it("keeps a Brazilian document free of tax columns and says it is not a fiscal document", () => {
    const html = render(
      data({
        currency: "BRL",
        seller: party("Laboratório Exemplo", "BR", [
          {
            scheme: "BR_CNPJ",
            value: "11222333000181",
            display: "11.222.333/0001-81",
            issuingCountry: "BR",
          },
        ]),
        buyer: party("Cliente", "BR"),
        items: [
          {
            description: "Calibração",
            quantity: 1,
            unitPriceCents: 15000,
            totalCents: 15000,
            taxes: [],
          },
        ],
        subtotalCents: 15000,
        totalCents: 15000,
        taxSummary: [],
        legalMentions: [],
      }),
    );
    expect(html).toContain("Documento de cobrança");
    expect(html).toContain("Este documento não é um documento fiscal.");
    expect(html).toContain("CNPJ: 11.222.333/0001-81");
    expect(html).not.toContain("<th>Imposto</th>");
  });

  it("stamps drafts", () => {
    expect(render(data({ status: "DRAFT", documentNumber: null }))).toContain(
      "Brouillon",
    );
  });

  it("prints on the lab's sheet: A4 unless the lab chose Letter", () => {
    const a4 = render(data({}));
    expect(a4).toContain("size: A4;");
    const letter = render(data({ paper: "Letter" }));
    expect(letter).toContain("size: letter;");
    expect(letter).not.toContain("size: A4;");
    expect(render(data({ paper: "A4" }))).toBe(a4);
  });

  it("a cleared document prints the authority's data and QR instead of the statement notice", () => {
    const html = render(
      data({
        clearance: {
          title: "CFDI 4.0",
          legend: "Este documento es una representación impresa de un CFDI",
          rows: [
            {
              label: "Folio fiscal",
              value: "E710E588-269D-421E-81C3-2B77F58C31AA",
            },
            { label: "Sello digital del SAT", value: "abc+def==", long: true },
          ],
          verificationUrl:
            "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=E710",
          qrLabel: null,
          qrCodeDataUrl: "data:image/png;base64,AAAA",
        },
      }),
    );
    expect(html).toContain("Folio fiscal");
    expect(html).toContain("E710E588-269D-421E-81C3-2B77F58C31AA");
    expect(html).toContain('src="data:image/png;base64,AAAA"');
    expect(html).toContain("representación impresa de un CFDI");
    expect(html).not.toContain("Este documento não é um documento fiscal.");
  });
});
