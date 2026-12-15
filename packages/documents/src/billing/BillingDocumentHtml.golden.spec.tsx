import { describe, expect, it } from "vitest";
import {
  BILLING_PARTY_SNAPSHOT_VERSION,
  type BillingPartySnapshot,
  type CurrentBillingPartySnapshot,
} from "@calibra-facil/shared/tax";
import {
  renderBillingDocumentHtml,
  type BillingDocumentPrintInput,
} from "./BillingDocumentHtml.js";

function matchesGolden(name: string, html: string) {
  return expect(html).toMatchFileSnapshot(`./golden/${name}.html`);
}

const ADDRESS_BR: BillingPartySnapshot["address"] = {
  street: "Rua das Balanças",
  number: "120",
  complement: "Sala 4",
  locality: "Centro",
  city: "Santa Maria",
  subdivision: "BR-RS",
  postalCode: "97010-000",
  country: "BR",
};

const ADDRESS_FR: BillingPartySnapshot["address"] = {
  street: "rue des Étalons",
  number: "8",
  complement: null,
  locality: null,
  city: "Lyon",
  subdivision: null,
  postalCode: "69002",
  country: "FR",
};

const LEGACY_BR_SELLER: BillingPartySnapshot = {
  name: "Laboratório Metrológico Pampa Ltda",
  legalName: "Laboratório Metrológico Pampa Ltda",
  kind: "company",
  country: "BR",
  address: ADDRESS_BR,
  identifiers: [
    {
      scheme: "BR_CNPJ",
      value: "11222333000181",
      display: "11.222.333/0001-81",
      issuingCountry: "BR",
    },
  ],
  taxRegistrations: [],
};

const LEGACY_BR_BUYER: BillingPartySnapshot = {
  name: "Coxilha Branca Indústria de Alimentos Ltda",
  legalName: "Coxilha Branca",
  kind: "company",
  country: "BR",
  address: { ...ADDRESS_BR, street: "Avenida Rio Branco", number: "900" },
  identifiers: [
    {
      scheme: "BR_CNPJ",
      value: "45997418000153",
      display: "45.997.418/0001-53",
      issuingCountry: "BR",
    },
  ],
  taxRegistrations: [],
};

const LEGACY_FR_SELLER: BillingPartySnapshot = {
  name: "Métrologie Exemple SAS",
  legalName: "Métrologie Exemple SAS",
  kind: "company",
  country: "FR",
  address: ADDRESS_FR,
  identifiers: [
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
  ],
  taxRegistrations: [],
};

const LEGACY_FR_BUYER: BillingPartySnapshot = {
  name: "Aéro Composants SA",
  legalName: "Aéro Composants",
  kind: "company",
  country: "FR",
  address: { ...ADDRESS_FR, street: "avenue de l'Aviation", number: "3" },
  identifiers: [
    {
      scheme: "FR_SIRET",
      value: "55208131766522",
      display: "552 081 317 66522",
      issuingCountry: "FR",
    },
  ],
  taxRegistrations: [],
};

const CURRENT_BR_SELLER: CurrentBillingPartySnapshot = {
  ...LEGACY_BR_SELLER,
  version: BILLING_PARTY_SNAPSHOT_VERSION,
  legalName: "Laboratório Metrológico Pampa Ltda",
  tradeName: null,
};

const CURRENT_BR_BUYER: CurrentBillingPartySnapshot = {
  ...LEGACY_BR_BUYER,
  version: BILLING_PARTY_SNAPSHOT_VERSION,
  legalName: "Coxilha Branca Indústria de Alimentos Ltda",
  tradeName: "Coxilha Branca",
};

const CURRENT_FR_SELLER: CurrentBillingPartySnapshot = {
  ...LEGACY_FR_SELLER,
  version: BILLING_PARTY_SNAPSHOT_VERSION,
  legalName: "Métrologie Exemple SAS",
  tradeName: null,
};

const CURRENT_FR_BUYER: CurrentBillingPartySnapshot = {
  ...LEGACY_FR_BUYER,
  version: BILLING_PARTY_SNAPSHOT_VERSION,
  legalName: "Aéro Composants SA",
  tradeName: "Aéro Composants",
};

function brazilian(
  seller: BillingPartySnapshot,
  buyer: BillingPartySnapshot,
): BillingDocumentPrintInput {
  return {
    status: "ISSUED",
    documentNumber: "FAT-2026-0042",
    issueDate: "2026-12-10",
    dueDate: "2027-01-09",
    currency: "BRL",
    seller,
    buyer,
    printedIdentifiers: {
      seller: [{ label: "CNPJ", display: "11.222.333/0001-81" }],
      buyer: [{ label: "CNPJ", display: "45.997.418/0001-53" }],
    },
    items: [
      {
        description: "Calibração de balança 30 kg",
        quantity: 2,
        unitPriceCents: 18_000,
        totalCents: 36_000,
        taxes: [],
      },
    ],
    subtotalCents: 36_000,
    discountCents: 0,
    taxCents: 0,
    totalCents: 36_000,
    taxSummary: [],
    taxCurrency: null,
    taxCurrencyRate: null,
    taxCurrencyRateSource: null,
    taxCurrencyTaxCents: null,
    legalMentions: [],
    notes: null,
  };
}

