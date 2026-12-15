import type { EInvoiceSource } from "@calibra-facil/einvoice";
import {
  BILLING_PARTY_SNAPSHOT_VERSION,
  computeBillingTotals,
  type BillingPartySnapshot,
  type TaxLineSpec,
} from "@calibra-facil/shared/tax";

type PartyInput = {
  name: string;
  country: string;
  street: string | null;
  number: string;
  city: string;
  postalCode: string;
  identifiers: Array<[string, string]>;
  kind?: "company" | "person";
};

function party(input: PartyInput): BillingPartySnapshot {
  return {
    version: BILLING_PARTY_SNAPSHOT_VERSION,
    name: input.name,
    legalName: input.name,
    tradeName: null,
    kind: input.kind ?? "company",
    country: input.country,
    address: {
      street: input.street,
      number: input.number,
      complement: null,
      locality: null,
      city: input.city,
      subdivision: null,
      postalCode: input.postalCode,
      country: input.country,
    },
    identifiers: input.identifiers.map(([scheme, value]) => ({
      scheme,
      value,
      display: value,
      issuingCountry: scheme === "EU_VAT" ? value.slice(0, 2) : input.country,
    })),
    taxRegistrations: [],
  };
}

export const PL_LAB = party({
  name: "Laboratorium Wzorcujące Przykład Sp. z o.o.",
  country: "PL",
  street: "ul. Przemysłowa",
  number: "15",
  city: "Kraków",
  postalCode: "30-701",
  identifiers: [
    ["PL_NIP", "2234567895"],
    ["PL_REGON", "123456785"],
    ["PL_KRS", "28860"],
  ],
});

export const PL_CUSTOMER = party({
  name: "Zakłady Pomiarowe Przykład S.A.",
  country: "PL",
  street: "al. Jerozolimskie",
  number: "100",
  city: "Warszawa",
  postalCode: "00-807",
  identifiers: [["PL_NIP", "5260250274"]],
});

export const DE_CUSTOMER = party({
  name: "Präzisionswerk Nord AG",
  country: "DE",
  street: "Industriestraße",
  number: "7",
  city: "Hamburg",
  postalCode: "20095",
  identifiers: [["EU_VAT", "DE811907980"]],
});

export const MX_LAB = party({
  name: "ESCUELA KEMPER URGATE",
  country: "MX",
  street: "Av. Paseo de la Reforma",
  number: "222",
  city: "Ciudad de México",
  postalCode: "42501",
  identifiers: [["MX_RFC", "EKU9003173C9"]],
});

export const MX_CUSTOMER = party({
  name: "UNIVERSIDAD ROBOTICA ESPAÑOLA",
  country: "MX",
  street: "Calle Norte",
  number: "10",
  city: "Monterrey",
  postalCode: "86991",
  identifiers: [["MX_RFC", "URE180429TM6"]],
});

type Item = { description: string; quantity: number; unitPriceCents: number };

export const CALIBRATIONS: Item[] = [
  {
    description: "Wzorcowanie suwmiarki cyfrowej 0–150 mm",
    quantity: 3,
    unitPriceCents: 4_850,
  },
  {
    description: "Wzorcowanie manometru 0–10 bar",
    quantity: 1,
    unitPriceCents: 12_900,
  },
];

export const MX_CALIBRATIONS: Item[] = [
  {
    description: "Calibración de vernier digital 0–150 mm",
    quantity: 3,
    unitPriceCents: 85_000,
  },
  {
    description: "Calibración de manómetro 0–10 bar",
    quantity: 1,
    unitPriceCents: 129_000,
  },
];

export function taxLine(
  category: TaxLineSpec["category"],
  ratePercent: string,
  taxType: TaxLineSpec["taxType"] = "VAT",
  exemptionText: string | null = null,
): TaxLineSpec {
  return {
    taxType,
    category,
    ratePercent,
    jurisdiction: null,
    exemptionReasonCode: null,
    exemptionText,
  };
}

export function billingSource(input: {
  kind?: "invoice" | "credit_note";
  number: string;
  seller: BillingPartySnapshot;
  buyer: BillingPartySnapshot;
  currency: string;
  items: Item[];
  tax: TaxLineSpec;
  discountCents?: number;
  precedingInvoice?: { number: string; issueDate: string } | null;
  taxCurrency?: { currency: string; taxCents: number } | null;
  bank?: boolean;
}): EInvoiceSource {
  const totals = computeBillingTotals({
    items: input.items.map((item) => ({
      amountCents: item.quantity * item.unitPriceCents,
      taxes: [input.tax],
    })),
    discountCents: input.discountCents ?? 0,
  });
  return {
    kind: input.kind ?? "invoice",
    number: input.number,
    issueDate: "2026-12-14",
    dueDate: "2027-01-13",
    deliveryDate: "2026-12-10",
    currency: input.currency,
    buyerReference: null,
    purchaseOrderReference: null,
    precedingInvoice: input.precedingInvoice ?? null,
    seller: input.seller,
    buyer: input.buyer,
    sellerContact: null,
    buyerContact: null,
    sellerEndpoint: null,
    buyerEndpoint: null,
    bankAccount: input.bank
      ? {
          iban: "PL61 1090 1014 0000 0712 1981 2874",
          bic: "WBKPPLPP",
          accountName: null,
        }
      : null,
    items: input.items.map((item, index) => {
      const computed = totals.items[index];
      return {
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        totalCents: item.quantity * item.unitPriceCents,
        taxes: (computed?.taxes ?? []).map((line) => ({
          taxType: line.taxType,
          category: line.category,
          ratePercent: line.ratePercent,
          baseCents: line.baseCents,
          taxCents: line.taxCents,
          exemptionReasonCode: line.exemptionReasonCode,
          exemptionText: line.exemptionText,
        })),
      };
    }),
    discountCents: totals.discountCents,
    totalCents: totals.totalCents,
    taxCurrency: input.taxCurrency?.currency ?? null,
    taxCurrencyTaxCents: input.taxCurrency?.taxCents ?? null,
    legalMentions: [],
    notes: null,
  };
}
export { testCsd, testEncryptionCertificate } from "./keys.testing";
