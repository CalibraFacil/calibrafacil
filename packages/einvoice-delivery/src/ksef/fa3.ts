import type {
  EInvoiceSource,
  EInvoiceSourceTax,
} from "@calibra-facil/einvoice";
import {
  amount,
  el,
  leaf,
  serializeXml,
  type XmlNode,
} from "@calibra-facil/einvoice/xml";
import type {
  BillingPartyAddressSnapshot,
  BillingPartySnapshot,
} from "@calibra-facil/shared/tax";

const FA3_NAMESPACE = "http://crd.gov.pl/wzor/2025/06/25/13775/";
export const FA3_FORM_CODE = {
  systemCode: "FA (3)",
  schemaVersion: "1-0E",
  value: "FA",
} as const;

const EU_PREFIXES = [
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "EL",
  "ES",
  "FI",
  "FR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
  "XI",
] as const;

export type Fa3Correction = {
  originalNumber: string;
  originalIssueDate: string;
  originalKsefNumber: string | null;
  reason: string | null;
};

export type Fa3Input = {
  source: EInvoiceSource;
  createdAt: Date;
  systemName: string;
  correction: Fa3Correction | null;
};

export type Fa3Problem =
  | "seller_nip_missing"
  | "seller_not_polish"
  | "unsupported_rate"
  | "foreign_currency_tax_missing"
  | "original_missing"
  | "no_lines";

export type Fa3Result =
  | { ok: true; xml: string; sellerNip: string }
  | { ok: false; problems: Fa3Problem[] };

type RateCode =
  | "23"
  | "22"
  | "8"
  | "7"
  | "5"
  | "0 KR"
  | "zw"
  | "np I"
  | "np II";

type Group = {
  code: RateCode;
  baseCents: number;
  taxCents: number;
  exemptionText: string | null;
};

const STANDARD_FIELDS: Readonly<Record<string, readonly [string, string]>> = {
  "23": ["P_13_1", "P_14_1"],
  "22": ["P_13_1", "P_14_1"],
  "8": ["P_13_2", "P_14_2"],
  "7": ["P_13_2", "P_14_2"],
  "5": ["P_13_3", "P_14_3"],
};

const ZERO_FIELDS: Readonly<Record<string, string>> = {
  "0 KR": "P_13_6_1",
  zw: "P_13_7",
  "np I": "P_13_8",
  "np II": "P_13_9",
};

function identifier(
  party: BillingPartySnapshot,
  scheme: string,
): string | null {
  const found = party.identifiers.find(
    (entry) => entry.scheme === scheme && entry.value.trim() !== "",
  );
  return found ? found.value.replace(/[^0-9A-Za-z]/g, "").toUpperCase() : null;
}

function digits(value: string | null): string | null {
  if (!value) return null;
  const only = value.replace(/^PL/i, "").replace(/\D/g, "");
  return only.length === 10 ? only : null;
}

function nipOf(party: BillingPartySnapshot): string | null {
  const nip = digits(identifier(party, "PL_NIP"));
  if (nip) return nip;
  const vat = identifier(party, "EU_VAT");
  return vat?.startsWith("PL") ? digits(vat) : null;
}

function rateCode(tax: EInvoiceSourceTax): RateCode | null {
  switch (tax.category) {
    case "standard": {
      const rate = String(Number(tax.ratePercent));
      return rate === "23" ||
        rate === "22" ||
        rate === "8" ||
        rate === "7" ||
        rate === "5"
        ? rate
        : null;
    }
    case "zero_rated":
      return "0 KR";
    case "exempt":
      return "zw";
    case "reverse_charge":
      return "np II";
    case "outside_scope":
      return "np I";
  }
}

