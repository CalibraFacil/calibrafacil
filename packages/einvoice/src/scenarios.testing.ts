import {
  BILLING_PARTY_SNAPSHOT_VERSION,
  computeBillingTotals,
  documentLegalMentions,
  planCreditNote,
  type CreditRequest,
  type BillingPartyIdentifierSnapshot,
  type BillingPartySnapshot,
  type PartyKind,
  type TaxLineSpec,
} from "@calibra-facil/shared/tax";
import type { EInvoiceFormat } from "./formats.js";
import type { EInvoiceKind } from "./model.js";
import type { EInvoiceSource } from "./source.js";

type PartyInput = {
  name: string;
  legalName?: string;
  kind?: PartyKind;
  country: string;
  street: string;
  number: string;
  city: string;
  postalCode: string;
  identifiers: Array<[string, string]>;
};

function identifier(
  scheme: string,
  value: string,
  country: string,
): BillingPartyIdentifierSnapshot {
  return {
    scheme,
    value,
    display: value,
    issuingCountry: scheme === "EU_VAT" ? value.slice(0, 2) : country,
  };
}

function party(input: PartyInput): BillingPartySnapshot {
  return {
    version: BILLING_PARTY_SNAPSHOT_VERSION,
    name: input.legalName ?? input.name,
    legalName: input.legalName ?? input.name,
    tradeName: input.legalName ? input.name : null,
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
    identifiers: input.identifiers.map(([scheme, value]) =>
      identifier(scheme, value, input.country),
    ),
    taxRegistrations: [],
  };
}

const LABS = {
  DE: party({
    name: "Kalibrierlabor Muster",
    legalName: "Kalibrierlabor Muster GmbH",
    country: "DE",
    street: "Messweg",
    number: "12",
    city: "Berlin",
    postalCode: "10115",
    identifiers: [
      ["EU_VAT", "DE811907980"],
      ["DE_STNR", "2181508150"],
      ["DE_HR", "HRB 123456 B"],
    ],
  }),
  FR: party({
    name: "Métrologie Exemple",
    legalName: "Métrologie Exemple SAS",
    country: "FR",
    street: "rue des Étalons",
    number: "8",
    city: "Lyon",
    postalCode: "69002",
    identifiers: [
      ["FR_SIREN", "732829320"],
      ["FR_SIRET", "73282932000074"],
      ["EU_VAT", "FR44732829320"],
    ],
  }),
  BE: party({
    name: "Kalibratie Voorbeeld",
    legalName: "Kalibratie Voorbeeld BV",
    country: "BE",
    street: "Meetstraat",
    number: "4",
    city: "Gent",
    postalCode: "9000",
    identifiers: [
      ["BE_KBO", "0403170701"],
      ["EU_VAT", "BE0403170701"],
    ],
  }),
  NL: party({
    name: "IJklab Voorbeeld",
    legalName: "IJklab Voorbeeld B.V.",
    country: "NL",
    street: "Meetlaan",
    number: "21",
    city: "Utrecht",
    postalCode: "3511 AB",
    identifiers: [
      ["NL_KVK", "33014286"],
      ["EU_VAT", "NL004495445B01"],
    ],
  }),
  GB: party({
    name: "Example Calibration",
    legalName: "Example Calibration Ltd",
    country: "GB",
    street: "Gauge Street",
    number: "10",
    city: "Sheffield",
    postalCode: "S1 2AB",
    identifiers: [
      ["GB_VAT", "980780684"],
      ["GB_CRN", "00445790"],
    ],
  }),
} as const;

