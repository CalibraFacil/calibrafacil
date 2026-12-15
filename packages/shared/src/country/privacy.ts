import type { ResearchConfidence } from "./legal-metrology";
import { SUPPORTED_COUNTRIES, type SupportedCountry } from "./types";

export const RETENTION_RECORD_CLASSES = [
  "calibration_records",
  "raw_data",
  "billing_documents",
  "quotes",
  "service_orders",
  "customer_contacts",
  "audit_trail",
  "portal_accounts",
  "communications",
] as const;

export type RetentionRecordClass = (typeof RETENTION_RECORD_CLASSES)[number];

export function isRetentionRecordClass(
  value: unknown,
): value is RetentionRecordClass {
  return RETENTION_RECORD_CLASSES.some((candidate) => candidate === value);
}

export const RETENTION_SWEEP_ACTIONS = ["report", "anonymise", "delete"] as const;
export type RetentionSweepAction = (typeof RETENTION_SWEEP_ACTIONS)[number];

export type RetentionClock = "record_date" | "end_of_year" | "last_activity";

export type RetentionBasis =
  | "legal_minimum"
  | "accreditation"
  | "lab_policy"
  | "storage_limitation";

export type RetentionMinimumKind = "legal" | "product";

export type RecordClassInfo = {
  recordClass: RetentionRecordClass;
  regulated: boolean;
  sweepAction: RetentionSweepAction;
  clock: RetentionClock;
};

export const RECORD_CLASS_INFO: Record<RetentionRecordClass, RecordClassInfo> =
  {
    calibration_records: {
      recordClass: "calibration_records",
      regulated: true,
      sweepAction: "report",
      clock: "record_date",
    },
    raw_data: {
      recordClass: "raw_data",
      regulated: true,
      sweepAction: "report",
      clock: "record_date",
    },
    billing_documents: {
      recordClass: "billing_documents",
      regulated: true,
      sweepAction: "report",
      clock: "end_of_year",
    },
    quotes: {
      recordClass: "quotes",
      regulated: false,
      sweepAction: "anonymise",
      clock: "record_date",
    },
    service_orders: {
      recordClass: "service_orders",
      regulated: false,
      sweepAction: "anonymise",
      clock: "record_date",
    },
    customer_contacts: {
      recordClass: "customer_contacts",
      regulated: false,
      sweepAction: "anonymise",
      clock: "last_activity",
    },
    audit_trail: {
      recordClass: "audit_trail",
      regulated: true,
      sweepAction: "report",
      clock: "record_date",
    },
    portal_accounts: {
      recordClass: "portal_accounts",
      regulated: false,
      sweepAction: "delete",
      clock: "last_activity",
    },
    communications: {
      recordClass: "communications",
      regulated: false,
      sweepAction: "delete",
      clock: "record_date",
    },
  };

export const PRODUCT_MINIMUM_REGULATED_YEARS = 5;
export const MAXIMUM_RETENTION_YEARS = 100;

export type PrivacySource = {
  title: string;
  url: string | null;
  note: string;
};

export type RetentionDefault = {
  years: number;
  legalMinimumYears: number | null;
  basis: RetentionBasis;
  source: PrivacySource;
  confidence: ResearchConfidence;
};

export const PRIVACY_REGIMES = [
  "LGPD",
  "LFPDPPP",
  "PIPEDA",
  "US_STATE",
  "GDPR",
  "UK_GDPR",
] as const;
export type PrivacyRegime = (typeof PRIVACY_REGIMES)[number];

export const MARKETING_BASES = ["consent", "soft_opt_in", "opt_out"] as const;
export type MarketingBasis = (typeof MARKETING_BASES)[number];

export type PrivacyOfficerRule =
  | { kind: "required" }
  | { kind: "required_and_published"; subdivisions: readonly string[] }
  | { kind: "recommended" };

