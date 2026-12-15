import type { LegalIntervalRule, RequestLead } from "../legal-due-date";
import {
  LEGAL_METROLOGY_AUTHORIZATION_KINDS,
  type LegalMetrologyAuthorizationKind,
  type SupportedCountry,
} from "./types";

export const LEGAL_METROLOGY_CAPABILITIES = [
  "verify",
  "repair",
  "seal",
] as const;
export type LegalMetrologyCapability =
  (typeof LEGAL_METROLOGY_CAPABILITIES)[number];

export type ResearchConfidence = "high" | "medium" | "low";

export type LegalSource = { title: string; url: string | null };

export type SealIdentifierKind =
  | "seal"
  | "hologram"
  | "sticker"
  | "stamp"
  | "repair_mark";

export type AuthorizationReminderKind =
  | "reverify_after_repair"
  | "placed_in_service_report";

export type LegalMetrologyAuthorizationKindInfo = {
  kind: LegalMetrologyAuthorizationKind;
  country: SupportedCountry | null;
  localName: string;
  defaultAuthority: string | null;
  capabilities: readonly LegalMetrologyCapability[];
  region: "subdivision" | null;
  maxValidityMonths: number | null;
  renewLeadDays: number | null;
  sealIdentifiers: SealIdentifierKind | null;
  reminders: readonly AuthorizationReminderKind[];
  source: LegalSource;
  confidence: ResearchConfidence;
};

export const LEGAL_METROLOGY_AUTHORIZATION_REGISTRY: Record<
  LegalMetrologyAuthorizationKind,
  LegalMetrologyAuthorizationKindInfo