const CUSTOMERS = {
  DE: party({
    name: "Präzisionswerk Nord",
    legalName: "Präzisionswerk Nord AG",
    country: "DE",
    street: "Industriestraße",
    number: "7",
    city: "Hamburg",
    postalCode: "20095",
    identifiers: [["EU_VAT", "DE136695976"]],
  }),
  DE_PUBLIC: party({
    name: "Landesamt für Messwesen",
    kind: "public_body",
    country: "DE",
    street: "Amtsplatz",
    number: "1",
    city: "Potsdam",
    postalCode: "14467",
    identifiers: [],
  }),
  FR: party({
    name: "Aéro Composants",
    legalName: "Aéro Composants SA",
    country: "FR",
    street: "avenue de l'Industrie",
    number: "15",
    city: "Toulouse",
    postalCode: "31000",
    identifiers: [
      ["FR_SIREN", "552100554"],
      ["FR_SIRET", "55210055400013"],
      ["EU_VAT", "FR96552100554"],
    ],
  }),
  BE: party({
    name: "Pharma Voorbeeld",
    legalName: "Pharma Voorbeeld NV",
    country: "BE",
    street: "Laboratoriumstraat",
    number: "30",
    city: "Antwerpen",
    postalCode: "2000",
    identifiers: [
      ["BE_KBO", "0202239951"],
      ["EU_VAT", "BE0202239951"],
    ],
  }),
  NL: party({
    name: "Voedingsbedrijf Voorbeeld",
    legalName: "Voedingsbedrijf Voorbeeld B.V.",
    country: "NL",
    street: "Fabrieksweg",
    number: "3",
    city: "Eindhoven",
    postalCode: "5611 AA",
    identifiers: [
      ["NL_KVK", "12345678"],
      ["EU_VAT", "NL123456782B01"],
    ],
  }),
  AT: party({
    name: "Messtechnik Alpen",
    legalName: "Messtechnik Alpen GmbH",
    country: "AT",
    street: "Bahnhofstraße",
    number: "2",
    city: "Graz",
    postalCode: "8020",
    identifiers: [["EU_VAT", "ATU13585627"]],
  }),
  US: party({
    name: "Acme Instruments",
    legalName: "Acme Instruments Inc.",
    country: "US",
    street: "Main Street",
    number: "100",
    city: "Austin",
    postalCode: "78701",
    identifiers: [],
  }),
  GB: party({
    name: "Northern Engineering",
    legalName: "Northern Engineering Ltd",
    country: "GB",
    street: "Mill Lane",
    number: "5",
    city: "Leeds",
    postalCode: "LS1 4AP",
    identifiers: [["GB_VAT", "123456782"]],
  }),
} as const;

const CONTACTS = {
  DE: {
    name: "Anna Schmidt",
    phone: "+49 30 1234567",
    email: "rechnung@kalibrierlabor.example",
  },
  FR: {
    name: "Claire Martin",
    phone: "+33 4 78 00 00 00",
    email: "factures@metrologie.example",
  },
  BE: {
    name: "Pieter Peeters",
    phone: "+32 9 123 45 67",
    email: "facturen@kalibratie.example",
  },
  NL: {
    name: "Sanne de Vries",
    phone: "+31 30 123 4567",
    email: "facturen@ijklab.example",
  },
  GB: {
    name: "James Taylor",
    phone: "+44 114 496 0000",
    email: "accounts@calibration.example",
  },
} as const;

const BANK = {
  DE: {
    iban: "DE89 3704 0044 0532 0130 00",
    bic: "COBADEFFXXX",
    accountName: "Kalibrierlabor Muster GmbH",
  },
  FR: {
    iban: "FR14 2004 1010 0505 0001 3M02 606",
    bic: "PSSTFRPPLYO",
    accountName: "Métrologie Exemple SAS",
  },
  BE: {
    iban: "BE68 5390 0754 7034",
    bic: "TRIOBEBB",
    accountName: "Kalibratie Voorbeeld BV",
  },
  NL: {
    iban: "NL91 ABNA 0417 1643 00",
    bic: "ABNANL2A",
    accountName: "IJklab Voorbeeld B.V.",
  },
  GB: {
    iban: "GB29 NWBK 6016 1331 9268 19",
    bic: "NWBKGB2L",
    accountName: "Example Calibration Ltd",
  },
} as const;

type ItemInput = {
  description: string;
  quantity: number;
  unitPriceCents: number;
};