function addressLines(
  address: BillingPartyAddressSnapshot,
): { line1: string; line2: string | null } | null {
  const street = [address.street, address.number]
    .filter((part) => part && part.trim())
    .join(" ");
  const first = [street, address.complement]
    .filter((part) => part && part.trim())
    .join(" lok. ");
  const second = [address.postalCode, address.city ?? address.locality]
    .filter((part) => part && part.trim())
    .join(" ");
  if (!first && !second) return null;
  return first
    ? { line1: first, line2: second || null }
    : { line1: second, line2: null };
}

function adres(name: string, party: BillingPartySnapshot, country: string) {
  const lines = addressLines(party.address);
  if (!lines) return null;
  return el(
    name,
    null,
    leaf("KodKraju", country),
    leaf("AdresL1", lines.line1.slice(0, 512)),
    leaf("AdresL2", lines.line2?.slice(0, 512)),
  );
}

function partyName(party: BillingPartySnapshot): string {
  return (party.legalName ?? party.name).slice(0, 512);
}

function buyerIdentification(buyer: BillingPartySnapshot): XmlNode[] {
  const country = (buyer.country ?? "PL").toUpperCase();
  const nip = nipOf(buyer);
  if (country === "PL" && nip) {
    return [leaf("NIP", nip)].filter((node) => node !== null);
  }
  const vat = identifier(buyer, "EU_VAT");
  const prefix = vat?.slice(0, 2) ?? "";
  if (vat && EU_PREFIXES.some((entry) => entry === prefix) && prefix !== "PL") {
    return [leaf("KodUE", prefix), leaf("NrVatUE", vat.slice(2))].filter(
      (node) => node !== null,
    );
  }
  const other = buyer.identifiers.find((entry) => entry.value.trim() !== "");
  if (other && country !== "PL") {
    return [
      leaf("KodKraju", other.issuingCountry ?? country),
      leaf("NrID", other.value.trim().slice(0, 50)),
    ].filter((node) => node !== null);
  }
  return [leaf("BrakID", "1")].filter((node) => node !== null);
}

function quantity(value: number): string {
  const fixed = value.toFixed(6).replace(/\.?0+$/, "");
  return fixed === "-0" ? "0" : fixed;
}

function unitPrice(cents: number): string {
  return amount(cents);
}

function signed(cents: number, negate: boolean): number {
  return negate ? -cents : cents;
}

function groupsOf(source: EInvoiceSource): Group[] | null {
  const groups: Group[] = [];
  for (const item of source.items) {
    for (const tax of item.taxes) {
      const code = rateCode(tax);
      if (!code) return null;
      const existing = groups.find((group) => group.code === code);
      if (existing) {
        existing.baseCents += tax.baseCents;
        existing.taxCents += tax.taxCents;
        existing.exemptionText ??= tax.exemptionText;
      } else {
        groups.push({
          code,
          baseCents: tax.baseCents,
          taxCents: tax.taxCents,
          exemptionText: tax.exemptionText,
        });
      }
    }
  }
  return groups;
}

function totals(
  groups: readonly Group[],
  source: EInvoiceSource,
  negate: boolean,
): XmlNode[] {
  const nodes: (XmlNode | null)[] = [];
  const foreign = source.currency !== "PLN";
  const standard = new Map<string, { base: number; tax: number }>();
  for (const group of groups) {
    const fields = STANDARD_FIELDS[group.code];
    if (!fields) continue;
    const current = standard.get(fields[0]) ?? { base: 0, tax: 0 };
    current.base += group.baseCents;
    current.tax += group.taxCents;
    standard.set(fields[0], current);
  }
  for (const [baseField, taxField] of [
    ["P_13_1", "P_14_1"],
    ["P_13_2", "P_14_2"],
    ["P_13_3", "P_14_3"],
  ] as const) {
    const sum = standard.get(baseField);
    if (!sum) continue;
    nodes.push(leaf(baseField, amount(signed(sum.base, negate))));
    nodes.push(leaf(taxField, amount(signed(sum.tax, negate))));
    if (foreign && source.taxCurrency === "PLN") {
      nodes.push(
        leaf(
          `${taxField}W`,
          amount(signed(source.taxCurrencyTaxCents ?? 0, negate)),
        ),
      );
    }
  }
  for (const code of ["0 KR", "zw", "np I", "np II"] as const) {
    const field = ZERO_FIELDS[code];
    const sum = groups
      .filter((group) => group.code === code)
      .reduce((total, group) => total + group.baseCents, 0);
    if (field && groups.some((group) => group.code === code)) {
      nodes.push(leaf(field, amount(signed(sum, negate))));
    }
  }
  nodes.push(leaf("P_15", amount(signed(source.totalCents, negate))));
  return nodes.filter((node) => node !== null);
}

