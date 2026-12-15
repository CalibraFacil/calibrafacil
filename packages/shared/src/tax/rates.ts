import type { TaxType } from "./types.js";

export type TaxSystem = "none" | "vat" | "ca" | "us" | "mx";

export type RateOption = {
  taxType: TaxType;
  ratePercent: string;
  label: string;
  region: string | null;
  source: string;
};

export type CountryTaxProfile = {
  system: TaxSystem;
  standard: RateOption | null;
  options: readonly RateOption[];
  taxCurrency: string | null;
  source: string;
};

export const EU_MEMBER_STATES = [
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
] as const;

export function isEuMemberState(country: string | null | undefined): boolean {
  const code = (country ?? "").trim().toUpperCase();
  return EU_MEMBER_STATES.some((member) => member === code);
}

function vat(
  ratePercent: string,
  source: string,
  region: string | null = null,
  label = `${ratePercent}%`,
): RateOption {
  return { taxType: "VAT", ratePercent, label, region, source };
}

function vatProfile(
  standard: RateOption,
  others: readonly RateOption[],
  source: string,
  taxCurrency: string | null = null,
): CountryTaxProfile {
  return {
    system: "vat",
    standard,
    options: [standard, ...others],
    taxCurrency,
    source,
  };
}

export const COUNTRY_TAX_PROFILES: Readonly<Record<string, CountryTaxProfile>> =
  {
    BR: {
      system: "none",
      standard: null,
      options: [],
      taxCurrency: null,
      source:
        "br.md §3: municipal ISS and IBS/CBS go on the NFS-e, not on the billing document",
    },
    FR: vatProfile(
      vat("20", "fr.md §3.2 (M)"),
      [
        vat(
          "8.5",
          "fr.md §3.2 (M)",
          "FR-DOM",
          "8.5% (Guadeloupe, Martinique, La Réunion)",
        ),
      ],
      "fr.md §3.1-§3.2",
    ),
    DE: vatProfile(vat("19", "de.md §3 (M)"), [], "de.md §3"),
    AT: vatProfile(vat("20", "at.md §3 (M)"), [], "at.md §3"),
    BE: vatProfile(vat("21", "be.md §3.3 (M)"), [], "be.md §3.2-§3.3", "EUR"),
    NL: vatProfile(vat("21", "nl.md §3 (M)"), [], "nl.md §3"),
    IT: vatProfile(vat("22", "it.md §3 (L)"), [], "it.md §3"),
    PT: vatProfile(
      vat("23", "pt.md §3 (L)"),
      [
        vat("22", "pt.md §3 (L)", "PT-30", "22% (Madeira)"),
        vat("16", "pt.md §3 (L)", "PT-20", "16% (Açores)"),
      ],
      "pt.md §3",
    ),
    ES: vatProfile(
      vat("21", "es.md §3: rate not stated; Spanish general rate (L, confirm)"),
      [],
      "es.md §3",
      "EUR",
    ),
    IE: vatProfile(
      vat("23", "ie.md §3 (H)"),
      [vat("13.5", "ie.md §3 (H)"), vat("9", "ie.md §3 (H)")],
      "ie.md §3",
      "EUR",
    ),
    PL: vatProfile(vat("23", "pl.md §3 (L, confirm)"), [], "pl.md §3"),
    GB: vatProfile(
      vat("20", "gb.md §3 (H)"),
      [vat("5", "gb.md §3 (H)"), vat("0", "gb.md §3 (H)")],
      "gb.md §3",
      "GBP",
    ),
    CA: {
      system: "ca",
      standard: {
        taxType: "GST",
        ratePercent: "5",
        label: "GST 5%",
        region: null,
        source: "ca.md §3 (H)",
      },
      options: [],
      taxCurrency: null,
      source: "ca.md §3",
    },
    US: {
      system: "us",
      standard: null,
      options: [],
      taxCurrency: null,
      source:
        "us.md §3: no uniform rule; per-state toggle and rate kept by the lab",
    },
    MX: {
      system: "mx",
      standard: {
        taxType: "IVA",
        ratePercent: "16",
        label: "IVA 16%",
        region: null,
        source: "mx.md §3 (M)",
      },
      options: [
        {
          taxType: "IVA",
          ratePercent: "8",
          label: "IVA 8% (región fronteriza norte)",
          region: null,
          source: "mx.md §3 (M): decree in force to 2026-12-31",
        },
        {
          taxType: "IVA",
          ratePercent: "0",
          label: "IVA 0%",
          region: null,
          source: "mx.md §3 (L)",
        },
      ],
      taxCurrency: null,
      source: "mx.md §3",
    },
  };