function tax(
  category: TaxLineSpec["category"],
  ratePercent: string,
  jurisdiction: string,
): TaxLineSpec {
  const code =
    category === "reverse_charge"
      ? "VATEX-EU-AE"
      : category === "outside_scope"
        ? "VATEX-EU-O"
        : null;
  return {
    taxType: "VAT",
    category,
    ratePercent,
    jurisdiction,
    exemptionReasonCode: code,
    exemptionText: null,
  };
}

function source(input: {
  kind?: EInvoiceKind;
  number: string;
  lab: BillingPartySnapshot;
  contact: { name: string; phone: string; email: string };
  bank: { iban: string; bic: string; accountName: string } | null;
  customer: BillingPartySnapshot;
  currency: string;
  items: ItemInput[];
  discountCents?: number;
  taxLine: TaxLineSpec;
  buyerReference?: string | null;
  purchaseOrderReference?: string | null;
  precedingInvoice?: { number: string; issueDate: string } | null;
  taxCurrency?: { currency: string; taxCents: number } | null;
  buyerEmail?: string;
}): EInvoiceSource {
  const totals = computeBillingTotals({
    items: input.items.map((item) => ({
      amountCents: item.quantity * item.unitPriceCents,
      taxes: [input.taxLine],
    })),
    discountCents: input.discountCents ?? 0,
  });
  const mentions = documentLegalMentions({
    sellerCountry: input.lab.country,
    categories: [input.taxLine.category],
    exemptionTexts: [],
    overrides: {},
  });
  return {
    kind: input.kind ?? "invoice",
    number: input.number,
    issueDate: "2026-12-14",
    dueDate: "2027-01-13",
    deliveryDate: "2026-12-10",
    currency: input.currency,
    buyerReference: input.buyerReference ?? null,
    purchaseOrderReference: input.purchaseOrderReference ?? null,
    precedingInvoice: input.precedingInvoice ?? null,
    seller: input.lab,
    buyer: input.customer,
    sellerContact: input.contact,
    buyerContact: input.buyerEmail
      ? { name: null, phone: null, email: input.buyerEmail }
      : null,
    sellerEndpoint: null,
    buyerEndpoint: null,
    bankAccount: input.bank,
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
    legalMentions: mentions,
    notes: null,
  };
}

const CALIBRATIONS: ItemInput[] = [
  {
    description: "Calibration of a digital caliper 0–150 mm",
    quantity: 3,
    unitPriceCents: 4_850,
  },
  {
    description: "Calibration of a pressure gauge 0–10 bar",
    quantity: 1,
    unitPriceCents: 12_900,
  },
  { description: "On-site visit", quantity: 1, unitPriceCents: 7_500 },
];

export type Scenario = {
  name: string;
  formats: readonly EInvoiceFormat[];
  source: EInvoiceSource;
};