export type PrivacyProfile = {
  country: SupportedCountry;
  regime: PrivacyRegime;
  authority: string;
  marketingBasis: MarketingBasis;
  impliedConsentMonths: { purchase: number; inquiry: number } | null;
  privacyOfficer: PrivacyOfficerRule;
  privacyNoticeRequired: boolean;
  requestResponseDays: number;
  retention: Record<RetentionRecordClass, RetentionDefault>;
  source: PrivacySource;
  confidence: ResearchConfidence;
};

type CountryRetentionInput = {
  billing: {
    years: number;
    legalMinimumYears: number;
    source: PrivacySource;
    confidence: ResearchConfidence;
  };
  quotes?: {
    years: number;
    legalMinimumYears: number;
    source: PrivacySource;
    confidence: ResearchConfidence;
  };
  technical: {
    years: number;
    source: PrivacySource;
    confidence: ResearchConfidence;
  };
};

const STORAGE_LIMITATION_SOURCE: Record<PrivacyRegime, PrivacySource> = {
  LGPD: {
    title: "Lei Geral de Proteção de Dados (Lei 13.709/2018)",
    url: "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm",
    note: "br.md §7: LGPD fixes no period; end of treatment when the purpose is met (art. 15, 16)",
  },
  LFPDPPP: {
    title:
      "Ley Federal de Protección de Datos Personales en Posesión de los Particulares (2025)",
    url: "https://www.diputados.gob.mx/LeyesBiblio/pdf/LFPDPPP.pdf",
    note: "mx.md §7: keep only for the purposes in the aviso de privacidad; block then delete",
  },
  PIPEDA: {
    title:
      "Personal Information Protection and Electronic Documents Act; Quebec private-sector privacy act (Law 25)",
    url: "https://laws-lois.justice.gc.ca/eng/acts/P-8.6/",
    note: "ca.md §7: retain only as long as necessary (PIPEDA principle 4.5); Quebec destroys or anonymises when the purpose is met",
  },
  US_STATE: {
    title: "State comprehensive privacy laws (California CCPA/CPRA)",
    url: null,
    note: "us.md §7: CPRA requires disclosed retention periods; most state laws exempt B2B contacts except California",
  },
  GDPR: {
    title: "General Data Protection Regulation (EU) 2016/679",
    url: "https://eur-lex.europa.eu/eli/reg/2016/679/oj",
    note: "international.md §e: storage limitation (Art. 5(1)(e)); erasure exceptions Art. 17(3)(b), (e)",
  },
  UK_GDPR: {
    title: "UK GDPR and the Data Protection Act 2018",
    url: "https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/",
    note: "gb.md §7: storage limitation as in the GDPR, amended by the Data (Use and Access) Act 2025",
  },
};

const ISO_17025_SOURCE: PrivacySource = {
  title:
    "ISO/IEC 17025 leaves the record retention period to the laboratory, its customers and its accreditation body",
  url: null,
  note: "international.md §d; each country file §4: no fixed number found for most bodies",
};

function technicalDefault(input: CountryRetentionInput): RetentionDefault {
  return {
    years: Math.max(input.technical.years, input.billing.years),
    legalMinimumYears: null,
    basis: "accreditation",
    source: input.technical.source,
    confidence: input.technical.confidence,
  };
}

function storageLimitation(
  regime: PrivacyRegime,
  years: number,
  confidence: ResearchConfidence,
): RetentionDefault {
  return {
    years,
    legalMinimumYears: null,
    basis: "storage_limitation",
    source: STORAGE_LIMITATION_SOURCE[regime],
    confidence,
  };
}