function adnotacje(groups: readonly Group[]): XmlNode {
  const exempt = groups.find((group) => group.code === "zw");
  const reverseCharge = groups.some((group) => group.code === "np II");
  return el(
    "Adnotacje",
    null,
    leaf("P_16", "2"),
    leaf("P_17", "2"),
    leaf("P_18", reverseCharge ? "1" : "2"),
    leaf("P_18A", "2"),
    exempt
      ? el(
          "Zwolnienie",
          null,
          leaf("P_19", "1"),
          leaf(
            "P_19A",
            (exempt.exemptionText ?? "Zwolnienie od podatku").slice(0, 256),
          ),
        )
      : el("Zwolnienie", null, leaf("P_19N", "1")),
    el("NoweSrodkiTransportu", null, leaf("P_22N", "1")),
    leaf("P_23", "2"),
    el("PMarzy", null, leaf("P_PMarzyN", "1")),
  );
}

function invoiceLines(source: EInvoiceSource, negate: boolean): XmlNode[] {
  return source.items.map((item, index) => {
    const tax = item.taxes[0];
    const code = tax ? rateCode(tax) : null;
    const net = item.taxes.reduce((sum, entry) => sum + entry.baseCents, 0);
    const discount = item.totalCents - net;
    return el(
      "FaWiersz",
      null,
      leaf("NrWierszaFa", String(index + 1)),
      leaf("P_7", item.description.slice(0, 512) || "-"),
      leaf("P_8A", "usł."),
      leaf("P_8B", quantity(signed(1, negate) * item.quantity)),
      leaf("P_9A", unitPrice(item.unitPriceCents)),
      discount > 0 ? leaf("P_10", amount(discount)) : null,
      leaf("P_11", amount(signed(net, negate))),
      code ? leaf("P_12", code) : null,
    );
  });
}

function platnosc(source: EInvoiceSource): XmlNode | null {
  const due = source.dueDate
    ? el("TerminPlatnosci", null, leaf("Termin", source.dueDate.slice(0, 10)))
    : null;
  const bank = source.bankAccount;
  if (!due && !bank) return null;
  return el(
    "Platnosc",
    null,
    due,
    bank ? leaf("FormaPlatnosci", "6") : null,
    bank
      ? el(
          "RachunekBankowy",
          null,
          leaf("NrRB", bank.iban.replace(/\s/g, "")),
          leaf("SWIFT", bank.bic?.replace(/\s/g, "") || null),
        )
      : null,
  );
}

function stopka(source: EInvoiceSource): XmlNode | null {
  const texts = source.legalMentions
    .map((mention) => mention.text.trim())
    .filter((text) => text !== "")
    .slice(0, 3);
  const krs = identifier(source.seller, "PL_KRS");
  const regon = identifier(source.seller, "PL_REGON");
  if (texts.length === 0 && !krs && !regon) return null;
  return el(
    "Stopka",
    null,
    texts.map((text) =>
      el("Informacje", null, leaf("StopkaFaktury", text.slice(0, 3500))),
    ),
    krs || regon
      ? el(
          "Rejestry",
          null,
          leaf("KRS", krs?.padStart(10, "0")),
          leaf("REGON", regon),
        )
      : null,
  );
}