const BASE_SCENARIOS: readonly Scenario[] = [
  {
    name: "de-domestic",
    formats: ["xrechnung-ubl", "xrechnung-cii", "factur-x", "peppol-bis"],
    source: source({
      number: "RE-2026-0142",
      lab: LABS.DE,
      contact: CONTACTS.DE,
      bank: BANK.DE,
      customer: CUSTOMERS.DE,
      currency: "EUR",
      items: CALIBRATIONS,
      discountCents: 1_000,
      taxLine: tax("standard", "19", "DE"),
      buyerReference: "4500012345",
      purchaseOrderReference: "4500012345",
    }),
  },
  {
    name: "de-public-body",
    formats: ["xrechnung-ubl", "xrechnung-cii"],
    source: source({
      number: "RE-2026-0143",
      lab: LABS.DE,
      contact: CONTACTS.DE,
      bank: BANK.DE,
      customer: CUSTOMERS.DE_PUBLIC,
      currency: "EUR",
      items: CALIBRATIONS.slice(0, 2),
      taxLine: tax("standard", "19", "DE"),
      buyerReference: "991-33333TEST-33",
    }),
  },
  {
    name: "fr-domestic",
    formats: ["factur-x", "en16931-cii", "en16931-ubl"],
    source: source({
      number: "F-2026-0318",
      lab: LABS.FR,
      contact: CONTACTS.FR,
      bank: BANK.FR,
      customer: CUSTOMERS.FR,
      currency: "EUR",
      items: CALIBRATIONS,
      discountCents: 2_500,
      taxLine: tax("standard", "20", "FR"),
      purchaseOrderReference: "CMD-88231",
    }),
  },
  {
    name: "be-domestic",
    formats: ["peppol-bis"],
    source: source({
      number: "2026/0091",
      lab: LABS.BE,
      contact: CONTACTS.BE,
      bank: BANK.BE,
      customer: CUSTOMERS.BE,
      currency: "EUR",
      items: CALIBRATIONS,
      taxLine: tax("standard", "21", "BE"),
      buyerReference: "PO-77120",
    }),
  },
  {
    name: "nl-domestic",
    formats: ["peppol-bis"],
    source: source({
      number: "INV-2026-0057",
      lab: LABS.NL,
      contact: CONTACTS.NL,
      bank: BANK.NL,
      customer: CUSTOMERS.NL,
      currency: "EUR",
      items: CALIBRATIONS,
      discountCents: 333,
      taxLine: tax("standard", "21", "NL"),
      purchaseOrderReference: "IO-5521",
    }),
  },
  {
    name: "be-de-reverse-charge",
    formats: ["peppol-bis"],
    source: source({
      number: "2026/0092",
      lab: LABS.BE,
      contact: CONTACTS.BE,
      bank: BANK.BE,
      customer: CUSTOMERS.DE,
      currency: "EUR",
      items: CALIBRATIONS,
      taxLine: tax("reverse_charge", "0", "DE"),
      buyerReference: "4500099881",
    }),
  },
  {
    name: "de-at-reverse-charge",
    formats: ["xrechnung-cii", "factur-x"],
    source: source({
      number: "RE-2026-0144",
      lab: LABS.DE,
      contact: CONTACTS.DE,
      bank: BANK.DE,
      customer: CUSTOMERS.AT,
      currency: "EUR",
      items: CALIBRATIONS.slice(1),
      taxLine: tax("reverse_charge", "0", "AT"),
      buyerReference: "AT-7781",
    }),
  },
  {
    name: "de-us-outside-scope",
    formats: ["xrechnung-ubl", "xrechnung-cii", "factur-x"],
    source: source({
      number: "RE-2026-0145",
      lab: LABS.DE,
      contact: CONTACTS.DE,
      bank: BANK.DE,
      customer: CUSTOMERS.US,
      currency: "EUR",
      items: CALIBRATIONS.slice(0, 1),
      taxLine: tax("outside_scope", "0", "US"),
      buyerReference: "PO 2026-118",
      buyerEmail: "ap@acme-instruments.example",
    }),
  },
  {
    name: "gb-domestic",
    formats: ["peppol-bis"],
    source: source({
      number: "INV-10442",
      lab: LABS.GB,
      contact: CONTACTS.GB,
      bank: BANK.GB,
      customer: CUSTOMERS.GB,
      currency: "GBP",
      items: CALIBRATIONS,
      taxLine: tax("standard", "20", "GB"),
      purchaseOrderReference: "NE-PO-4411",
    }),
  },
  {
    name: "gb-eur-with-gbp-vat",
    formats: ["peppol-bis"],
    source: source({
      number: "INV-10443",
      lab: LABS.GB,
      contact: CONTACTS.GB,
      bank: BANK.GB,
      customer: CUSTOMERS.GB,
      currency: "EUR",
      items: CALIBRATIONS.slice(0, 2),
      taxLine: tax("standard", "20", "GB"),
      purchaseOrderReference: "NE-PO-4412",
      taxCurrency: { currency: "GBP", taxCents: 4_633 },
    }),
  },
  {
    name: "be-credit-note",
    formats: ["peppol-bis"],
    source: source({
      kind: "credit_note",
      number: "CN-2026/0007",
      lab: LABS.BE,
      contact: CONTACTS.BE,
      bank: BANK.BE,
      customer: CUSTOMERS.BE,
      currency: "EUR",
      items: CALIBRATIONS.slice(2),
      taxLine: tax("standard", "21", "BE"),
      buyerReference: "PO-77120",
      precedingInvoice: { number: "2026/0091", issueDate: "2026-12-14" },
    }),
  },
  {
    name: "de-credit-note",
    formats: ["xrechnung-ubl", "xrechnung-cii"],
    source: source({
      kind: "credit_note",
      number: "GS-2026-0003",
      lab: LABS.DE,
      contact: CONTACTS.DE,
      bank: BANK.DE,
      customer: CUSTOMERS.DE,
      currency: "EUR",
      items: CALIBRATIONS.slice(2),
      taxLine: tax("standard", "19", "DE"),
      buyerReference: "4500012345",
      precedingInvoice: { number: "RE-2026-0142", issueDate: "2026-12-14" },
    }),
  },
];