const NO_TAX_PROFILE: CountryTaxProfile = {
  system: "none",
  standard: null,
  options: [],
  taxCurrency: null,
  source: "no tax rules for this country",
};

export function effectiveTaxCountry(
  country: string | null | undefined,
): string {
  const code = (country ?? "").trim().toUpperCase();
  return code || "BR";
}

export function countryTaxProfile(
  country: string | null | undefined,
): CountryTaxProfile {
  return COUNTRY_TAX_PROFILES[effectiveTaxCountry(country)] ?? NO_TAX_PROFILE;
}

export type CanadianProvinceTax = {
  hst: string | null;
  provincial: {
    taxType: "PST" | "QST";
    ratePercent: string;
    label: string;
  } | null;
};

export const CANADIAN_PROVINCE_TAX: Readonly<
  Record<string, CanadianProvinceTax>
> = {
  "CA-AB": { hst: null, provincial: null },
  "CA-NT": { hst: null, provincial: null },
  "CA-NU": { hst: null, provincial: null },
  "CA-YT": { hst: null, provincial: null },
  "CA-BC": {
    hst: null,
    provincial: { taxType: "PST", ratePercent: "7", label: "PST" },
  },
  "CA-MB": {
    hst: null,
    provincial: { taxType: "PST", ratePercent: "7", label: "RST" },
  },
  "CA-SK": {
    hst: null,
    provincial: { taxType: "PST", ratePercent: "6", label: "PST" },
  },
  "CA-QC": {
    hst: null,
    provincial: { taxType: "QST", ratePercent: "9.975", label: "QST" },
  },
  "CA-ON": { hst: "13", provincial: null },
  "CA-NB": { hst: "15", provincial: null },
  "CA-NL": { hst: "15", provincial: null },
  "CA-PE": { hst: "15", provincial: null },
  "CA-NS": { hst: "14", provincial: null },
};

export const CANADIAN_TAX_SOURCE =
  "ca.md §3, CRA rate table read 2026-12-14 (H)";

export function frenchOverseasRegion(
  postalCode: string | null | undefined,
): "dom_reduced" | "outside_vat" | null {
  const code = (postalCode ?? "").trim();
  if (/^97[124]\d{2}$/.test(code)) return "dom_reduced";
  if (/^97[36]\d{2}$/.test(code)) return "outside_vat";
  return null;
}

export const SPANISH_TERRITORIES_OUTSIDE_VAT = [
  "ES-GC",
  "ES-TF",
  "ES-CE",
  "ES-ML",
];

export function requiredTaxCurrency(
  sellerCountry: string | null | undefined,
  documentCurrency: string,
): string | null {
  const wanted = countryTaxProfile(sellerCountry).taxCurrency;
  if (!wanted) return null;
  return wanted === documentCurrency.trim().toUpperCase() ? null : wanted;
}

export function allowedTaxTypes(
  sellerCountry: string | null | undefined,
): readonly TaxType[] {
  const system = countryTaxProfile(sellerCountry).system;
  if (system === "vat") return ["VAT"];
  if (system === "ca") return ["GST", "HST", "PST", "QST"];
  if (system === "us") return ["US_SALES_TAX"];
  if (system === "mx") return ["IVA"];
  return [];
}