function retentionFor(
  regime: PrivacyRegime,
  input: CountryRetentionInput,
): Record<RetentionRecordClass, RetentionDefault> {
  const technical = technicalDefault(input);
  const billing: RetentionDefault = {
    years: input.billing.years,
    legalMinimumYears: input.billing.legalMinimumYears,
    basis: "legal_minimum",
    source: input.billing.source,
    confidence: input.billing.confidence,
  };
  const quotes: RetentionDefault = input.quotes
    ? {
        years: input.quotes.years,
        legalMinimumYears: input.quotes.legalMinimumYears,
        basis: "legal_minimum",
        source: input.quotes.source,
        confidence: input.quotes.confidence,
      }
    : {
        years: 5,
        legalMinimumYears: null,
        basis: "lab_policy",
        source: STORAGE_LIMITATION_SOURCE[regime],
        confidence: "low",
      };
  return {
    calibration_records: technical,
    raw_data: technical,
    billing_documents: billing,
    quotes,
    service_orders: { ...technical, basis: "lab_policy" },
    customer_contacts: storageLimitation(regime, 5, "low"),
    audit_trail: technical,
    portal_accounts: storageLimitation(regime, 2, "low"),
    communications: storageLimitation(regime, 3, "low"),
  };
}

const TEN_YEAR_TECHNICAL = {
  years: 10,
  source: ISO_17025_SOURCE,
  confidence: "medium",
} as const;

function profile(
  country: SupportedCountry,
  regime: PrivacyRegime,
  rest: Omit<PrivacyProfile, "country" | "regime" | "retention"> & {
    retention: CountryRetentionInput;
  },
): PrivacyProfile {
  return {
    ...rest,
    country,
    regime,
    retention: retentionFor(regime, rest.retention),
  };
}

const GDPR_SOURCE = STORAGE_LIMITATION_SOURCE.GDPR;