function baseSource(name: string): EInvoiceSource {
  const found = BASE_SCENARIOS.find((entry) => entry.name === name);
  if (!found) throw new Error(`Unknown scenario ${name}`);
  return found.source;
}

function creditNoteOf(
  invoiceName: string,
  input: { number: string; request: CreditRequest; reason: string },
): EInvoiceSource {
  const invoice = baseSource(invoiceName);
  const items = invoice.items.map((item, index) => ({
    id: index + 1,
    description: item.description,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    totalCents: item.totalCents,
    taxes: item.taxes.map((tax) => ({ ...tax, jurisdiction: null })),
  }));
  const taxCents = items.reduce(
    (total, item) =>
      total + item.taxes.reduce((sum, tax) => sum + tax.taxCents, 0),
    0,
  );
  const subtotalCents = items.reduce(
    (total, item) => total + item.totalCents,
    0,
  );
  const plan = planCreditNote(
    {
      subtotalCents,
      discountCents: invoice.discountCents,
      taxCents,
      totalCents: invoice.totalCents,
      items,
    },
    [],
    input.request,
  );
  return {
    ...invoice,
    kind: "credit_note",
    number: input.number,
    precedingInvoice: { number: invoice.number, issueDate: invoice.issueDate },
    dueDate: invoice.issueDate,
    items: plan.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalCents: item.totalCents,
      taxes: item.taxes,
    })),
    discountCents: plan.discountCents,
    totalCents: plan.totalCents,
    notes: input.reason,
  };
}

const CREDIT_NOTE_SCENARIOS: readonly Scenario[] = [
  {
    name: "fr-credit-note-partial",
    formats: ["factur-x", "en16931-cii", "en16931-ubl"],
    source: creditNoteOf("fr-domestic", {
      number: "AV-2026-0001",
      request: {
        scope: "partial",
        lines: [
          { itemId: 1, quantity: 1 },
          { itemId: 3, amountCents: 2_000 },
        ],
      },
      reason: "Un pied à coulisse facturé en trop et remise sur le déplacement",
    }),
  },
  {
    name: "fr-credit-note-full",
    formats: ["factur-x", "en16931-ubl"],
    source: creditNoteOf("fr-domestic", {
      number: "AV-2026-0002",
      request: { scope: "full" },
      reason: "Facture émise en double",
    }),
  },
  {
    name: "de-at-reverse-charge-credit-note",
    formats: ["xrechnung-cii", "xrechnung-ubl", "factur-x"],
    source: creditNoteOf("de-at-reverse-charge", {
      number: "RK-2026-0001",
      request: { scope: "full" },
      reason: "Leistung nicht erbracht",
    }),
  },
  {
    name: "gb-credit-note-partial",
    formats: ["peppol-bis"],
    source: creditNoteOf("gb-domestic", {
      number: "CN-2026-0001",
      request: { scope: "partial", lines: [{ itemId: 2, quantity: 1 }] },
      reason: "Pressure gauge returned uncalibrated",
    }),
  },
];

export const SCENARIOS: readonly Scenario[] = [
  ...BASE_SCENARIOS,
  ...CREDIT_NOTE_SCENARIOS,
];

export function scenario(name: string): Scenario {
  const found = SCENARIOS.find((entry) => entry.name === name);
  if (!found) throw new Error(`Unknown scenario ${name}`);
  return found;
}