function correctionNodes(correction: Fa3Correction): XmlNode[] {
  return [
    leaf("PrzyczynaKorekty", correction.reason?.slice(0, 256)),
    leaf("TypKorekty", "2"),
    el(
      "DaneFaKorygowanej",
      null,
      leaf("DataWystFaKorygowanej", correction.originalIssueDate.slice(0, 10)),
      leaf("NrFaKorygowanej", correction.originalNumber),
      correction.originalKsefNumber
        ? [
            leaf("NrKSeF", "1"),
            leaf("NrKSeFFaKorygowanej", correction.originalKsefNumber),
          ]
        : leaf("NrKSeFN", "1"),
    ),
  ].filter((node) => node !== null);
}

function creationTimestamp(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}

export function buildFa3(input: Fa3Input): Fa3Result {
  const { source } = input;
  const problems: Fa3Problem[] = [];
  const sellerNip = nipOf(source.seller);
  if (!sellerNip) problems.push("seller_nip_missing");
  if ((source.seller.country ?? "PL").toUpperCase() !== "PL") {
    problems.push("seller_not_polish");
  }
  const groups = groupsOf(source);
  if (!groups) problems.push("unsupported_rate");
  if (source.items.length === 0) problems.push("no_lines");
  const taxedGroups = (groups ?? []).filter(
    (group) => STANDARD_FIELDS[group.code] !== undefined,
  );
  if (
    source.currency !== "PLN" &&
    taxedGroups.length > 0 &&
    (source.taxCurrency !== "PLN" ||
      source.taxCurrencyTaxCents === null ||
      taxedGroups.length > 1)
  ) {
    problems.push("foreign_currency_tax_missing");
  }
  const correction = source.kind === "credit_note" ? input.correction : null;
  if (source.kind === "credit_note" && !correction) {
    problems.push("original_missing");
  }
  if (problems.length > 0 || !sellerNip || !groups) {
    return { ok: false, problems };
  }
  const negate = source.kind === "credit_note";
  const root = el(
    "Faktura",
    { xmlns: FA3_NAMESPACE },
    el(
      "Naglowek",
      null,
      leaf("KodFormularza", FA3_FORM_CODE.value, {
        kodSystemowy: FA3_FORM_CODE.systemCode,
        wersjaSchemy: FA3_FORM_CODE.schemaVersion,
      }),
      leaf("WariantFormularza", "3"),
      leaf("DataWytworzeniaFa", creationTimestamp(input.createdAt)),
      leaf("SystemInfo", input.systemName),
    ),
    el(
      "Podmiot1",
      null,
      el(
        "DaneIdentyfikacyjne",
        null,
        leaf("NIP", sellerNip),
        leaf("Nazwa", partyName(source.seller)),
      ),
      adres("Adres", source.seller, "PL") ??
        el("Adres", null, leaf("KodKraju", "PL"), leaf("AdresL1", "-")),
    ),
    el(
      "Podmiot2",
      null,
      el(
        "DaneIdentyfikacyjne",
        null,
        buyerIdentification(source.buyer),
        leaf("Nazwa", partyName(source.buyer)),
      ),
      adres(
        "Adres",
        source.buyer,
        (source.buyer.country ?? "PL").toUpperCase(),
      ),
      leaf("JST", "2"),
      leaf("GV", "2"),
    ),
    el(
      "Fa",
      null,
      leaf("KodWaluty", source.currency),
      leaf("P_1", source.issueDate.slice(0, 10)),
      leaf("P_2", source.number),
      leaf("P_6", source.deliveryDate?.slice(0, 10)),
      totals(groups, source, negate),
      adnotacje(groups),
      leaf("RodzajFaktury", correction ? "KOR" : "VAT"),
      correction ? correctionNodes(correction) : null,
      invoiceLines(source, negate),
      platnosc(source),
    ),
    stopka(source),
  );
  return { ok: true, xml: serializeXml(root), sellerNip };
}