export const PRIVACY_PROFILES: Record<SupportedCountry, PrivacyProfile> = {
  BR: profile("BR", "LGPD", {
    authority: "ANPD",
    marketingBasis: "consent",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "required" },
    privacyNoticeRequired: false,
    requestResponseDays: 15,
    source: STORAGE_LIMITATION_SOURCE.LGPD,
    confidence: "medium",
    retention: {
      billing: {
        years: 5,
        legalMinimumYears: 5,
        source: {
          title: "Código Tributário Nacional, prazo decadencial e prescricional",
          url: null,
          note: "br.md §3: 5 years from the taxable event (L, confirm)",
        },
        confidence: "low",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  MX: profile("MX", "LFPDPPP", {
    authority: "Secretaría Anticorrupción y Buen Gobierno",
    marketingBasis: "consent",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "required" },
    privacyNoticeRequired: true,
    requestResponseDays: 20,
    source: STORAGE_LIMITATION_SOURCE.LFPDPPP,
    confidence: "medium",
    retention: {
      billing: {
        years: 5,
        legalMinimumYears: 5,
        source: {
          title: "Código Fiscal de la Federación, contabilidad y CFDI (XML)",
          url: "https://www.diputados.gob.mx/LeyesBiblio/pdf/CFF.pdf",
          note: "mx.md §3: CFF art. 30, 5 years from the related return, XML included (M)",
        },
        confidence: "medium",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  CA: profile("CA", "PIPEDA", {
    authority: "Office of the Privacy Commissioner of Canada",
    marketingBasis: "consent",
    impliedConsentMonths: { purchase: 24, inquiry: 6 },
    privacyOfficer: { kind: "required_and_published", subdivisions: ["QC"] },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: STORAGE_LIMITATION_SOURCE.PIPEDA,
    confidence: "medium",
    retention: {
      billing: {
        years: 6,
        legalMinimumYears: 6,
        source: {
          title: "Canada Revenue Agency, keeping records",
          url: "https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/keeping-records.html",
          note: "ca.md §3: 6 years from the end of the last tax year the records relate to (M)",
        },
        confidence: "medium",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  US: profile("US", "US_STATE", {
    authority: "State attorneys general; California Privacy Protection Agency",
    marketingBasis: "opt_out",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 45,
    source: STORAGE_LIMITATION_SOURCE.US_STATE,
    confidence: "low",
    retention: {
      billing: {
        years: 7,
        legalMinimumYears: 3,
        source: {
          title:
            "IRS record-keeping guidance and state sales-tax record rules",
          url: "https://www.irs.gov/businesses/small-businesses-self-employed/how-long-should-i-keep-records",
          note: "us.md §3: 3 years generally, 7 for some claims; states 3-4 years (general knowledge, L)",
        },
        confidence: "low",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  FR: profile("FR", "GDPR", {
    authority: "CNIL",
    marketingBasis: "opt_out",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "medium",
    retention: {
      billing: {
        years: 10,
        legalMinimumYears: 10,
        source: {
          title:
            "Code de commerce, conservation des documents comptables; Livre des procédures fiscales",
          url: "https://bofip.impots.gouv.fr/bofip/645-PGP.html/identifiant=BOI-CF-COM-10-10-30-20250903",
          note: "fr.md §3.4: L123-22 10 years; LPF L102 B 6 years raised to 10 by loi 2026-534 art. 36 (effective date unclear, L-M)",
        },
        confidence: "medium",
      },
      technical: {
        years: 10,
        source: {
          title:
            "Cofrac: retention compatible with the accreditation cycles (LAB REF 02)",
          url: null,
          note: "fr.md §4.1: no fixed number, compatible with Cofrac evaluation cycles (H)",
        },
        confidence: "medium",
      },
    },
  }),
  GB: profile("GB", "UK_GDPR", {
    authority: "Information Commission (ICO)",
    marketingBasis: "soft_opt_in",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: STORAGE_LIMITATION_SOURCE.UK_GDPR,
    confidence: "medium",
    retention: {
      billing: {
        years: 6,
        legalMinimumYears: 6,
        source: {
          title: "HMRC VAT record keeping",
          url: "https://www.gov.uk/guidance/record-keeping-for-vat-notice-70021",
          note: "gb.md §3: 6 years (H)",
        },
        confidence: "high",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  DE: profile("DE", "GDPR", {
    authority: "Landesdatenschutzbehörden",
    marketingBasis: "soft_opt_in",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "medium",
    retention: {
      billing: {
        years: 8,
        legalMinimumYears: 8,
        source: {
          title:
            "Abgabenordnung, Handelsgesetzbuch and Umsatzsteuergesetz after the Bürokratieentlastungsgesetz IV",
          url: "https://www.haufe.de/finance/buchfuehrung-kontierung/buerokratieentlastungsgesetz-aufbewahrungspflichten-verkuerzt_186_634670.html",
          note: "de.md §3: Buchungsbelege incl. invoices 8 years since 2025-01-01 (§147 AO, §257 HGB, §14b UStG); books 10 years (M)",
        },
        confidence: "medium",
      },
      quotes: {
        years: 6,
        legalMinimumYears: 6,
        source: {
          title: "Handelsgesetzbuch, Handelsbriefe",
          url: null,
          note: "de.md §3: commercial letters 6 years (§257 HGB) (M)",
        },
        confidence: "medium",
      },
      technical: {
        years: 10,
        source: {
          title: "DAkkS: records kept for the current and the previous accreditation cycle",
          url: null,
          note: "de.md §4: two accreditation cycles (M)",
        },
        confidence: "medium",
      },
    },
  }),
  ES: profile("ES", "GDPR", {
    authority: "Agencia Española de Protección de Datos",
    marketingBasis: "soft_opt_in",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "low",
    retention: {
      billing: {
        years: 6,
        legalMinimumYears: 6,
        source: {
          title: "Código de Comercio and Ley General Tributaria",
          url: null,
          note: "es.md §3: 4 years tax prescription, 6 years commercial books; keep 6 (M)",
        },
        confidence: "medium",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  BE: profile("BE", "GDPR", {
    authority: "Autorité de protection des données / Gegevensbeschermingsautoriteit",
    marketingBasis: "consent",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "medium",
    retention: {
      billing: {
        years: 7,
        legalMinimumYears: 7,
        source: {
          title: "Code de la TVA, as amended by the law of 2025-12-18",
          url: null,
          note: "be.md §3.3: 7 years from 1 January after the invoice date; 10-year rule reversed by art. 97 of the law of 2025-12-18 (M)",
        },
        confidence: "medium",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  AT: profile("AT", "GDPR", {
    authority: "Datenschutzbehörde",
    marketingBasis: "soft_opt_in",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "medium",
    retention: {
      billing: {
        years: 7,
        legalMinimumYears: 7,
        source: {
          title: "Umsatzsteuergesetz and Bundesabgabenordnung",
          url: null,
          note: "at.md §3: 7 years for every issued invoice (§11 UStG, §132 BAO) (M)",
        },
        confidence: "medium",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  NL: profile("NL", "GDPR", {
    authority: "Autoriteit Persoonsgegevens",
    marketingBasis: "soft_opt_in",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "medium",
    retention: {
      billing: {
        years: 7,
        legalMinimumYears: 7,
        source: {
          title: "Belastingdienst, facturen bewaren",
          url: "https://www.belastingdienst.nl/",
          note: "nl.md §3: 7 years; 10 for immovable property (M)",
        },
        confidence: "medium",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  IT: profile("IT", "GDPR", {
    authority: "Garante per la protezione dei dati personali",
    marketingBasis: "consent",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "low",
    retention: {
      billing: {
        years: 10,
        legalMinimumYears: 10,
        source: {
          title: "Codice civile, conservazione delle scritture contabili",
          url: null,
          note: "it.md §3: 10 years, art. 2220 c.c. (L)",
        },
        confidence: "low",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  PT: profile("PT", "GDPR", {
    authority: "Comissão Nacional de Proteção de Dados",
    marketingBasis: "consent",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "low",
    retention: {
      billing: {
        years: 10,
        legalMinimumYears: 10,
        source: {
          title: "Código do IVA, arquivo e conservação",
          url: null,
          note: "pt.md §3: 10 years, CIVA art. 52 (L)",
        },
        confidence: "low",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  IE: profile("IE", "GDPR", {
    authority: "Data Protection Commission",
    marketingBasis: "soft_opt_in",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "medium",
    retention: {
      billing: {
        years: 6,
        legalMinimumYears: 6,
        source: {
          title: "Revenue, VAT records: how long to keep them",
          url: "https://www.revenue.ie/en/vat/vat-records-invoices-credit-notes/vat-records-to-be-kept/how-long-keep-records.aspx",
          note: "ie.md §3: 6 years, VAT Consolidation Act s.84 (H)",
        },
        confidence: "high",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
  PL: profile("PL", "GDPR", {
    authority: "Urząd Ochrony Danych Osobowych",
    marketingBasis: "consent",
    impliedConsentMonths: null,
    privacyOfficer: { kind: "recommended" },
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    source: GDPR_SOURCE,
    confidence: "medium",
    retention: {
      billing: {
        years: 5,
        legalMinimumYears: 5,
        source: {
          title: "Ordynacja podatkowa, przedawnienie zobowiązań podatkowych",
          url: null,
          note: "pl.md §3: 5 years from the end of the year the tax arose; KSeF keeps 10 (M)",
        },
        confidence: "medium",
      },
      technical: TEN_YEAR_TECHNICAL,
    },
  }),
};

const GENERIC_PROFILE: PrivacyProfile = {
  ...PRIVACY_PROFILES.BR,
  country: "BR",
  regime: "GDPR",
  authority: "",
  marketingBasis: "consent",
  privacyOfficer: { kind: "recommended" },
  privacyNoticeRequired: false,
  requestResponseDays: 30,
  retention: retentionFor("GDPR", {
    billing: {
      years: 10,
      legalMinimumYears: 5,
      source: {
        title: "Country not in the registry: the longest common tax period",
        url: null,
        note: "SPEC §8.2: 10 years is the longest invoice period of the supported countries",
      },
      confidence: "low",
    },
    technical: TEN_YEAR_TECHNICAL,
  }),
  confidence: "low",
};

export function getPrivacyProfile(
  country: string | null | undefined,
): PrivacyProfile {
  const code = (country ?? "").trim().toUpperCase();
  const match = SUPPORTED_COUNTRIES.find((candidate) => candidate === code);
  return match ? PRIVACY_PROFILES[match] : GENERIC_PROFILE;
}

export function retentionMinimum(
  recordClass: RetentionRecordClass,
  defaults: RetentionDefault,
): { years: number; kind: RetentionMinimumKind } | null {
  const legal = defaults.legalMinimumYears;
  const product = RECORD_CLASS_INFO[recordClass].regulated
    ? PRODUCT_MINIMUM_REGULATED_YEARS
    : null;
  if (legal === null && product === null) return null;
  if (legal !== null && (product === null || legal >= product)) {
    return { years: legal, kind: "legal" };
  }
  return product === null ? null : { years: product, kind: "product" };
}

export type RetentionOverrideCheck =
  | { ok: true }
  | {
      ok: false;
      reason: "below_minimum" | "out_of_range";
      minimumYears: number;
    };

export function checkRetentionOverride(
  country: string | null | undefined,
  recordClass: RetentionRecordClass,
  years: number | null,
): RetentionOverrideCheck {
  if (years === null) return { ok: true };
  if (
    !Number.isInteger(years) ||
    years < 1 ||
    years > MAXIMUM_RETENTION_YEARS
  ) {
    return { ok: false, reason: "out_of_range", minimumYears: 1 };
  }
  const minimum = retentionMinimum(
    recordClass,
    getPrivacyProfile(country).retention[recordClass],
  );
  if (minimum && years < minimum.years) {
    return {
      ok: false,
      reason: "below_minimum",
      minimumYears: minimum.years,
    };
  }
  return { ok: true };
}

export function effectiveRetentionYears(
  country: string | null | undefined,
  recordClass: RetentionRecordClass,
  overrideYears: number | null,
): number {
  const defaults = getPrivacyProfile(country).retention[recordClass];
  if (overrideYears === null) return defaults.years;
  const minimum = retentionMinimum(recordClass, defaults);
  return minimum ? Math.max(overrideYears, minimum.years) : overrideYears;
}

export function retentionDueBefore(
  now: Date,
  years: number,
  clock: RetentionClock,
): Date {
  const cutoff = new Date(
    Date.UTC(
      now.getUTCFullYear() - years,
      now.getUTCMonth(),
      now.getUTCDate(),
      now.getUTCHours(),
      now.getUTCMinutes(),
      now.getUTCSeconds(),
    ),
  );
  if (clock !== "end_of_year") return cutoff;
  return new Date(Date.UTC(now.getUTCFullYear() - years, 0, 1));
}

export function canSweepAlter(recordClass: RetentionRecordClass): boolean {
  const info = RECORD_CLASS_INFO[recordClass];
  return !info.regulated && info.sweepAction !== "report";
}

export function privacyOfficerRequired(
  country: string | null | undefined,
  subdivision: string | null | undefined,
): { required: boolean; published: boolean } {
  const rule = getPrivacyProfile(country).privacyOfficer;
  if (rule.kind === "required") return { required: true, published: false };
  if (rule.kind === "recommended") return { required: false, published: false };
  const code = (subdivision ?? "").trim().toUpperCase().replace(/^CA-/, "");
  return {
    required: true,
    published: rule.subdivisions.some((candidate) => candidate === code),
  };
}

export const MARKETING_CONSENT_STATUSES = [
  "granted",
  "withdrawn",
  "refused",
] as const;
export type MarketingConsentStatus =
  (typeof MARKETING_CONSENT_STATUSES)[number];

export const MARKETING_CONSENT_BASES = [
  "consent",
  "existing_customer",
  "legitimate_interest",
  "implied_purchase",
  "implied_inquiry",
] as const;
export type MarketingConsentBasis = (typeof MARKETING_CONSENT_BASES)[number];

export const MARKETING_CONSENT_SOURCES = [
  "form",
  "portal",
  "email_reply",
  "phone",
  "in_person",
  "unsubscribe_link",
  "import",
] as const;
export type MarketingConsentSource = (typeof MARKETING_CONSENT_SOURCES)[number];

export type MarketingState = {
  status: MarketingConsentStatus | null;
  basis: MarketingConsentBasis | null;
  recordedAt: Date | null;
};

export type MarketingDecision =
  | { allowed: true; reason: "consent" | "exception" | "not_objected" }
  | {
      allowed: false;
      reason: "no_consent" | "withdrawn" | "refused" | "implied_expired";
    };

function addMonths(date: Date, months: number): Date {
  const copy = new Date(date.getTime());
  copy.setUTCMonth(copy.getUTCMonth() + months);
  return copy;
}

export function marketingDecision(
  country: string | null | undefined,
  state: MarketingState,
  now: Date,
): MarketingDecision {
  if (state.status === "withdrawn")
    return { allowed: false, reason: "withdrawn" };
  if (state.status === "refused") return { allowed: false, reason: "refused" };
  const privacy = getPrivacyProfile(country);
  if (state.status === "granted") {
    if (
      (state.basis === "implied_purchase" ||
        state.basis === "implied_inquiry") &&
      state.recordedAt
    ) {
      const months = privacy.impliedConsentMonths
        ? state.basis === "implied_purchase"
          ? privacy.impliedConsentMonths.purchase
          : privacy.impliedConsentMonths.inquiry
        : 0;
      if (addMonths(state.recordedAt, months) <= now) {
        return { allowed: false, reason: "implied_expired" };
      }
      return { allowed: true, reason: "exception" };
    }
    if (state.basis === "consent") return { allowed: true, reason: "consent" };
    if (state.basis === "existing_customer") {
      return privacy.marketingBasis === "consent"
        ? { allowed: false, reason: "no_consent" }
        : { allowed: true, reason: "exception" };
    }
    if (state.basis === "legitimate_interest") {
      return privacy.marketingBasis === "opt_out"
        ? { allowed: true, reason: "not_objected" }
        : { allowed: false, reason: "no_consent" };
    }
    return { allowed: true, reason: "consent" };
  }
  return privacy.marketingBasis === "opt_out"
    ? { allowed: true, reason: "not_objected" }
    : { allowed: false, reason: "no_consent" };
}

export const LEGAL_HOLD_SUBJECT_KINDS = [
  "customer",
  "customer_contact",
  "portal_user",
  "service_order",
] as const;
export type LegalHoldSubjectKind = (typeof LEGAL_HOLD_SUBJECT_KINDS)[number];

export const DATA_SUBJECT_REQUEST_KINDS = [
  "access",
  "export",
  "erasure",
] as const;
export type DataSubjectRequestKind =
  (typeof DATA_SUBJECT_REQUEST_KINDS)[number];

export const DATA_SUBJECT_KINDS = ["customer_contact", "portal_user"] as const;
export type DataSubjectKind = (typeof DATA_SUBJECT_KINDS)[number];

export const RETENTION_KEPT_REASONS = [
  "legal_hold",
  "issued_certificates",
  "issued_billing_documents",
  "audit_trail",
  "service_order_record",
  "other_laboratories",
] as const;
export type RetentionKeptReason = (typeof RETENTION_KEPT_REASONS)[number];

export function requestDueAt(
  country: string | null | undefined,
  receivedAt: Date,
): Date {
  const days = getPrivacyProfile(country).requestResponseDays;
  return new Date(receivedAt.getTime() + days * 86_400_000);
}

export const LEGAL_HOLD_STATUSES = ["active", "released"] as const;
export type LegalHoldStatus = (typeof LEGAL_HOLD_STATUSES)[number];

export const DATA_SUBJECT_REQUEST_STATUSES = [
  "received",
  "completed",
  "rejected",
] as const;
export type DataSubjectRequestStatus =
  (typeof DATA_SUBJECT_REQUEST_STATUSES)[number];