> = {
  BR_PERMISSIONARIA: {
    kind: "BR_PERMISSIONARIA",
    country: "BR",
    localName: "Permissionária",
    defaultAuthority: "Inmetro / Ipem (RBMLQ-I)",
    capabilities: ["repair", "seal"],
    region: "subdivision",
    maxValidityMonths: 12,
    renewLeadDays: 30,
    sealIdentifiers: "repair_mark",
    reminders: [],
    source: { title: "Portaria Inmetro nº 457/2021", url: null },
    confidence: "medium",
  },
  MX_UNIDAD_VERIFICACION: {
    kind: "MX_UNIDAD_VERIFICACION",
    country: "MX",
    localName: "Unidad de Verificación",
    defaultAuthority: "Secretaría de Economía (DGN) · ema",
    capabilities: ["verify", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "hologram",
    reminders: [],
    source: {
      title:
        "Lista de instrumentos de medición sujetos a verificación (DOF 2016)",
      url: "https://www.diariooficial.gob.mx/nota_detalle.php?codigo=5433393&fecha=18%2F04%2F2016",
    },
    confidence: "high",
  },
  CA_ASP: {
    kind: "CA_ASP",
    country: "CA",
    localName: "Authorized Service Provider",
    defaultAuthority: "Measurement Canada",
    capabilities: ["verify", "repair", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "sticker",
    reminders: [],
    source: {
      title: "Measurement Canada — Registration program terms and conditions",
      url: "https://ised-isde.canada.ca/site/measurement-canada/en/authorized-service-providers/accreditation-registration-and-technical-training/registration-program-terms-and-conditions",
    },
    confidence: "high",
  },
  US_RSA: {
    kind: "US_RSA",
    country: "US",
    localName: "Registered Service Agency",
    defaultAuthority: null,
    capabilities: ["repair", "seal"],
    region: "subdivision",
    maxValidityMonths: 12,
    renewLeadDays: 30,
    sealIdentifiers: "seal",
    reminders: ["placed_in_service_report"],
    source: {
      title:
        "NIST Handbook 130 — Voluntary Registration of Servicepersons and Service Agencies",
      url: "https://www.nist.gov/system/files/documents/2025/12/23/2026_HB130-IV_D_Voluntary-Registration-20251222.pdf",
    },
    confidence: "high",
  },
  FR_ORGANISME_AGREE: {
    kind: "FR_ORGANISME_AGREE",
    country: "FR",
    localName: "Organisme agréé",
    defaultAuthority: "Préfet (DREETS)",
    capabilities: ["verify", "seal"],
    region: "subdivision",
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "sticker",
    reminders: [],
    source: {
      title: "Organismes pour la vérification périodique (DGE)",
      url: "https://www.entreprises.gouv.fr/espace-entreprises/s-informer-sur-la-reglementation/organismes-pour-la-verification-periodique",
    },
    confidence: "medium",
  },
  BE_OIA: {
    kind: "BE_OIA",
    country: "BE",
    localName: "Organisme d'Inspection Agréé",
    defaultAuthority: "SPF Économie — Service de la Métrologie",
    capabilities: ["verify", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "sticker",
    reminders: [],
    source: {
      title: "SPF Économie — Approved inspection bodies",
      url: "https://economie.fgov.be/en/themes/quality-and-safety/metrology/legal-metrology/approved-inspection-bodies-e",
    },
    confidence: "high",
  },
  DE_INSTANDSETZER: {
    kind: "DE_INSTANDSETZER",
    country: "DE",
    localName: "Instandsetzer",
    defaultAuthority: "Eichbehörde des Landes",
    capabilities: ["repair", "seal"],
    region: "subdivision",
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "repair_mark",
    reminders: ["reverify_after_repair"],
    source: {
      title: "Mess- und Eichgesetz (MessEG)",
      url: "https://www.gesetze-im-internet.de/messeg/__37.html",
    },
    confidence: "high",
  },
  AT_EICHSTELLE: {
    kind: "AT_EICHSTELLE",
    country: "AT",
    localName: "Ermächtigte Eichstelle",
    defaultAuthority: "BEV — Bundesamt für Eich- und Vermessungswesen",
    capabilities: ["verify", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "stamp",
    reminders: [],
    source: {
      title: "BEV — Eichung von Messgeräten",
      url: "https://www.bev.gv.at/Themen/Gesetzliches-Messwesen/Eichung-von-Messgeraeten.html",
    },
    confidence: "medium",
  },
  NL_ERKENDE_KEURDER: {
    kind: "NL_ERKENDE_KEURDER",
    country: "NL",
    localName: "Erkende keurder",
    defaultAuthority: "NMi Certin",
    capabilities: ["verify", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "seal",
    reminders: [],
    source: {
      title: "Regeling erkende keurders meetinstrumenten",
      url: "https://zoek.officielebekendmakingen.nl/stcrt-2007-140-p8-SC81422.html",
    },
    confidence: "medium",
  },
  GB_APPROVED_VERIFIER: {
    kind: "GB_APPROVED_VERIFIER",
    country: "GB",
    localName: "Approved Verifier",
    defaultAuthority: "OPSS",
    capabilities: ["verify", "repair", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "stamp",
    reminders: [],
    source: {
      title: "Weights and Measures Act 1985 — OPSS Approved Verifier Register",
      url: null,
    },
    confidence: "medium",
  },
  IE_AUTHORISED_VERIFIER: {
    kind: "IE_AUTHORISED_VERIFIER",
    country: "IE",
    localName: "Authorised Verifier",
    defaultAuthority: "NSAI Legal Metrology",
    capabilities: ["verify", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "seal",
    reminders: [],
    source: {
      title: "NSAI — Find an authorised verifier",
      url: "https://www.nsai.ie/legal-metrology/find-an-authorised-verifier/non-automatic-weighing-instruments/",
    },
    confidence: "medium",
  },
  ES_OAVM: {
    kind: "ES_OAVM",
    country: "ES",
    localName: "Organismo Autorizado de Verificación Metrológica",
    defaultAuthority: null,
    capabilities: ["verify", "seal"],
    region: "subdivision",
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "seal",
    reminders: [],
    source: {
      title: "Registro de Control Metrológico (CEM)",
      url: "https://rcm.cem.es/Rcmbusquedas",
    },
    confidence: "medium",
  },
  PT_OVM: {
    kind: "PT_OVM",
    country: "PT",
    localName: "Organismo de Verificação Metrológica",
    defaultAuthority: "IPQ",
    capabilities: ["verify", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "seal",
    reminders: [],
    source: {
      title: "IPQ — Organismos de Verificação Metrológica",
      url: "https://www.ipq.pt/wp-content/uploads/OVM.pdf",
    },
    confidence: "medium",
  },
  IT_ORGANISMO_VERIFICAZIONE: {
    kind: "IT_ORGANISMO_VERIFICAZIONE",
    country: "IT",
    localName: "Organismo di verificazione periodica",
    defaultAuthority: "Unioncamere / Camera di Commercio",
    capabilities: ["verify", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "sticker",
    reminders: [],
    source: {
      title: "Unioncamere — Elenco degli organismi di verificazione periodica",
      url: "https://www.metrologialegale.unioncamere.it/elenchi-organismi-di-verificazione-periodica/elenco-degli-organismi-che-effettuano-la-verificazione",
    },
    confidence: "high",
  },
  OTHER: {
    kind: "OTHER",
    country: null,
    localName: "",
    defaultAuthority: null,
    capabilities: ["verify", "repair", "seal"],
    region: null,
    maxValidityMonths: null,
    renewLeadDays: null,
    sealIdentifiers: "seal",
    reminders: [],
    source: { title: "", url: null },
    confidence: "low",
  },
};

export function isLegalMetrologyAuthorizationKind(
  value: unknown,
): value is LegalMetrologyAuthorizationKind {
  return LEGAL_METROLOGY_AUTHORIZATION_KINDS.some((kind) => kind === value);
}

export function legalMetrologyAuthorizationKindInfo(
  kind: string,
): LegalMetrologyAuthorizationKindInfo {
  return isLegalMetrologyAuthorizationKind(kind)
    ? LEGAL_METROLOGY_AUTHORIZATION_REGISTRY[kind]
    : LEGAL_METROLOGY_AUTHORIZATION_REGISTRY.OTHER;
}

export function authorizationKindsForCountry(
  country: string | null | undefined,
): LegalMetrologyAuthorizationKind[] {
  const own = LEGAL_METROLOGY_AUTHORIZATION_KINDS.filter(
    (kind) => LEGAL_METROLOGY_AUTHORIZATION_REGISTRY[kind].country === country,
  );
  return [...own, "OTHER"];
}

export const LEGAL_INSTRUMENT_CATEGORIES = ["nawi", "weights"] as const;
export type LegalInstrumentCategory =
  (typeof LEGAL_INSTRUMENT_CATEGORIES)[number];

const CATEGORY_BY_ASSET_TYPE_SLUG: Readonly<
  Record<string, LegalInstrumentCategory>
> = {
  "balanca-digital": "nawi",
  "peso-padrao": "weights",
};

export function legalInstrumentCategoryForAssetType(
  slug: string | null | undefined,
): LegalInstrumentCategory | null {
  if (!slug) return null;
  return CATEGORY_BY_ASSET_TYPE_SLUG[slug] ?? null;
}

export type LegalIntervalPreset = {
  id: string;
  country: SupportedCountry;
  category: LegalInstrumentCategory;
  isDefault: boolean;
  rule: LegalIntervalRule;
  requestLead: RequestLead | null;
  source: LegalSource;
  confidence: ResearchConfidence;
};

const MX_SOURCE: LegalSource = {
  title:
    "NOM-010-SCFI-1994 · Lista de instrumentos sujetos a verificación (DOF 2016, mod. 2020)",
  url: "https://www.diariooficial.gob.mx/nota_detalle.php?codigo=5433393&fecha=18%2F04%2F2016",
};
const CA_SOURCE: LegalSource = {
  title:
    "Measurement Canada — Mandatory examination frequencies by sector and device type",
  url: "https://ised-isde.canada.ca/site/measurement-canada/en/inspections/mandatory-examination-frequencies-sector-and-device-type",
};
const DE_SOURCE: LegalSource = {
  title: "Mess- und Eichverordnung (MessEV)",
  url: "https://www.gesetze-im-internet.de/messev/anlage_7.html",
};
const AT_SOURCE: LegalSource = {
  title: "Maß- und Eichgesetz (BEV)",
  url: "https://www.bev.gv.at/Themen/Mess-und-Eichwesen/Messtechnische-Fachbereiche/Masse-Gehaltsermittlung-Dichte/Masse.html",
};
const FR_SOURCE: LegalSource = {
  title:
    "Arrêté du 26 mai 2004 (instruments de pesage à fonctionnement non automatique en service)",
  url: "https://www.legifrance.gouv.fr/loda/id/JORFTEXT000000253355",
};
const IT_SOURCE: LegalSource = {
  title: "Decreto ministeriale 21 aprile 2017, n. 93",
  url: "https://www.unioncamere.gov.it/regolazione-del-mercato/metrologia-legale/regolamento-unioncamere-dm-932017",
};

function fixed(valueMonths: number): LegalIntervalRule {
  return { kind: "fixed_months", valueMonths, anchor: "last_verification" };
}

function deRule(valueMonths: number): LegalIntervalRule {
  return { kind: "ends_on_december_31", valueMonths, continueLatePeriod: true };
}

const NO_DUE_DATE: LegalIntervalRule = { kind: "not_nationally_fixed" };

export const MX_ANNUAL_WINDOWS = [{ from: "01-01", to: "05-31" }] as const;
export const MX_SEMIANNUAL_WINDOWS = [
  { from: "01-01", to: "03-31" },
  { from: "07-01", to: "09-30" },
] as const;

export const LEGAL_INTERVAL_PRESETS: readonly LegalIntervalPreset[] = [
  {
    id: "BR.nawi",
    country: "BR",
    category: "nawi",
    isDefault: true,
    rule: { kind: "years_after_calendar_year", valueYears: 1 },
    requestLead: null,
    source: { title: "Portaria Inmetro nº 157/2022", url: null },
    confidence: "high",
  },
  {
    id: "MX.nawi.annual",
    country: "MX",
    category: "nawi",
    isDefault: false,
    rule: { kind: "window", windows: MX_ANNUAL_WINDOWS },
    requestLead: null,
    source: MX_SOURCE,
    confidence: "high",
  },
  {
    id: "MX.nawi.semiannual",
    country: "MX",
    category: "nawi",
    isDefault: true,
    rule: { kind: "window", windows: MX_SEMIANNUAL_WINDOWS },
    requestLead: null,
    source: MX_SOURCE,
    confidence: "high",
  },
  ...(
    [
      ["retail_food", 60, true],
      ["dairy", 24, false],
      ["downstream_petroleum", 24, false],
      ["fishing", 12, false],
      ["forestry", 12, false],
      ["grain_licensed", 12, false],
      ["grain_other", 24, false],
      ["mining", 24, false],
      ["retail_petroleum", 24, false],
    ] as const
  ).map(
    ([sector, months, isDefault]): LegalIntervalPreset => ({
      id: `CA.nawi.${sector}`,
      country: "CA",
      category: "nawi",
      isDefault,
      rule: fixed(months),
      requestLead: null,
      source: CA_SOURCE,
      confidence: "high",
    }),
  ),
  {
    id: "CA.nawi.recommended_only",
    country: "CA",
    category: "nawi",
    isDefault: false,
    rule: NO_DUE_DATE,
    requestLead: null,
    source: CA_SOURCE,
    confidence: "medium",
  },
  {
    id: "US.nawi",
    country: "US",
    category: "nawi",
    isDefault: true,
    rule: NO_DUE_DATE,
    requestLead: null,
    source: {
      title: "NIST Handbook 44 and Handbook 130 (adopted state by state)",
      url: "https://www.nist.gov/system/files/documents/2025/12/23/2026_HB_130_Full-Document-20251223.pdf",
    },
    confidence: "medium",
  },
  {
    id: "US.nawi.annual_practice",
    country: "US",
    category: "nawi",
    isDefault: false,
    rule: fixed(12),
    requestLead: null,
    source: {
      title: "Common state practice: commercial scales inspected yearly",
      url: null,
    },
    confidence: "low",
  },
  {
    id: "FR.nawi",
    country: "FR",
    category: "nawi",
    isDefault: true,
    rule: fixed(12),
    requestLead: null,
    source: FR_SOURCE,
    confidence: "high",
  },
  {
    id: "FR.nawi.direct_sale_30kg",
    country: "FR",
    category: "nawi",
    isDefault: false,
    rule: fixed(24),
    requestLead: null,
    source: FR_SOURCE,
    confidence: "high",
  },
  {
    id: "BE.nawi",
    country: "BE",
    category: "nawi",
    isDefault: true,
    rule: fixed(48),
    requestLead: null,
    source: {
      title: "SPF Économie — Instruments de pesage",
      url: "https://economie.fgov.be/fr/themes/entreprises/metrologie/mesures-controlees/instruments-de-pesage/questions-frequemment-posees",
    },
    confidence: "high",
  },
  {
    id: "DE.nawi",
    country: "DE",
    category: "nawi",
    isDefault: true,
    rule: deRule(24),
    requestLead: null,
    source: DE_SOURCE,
    confidence: "high",
  },
  {
    id: "DE.nawi.over_3000kg",
    country: "DE",
    category: "nawi",
    isDefault: false,
    rule: deRule(36),
    requestLead: null,
    source: DE_SOURCE,
    confidence: "high",
  },
  {
    id: "DE.nawi.non_self_indicating",
    country: "DE",
    category: "nawi",
    isDefault: false,
    rule: deRule(48),
    requestLead: null,
    source: DE_SOURCE,
    confidence: "high",
  },
  {
    id: "DE.weights",
    country: "DE",
    category: "weights",
    isDefault: true,
    rule: deRule(48),
    requestLead: null,
    source: DE_SOURCE,
    confidence: "high",
  },
  {
    id: "AT.nawi",
    country: "AT",
    category: "nawi",
    isDefault: true,
    rule: { kind: "years_after_calendar_year", valueYears: 2 },
    requestLead: null,
    source: AT_SOURCE,
    confidence: "medium",
  },
  {
    id: "AT.weights",
    country: "AT",
    category: "weights",
    isDefault: true,
    rule: { kind: "years_after_calendar_year", valueYears: 2 },
    requestLead: null,
    source: AT_SOURCE,
    confidence: "medium",
  },
  {
    id: "AT.weights.fine",
    country: "AT",
    category: "weights",
    isDefault: false,
    rule: { kind: "years_after_calendar_year", valueYears: 4 },
    requestLead: null,
    source: AT_SOURCE,
    confidence: "medium",
  },
  {
    id: "NL.nawi",
    country: "NL",
    category: "nawi",
    isDefault: true,
    rule: NO_DUE_DATE,
    requestLead: null,
    source: {
      title: "Metrologiewet",
      url: "https://wetten.overheid.nl/BWBR0002629/2026-01-01/",
    },
    confidence: "medium",
  },
  {
    id: "GB.nawi",
    country: "GB",
    category: "nawi",
    isDefault: true,
    rule: NO_DUE_DATE,
    requestLead: null,
    source: {
      title: "Non-automatic Weighing Instruments Regulations 2016",
      url: "https://www.legislation.gov.uk/uksi/2016/1152/made",
    },
    confidence: "medium",
  },
  {
    id: "IE.nawi",
    country: "IE",
    category: "nawi",
    isDefault: true,
    rule: NO_DUE_DATE,
    requestLead: null,
    source: {
      title: "Legal Metrology (General) Regulations 2008",
      url: "https://www.irishstatutebook.ie/eli/2008/si/323/made/en/print",
    },
    confidence: "medium",
  },
  {
    id: "ES.nawi",
    country: "ES",
    category: "nawi",
    isDefault: true,
    rule: fixed(24),
    requestLead: { months: 1 },
    source: {
      title: "Orden ICT/155/2020",
      url: "https://boe.es/eli/es/o/2020/02/07/ict155/con",
    },
    confidence: "high",
  },
  {
    id: "PT.nawi",
    country: "PT",
    category: "nawi",
    isDefault: true,
    rule: fixed(12),
    requestLead: { days: 30 },
    source: {
      title: "Portaria n.º 320/2019",
      url: "https://diariodarepublica.pt/dr/detalhe/portaria/320-2019-124831330",
    },
    confidence: "medium",
  },
  {
    id: "IT.nawi",
    country: "IT",
    category: "nawi",
    isDefault: true,
    rule: fixed(36),
    requestLead: { days: 5 },
    source: IT_SOURCE,
    confidence: "high",
  },
  {
    id: "IT.weights",
    country: "IT",
    category: "weights",
    isDefault: true,
    rule: fixed(48),
    requestLead: { days: 5 },
    source: IT_SOURCE,
    confidence: "high",
  },
  {
    id: "PL.nawi",
    country: "PL",
    category: "nawi",
    isDefault: true,
    rule: fixed(25),
    requestLead: null,
    source: {
      title: "Prawo o miarach — legalizacja ponowna (GUM)",
      url: "https://bip.wroclaw.gum.gov.pl/b09/wydzialy-okregowego-urz/wydzial-legalizacji/308,Wydzial-Legalizacji.html",
    },
    confidence: "medium",
  },
];

export function needsAuthorityConfirmation(confidence: ResearchConfidence) {
  return confidence !== "high";
}

export function legalIntervalPresetsFor(
  country: string | null | undefined,
  category: LegalInstrumentCategory | null,
): LegalIntervalPreset[] {
  if (!country || !category) return [];
  return LEGAL_INTERVAL_PRESETS.filter(
    (preset) => preset.country === country && preset.category === category,
  );
}

export function legalIntervalPresetById(
  id: string | null | undefined,
): LegalIntervalPreset | null {
  return LEGAL_INTERVAL_PRESETS.find((preset) => preset.id === id) ?? null;
}

const MX_ANNUAL_MAX_AGE_YEARS = 10;

export type LegalIntervalSuggestionInput = {
  country: string | null | undefined;
  assetTypeSlug: string | null | undefined;
  hasModelApproval?: boolean;
  instrumentAgeYears?: number | null;
};

export type LegalIntervalSuggestionReason =
  | "country_default"
  | "mx_approved_recent"
  | "mx_age_unknown"
  | "mx_old_or_unapproved";

export type LegalIntervalSuggestion = {
  preset: LegalIntervalPreset;
  alternatives: LegalIntervalPreset[];
  reason: LegalIntervalSuggestionReason;
  confirmWithAuthority: boolean;
};

export function suggestLegalInterval(
  input: LegalIntervalSuggestionInput,
): LegalIntervalSuggestion | null {
  const presets = legalIntervalPresetsFor(
    input.country,
    legalInstrumentCategoryForAssetType(input.assetTypeSlug),
  );
  if (presets.length === 0) return null;
  let preset = presets.find((candidate) => candidate.isDefault) ?? presets[0];
  let reason: LegalIntervalSuggestionReason = "country_default";
  if (input.country === "MX" && preset !== undefined) {
    const age = input.instrumentAgeYears;
    const annual = presets.find(
      (candidate) => candidate.id === "MX.nawi.annual",
    );
    if (age === null || age === undefined) {
      reason = "mx_age_unknown";
    } else if (
      input.hasModelApproval === true &&
      age <= MX_ANNUAL_MAX_AGE_YEARS &&
      annual
    ) {
      preset = annual;
      reason = "mx_approved_recent";
    } else {
      reason = "mx_old_or_unapproved";
    }
  }
  if (!preset) return null;
  const chosen = preset;
  return {
    preset: chosen,
    alternatives: presets.filter((candidate) => candidate.id !== chosen.id),
    reason,
    confirmWithAuthority: needsAuthorityConfirmation(chosen.confidence),
  };
}

export const MODEL_APPROVAL_KINDS = [
  "US_NTEP_CC",
  "CA_NOA",
  "MX_DGN_APROBACION",
  "EU_TYPE_EXAMINATION",
  "UK_TYPE_EXAMINATION",
  "OIML_CS",
  "FR_EXAMEN_DE_TYPE",
  "AT_ZULASSUNG",
  "PL_ZATWIERDZENIE_TYPU",
  "PT_APROVACAO_MODELO",
  "IT_APPROVAZIONE_MODELLO",
  "OTHER",
] as const;

export type ModelApprovalKind = (typeof MODEL_APPROVAL_KINDS)[number];

export type ModelApprovalJurisdiction = SupportedCountry | "EU" | "INT" | null;

export type ModelApprovalKindInfo = {
  kind: ModelApprovalKind;
  jurisdiction: ModelApprovalJurisdiction;
  localName: string;
  defaultIssuer: string | null;
  numberExample: string | null;
  lookups: readonly LegalSource[];
};

export const MODEL_APPROVAL_REGISTRY: Record<
  ModelApprovalKind,
  ModelApprovalKindInfo
> = {
  US_NTEP_CC: {
    kind: "US_NTEP_CC",
    jurisdiction: "US",
    localName: "NTEP Certificate of Conformance",
    defaultIssuer: "NCWM",
    numberExample: null,
    lookups: [
      {
        title: "NCWM — NTEP certificates",
        url: "https://www.ncwm.com/ntep-certificates",
      },
    ],
  },
  CA_NOA: {
    kind: "CA_NOA",
    jurisdiction: "CA",
    localName: "Notice of Approval",
    defaultIssuer: "Measurement Canada",
    numberExample: "AM-1234",
    lookups: [
      {
        title: "Measurement Canada — Find a notice of approval",
        url: "https://ised-isde.canada.ca/site/measurement-canada/en/type-approval/find-notice-approval",
      },
    ],
  },
  MX_DGN_APROBACION: {
    kind: "MX_DGN_APROBACION",
    jurisdiction: "MX",
    localName: "Aprobación de modelo o prototipo",
    defaultIssuer: "Secretaría de Economía (DGN)",
    numberExample: null,
    lookups: [],
  },
  EU_TYPE_EXAMINATION: {
    kind: "EU_TYPE_EXAMINATION",
    jurisdiction: "EU",
    localName: "EU type-examination certificate",
    defaultIssuer: null,
    numberExample: "DE-YY-NAWID-PTBnnn",
    lookups: [
      { title: "PTBCert", url: "https://www.ptb.de/ptbcert/" },
      { title: "MI-CERT", url: "https://mi-cert.nl/" },
      {
        title: "WELMEC — MID and NAWID certificates",
        url: "https://www.welmec.org/legal-metrology-information/mid-and-nawid-certificates",
      },
    ],
  },
  UK_TYPE_EXAMINATION: {
    kind: "UK_TYPE_EXAMINATION",
    jurisdiction: "GB",
    localName: "UK type-examination certificate",
    defaultIssuer: null,
    numberExample: null,
    lookups: [],
  },
  OIML_CS: {
    kind: "OIML_CS",
    jurisdiction: "INT",
    localName: "OIML-CS certificate",
    defaultIssuer: null,
    numberExample: "R76/2006-NL1-2025.01",
    lookups: [
      {
        title: "OIML-CS — Certificates",
        url: "https://www.oiml.org/en/oiml-cs/certificat_view",
      },
    ],
  },
  FR_EXAMEN_DE_TYPE: {
    kind: "FR_EXAMEN_DE_TYPE",
    jurisdiction: "FR",
    localName: "Certificat d'examen de type",
    defaultIssuer: "DGE",
    numberExample: null,
    lookups: [
      {
        title: "DGE — Approbations de modèles",
        url: "https://www.entreprises.gouv.fr/metrologie/approbations-modeles-dinstruments-mesure-emises-entre-1971-et-2016",
      },
    ],
  },
  AT_ZULASSUNG: {
    kind: "AT_ZULASSUNG",
    jurisdiction: "AT",
    localName: "Zulassung (Amtsblatt für das Eichwesen)",
    defaultIssuer: "BEV",
    numberExample: null,
    lookups: [],
  },
  PL_ZATWIERDZENIE_TYPU: {
    kind: "PL_ZATWIERDZENIE_TYPU",
    jurisdiction: "PL",
    localName: "Zatwierdzenie typu",
    defaultIssuer: "GUM",
    numberExample: "ZT 12/2024",
    lookups: [
      {
        title: "GUM — Rejestr decyzji",
        url: "https://www.gum.gov.pl/pl/form/8,Zatwierdzenie-typu-przyrzadow-pomiarowych-Rejestr-decyzji.html",
      },
    ],
  },
  PT_APROVACAO_MODELO: {
    kind: "PT_APROVACAO_MODELO",
    jurisdiction: "PT",
    localName: "Aprovação de modelo",
    defaultIssuer: "IPQ",
    numberExample: null,
    lookups: [],
  },
  IT_APPROVAZIONE_MODELLO: {
    kind: "IT_APPROVAZIONE_MODELLO",
    jurisdiction: "IT",
    localName: "Approvazione di modello",
    defaultIssuer: "MIMIT",
    numberExample: null,
    lookups: [],
  },
  OTHER: {
    kind: "OTHER",
    jurisdiction: null,
    localName: "",
    defaultIssuer: null,
    numberExample: null,
    lookups: [],
  },
};

const EU_MEMBERS: ReadonlySet<string> = new Set([
  "FR",
  "DE",
  "ES",
  "BE",
  "AT",
  "NL",
  "IT",
  "PT",
  "IE",
  "PL",
]);

export function isModelApprovalKind(
  value: unknown,
): value is ModelApprovalKind {
  return MODEL_APPROVAL_KINDS.some((kind) => kind === value);
}

export function modelApprovalKindsForCountry(
  country: string | null | undefined,
): ModelApprovalKind[] {
  const code = country ?? "";
  const first = MODEL_APPROVAL_KINDS.filter((kind) => {
    const jurisdiction = MODEL_APPROVAL_REGISTRY[kind].jurisdiction;
    if (jurisdiction === code) return true;
    return jurisdiction === "EU" && EU_MEMBERS.has(code);
  });
  const rest = MODEL_APPROVAL_KINDS.filter((kind) => !first.includes(kind));
  return [...first, ...rest];
}

const SAFE_URL = /^https:\/\/[^\s]+$/;

export function isSafeReferenceUrl(value: string): boolean {
  return SAFE_URL.test(value.trim());
}