function french(
  seller: BillingPartySnapshot,
  buyer: BillingPartySnapshot,
): BillingDocumentPrintInput {
  return {
    status: "ISSUED",
    documentNumber: "F-2026-0107",
    issueDate: "2026-12-10",
    dueDate: "2027-01-09",
    currency: "EUR",
    seller,
    buyer,
    printedIdentifiers: {
      seller: [
        { label: "SIREN", display: "732 829 320" },
        { label: "VAT", display: "FR 44 732829320" },
      ],
      buyer: [{ label: "SIRET", display: "552 081 317 66522" }],
    },
    items: [
      {
        description: "Étalonnage manomètre",
        quantity: 1,
        unitPriceCents: 50_000,
        totalCents: 50_000,
        taxes: [
          {
            taxType: "VAT",
            category: "standard",
            ratePercent: "20",
            jurisdiction: "FR",
          },
        ],
      },
    ],
    subtotalCents: 50_000,
    discountCents: 0,
    taxCents: 10_000,
    totalCents: 60_000,
    taxSummary: [
      {
        taxType: "VAT",
        category: "standard",
        ratePercent: "20",
        jurisdiction: "FR",
        baseCents: 50_000,
        taxCents: 10_000,
      },
    ],
    taxCurrency: null,
    taxCurrencyRate: null,
    taxCurrencyRateSource: null,
    taxCurrencyTaxCents: null,
    legalMentions: [
      {
        key: "fr_operation_category",
        text: "Catégorie de l'opération : prestation de services",
      },
    ],
    notes: null,
  };
}

describe("billing document golden HTML", () => {
  it("renders a Brazilian document issued before snapshot version 2 byte for byte as it did", async () => {
    await matchesGolden(
      "legacy-br-statement",
      renderBillingDocumentHtml(brazilian(LEGACY_BR_SELLER, LEGACY_BR_BUYER)),
    );
  });

  it("renders a French invoice issued before snapshot version 2 byte for byte as it did", async () => {
    await matchesGolden(
      "legacy-fr-invoice",
      renderBillingDocumentHtml(french(LEGACY_FR_SELLER, LEGACY_FR_BUYER)),
    );
  });

  it("prints the legal name of a version 2 Brazilian buyer and leaves its trade name off", async () => {
    const html = renderBillingDocumentHtml(
      brazilian(CURRENT_BR_SELLER, CURRENT_BR_BUYER),
    );
    await matchesGolden("current-br-statement", html);
    expect(html).toContain(
      '<div class="party-name">Coxilha Branca Indústria de Alimentos Ltda</div>',
    );
    expect(html).not.toContain('<div class="party-name">Coxilha Branca</div>');
  });

  it("prints the legal name of a version 2 French buyer and leaves its trade name off", async () => {
    const html = renderBillingDocumentHtml(
      french(CURRENT_FR_SELLER, CURRENT_FR_BUYER),
    );
    await matchesGolden("current-fr-invoice", html);
    expect(html).toContain('<div class="party-name">Aéro Composants SA</div>');
    expect(html).not.toContain('<div class="party-name">Aéro Composants</div>');
  });

  it("prints the same page for the same parties whichever snapshot version froze them", () => {
    expect(
      renderBillingDocumentHtml(brazilian(CURRENT_BR_SELLER, CURRENT_BR_BUYER)),
    ).toBe(
      renderBillingDocumentHtml(brazilian(LEGACY_BR_SELLER, LEGACY_BR_BUYER)),
    );
    expect(
      renderBillingDocumentHtml(french(CURRENT_FR_SELLER, CURRENT_FR_BUYER)),
    ).toBe(
      renderBillingDocumentHtml(french(LEGACY_FR_SELLER, LEGACY_FR_BUYER)),
    );
  });

  it("prints a version 2 party under its legal name, not its display name", () => {
    const html = renderBillingDocumentHtml(
      french(CURRENT_FR_SELLER, {
        ...CURRENT_FR_BUYER,
        name: "Aéro Composants (Toulouse)",
      }),
    );
    expect(html).toContain('<div class="party-name">Aéro Composants SA</div>');
    expect(html).not.toContain("Aéro Composants (Toulouse)");
  });
});
