import { countryTaxProfile, effectiveTaxCountry } from "./rates.js";
import type { TaxCategory } from "./types.js";

export const LEGAL_MENTION_KEYS = [
  "reverse_charge",
  "outside_scope",
  "zero_rated_export",
  "fr_late_payment",
  "fr_no_early_payment_discount",
  "fr_operation_category",
] as const;

export type LegalMentionKey = (typeof LEGAL_MENTION_KEYS)[number];

export type LegalMentionDefault = {
  text: string;
  confidence: "H" | "M" | "L";
  source: string;
};

const REVERSE_CHARGE: Readonly<Record<string, LegalMentionDefault>> = {
  PL: {
    text: "Odwrotne obciążenie / Reverse charge",
    confidence: "H",
    source: "pl.md §3",
  },
  ES: {
    text: "Inversión del sujeto pasivo / Reverse charge",
    confidence: "H",
    source: "es.md §3 (exact words required)",
  },
  BE: {
    text: "Autoliquidation / Verlegging van heffing / Reverse charge",
    confidence: "M",
    source: "be.md §3.2",
  },
  NL: {
    text: "Btw verlegd / Reverse charge",
    confidence: "M",
    source: "nl.md §3",
  },
  FR: {
    text: "Autoliquidation / Reverse charge",
    confidence: "M",
    source: "fr.md §3.1",
  },
  DE: {
    text: "Steuerschuldnerschaft des Leistungsempfängers / Reverse charge",
    confidence: "M",
    source: "de.md §3",
  },
  AT: {
    text: "Übergang der Steuerschuld auf den Leistungsempfänger / Reverse charge",
    confidence: "L",
    source: "at.md §3 (wording not verified)",
  },
  IT: {
    text: "Inversione contabile / Reverse charge",
    confidence: "L",
    source: "international.md §a2",
  },
  PT: {
    text: "Autoliquidação / Reverse charge",
    confidence: "L",
    source: "international.md §a2, pt.md §3",
  },
  IE: { text: "Reverse charge applies", confidence: "H", source: "ie.md §3" },
};

const REVERSE_CHARGE_FALLBACK: LegalMentionDefault = {
  text: "Reverse charge",
  confidence: "H",
  source: "international.md §a2 (Directive mention)",
};

const OUTSIDE_SCOPE: Readonly<Record<string, LegalMentionDefault>> = {
  FR: {
    text: "TVA non applicable : prestation de services à un preneur établi hors de l'Union européenne",
    confidence: "L",
    source:
      "fr.md §3.1-§3.2; research wording cites the tax-code article, the plain mention is allowed for exemptions (Directive invoice-content rule); confirm",
  },
  DE: {
    text: "Nicht im Inland steuerbare Leistung (Leistungsort im Drittland) / VAT not applicable: services supplied to a business established outside the EU",
    confidence: "M",
    source:
      "de.md §3 (B2B place-of-supply rule; the plain mention is the usual wording, no statute citation required)",
  },
  AT: {
    text: "Nicht im Inland steuerbare Leistung (Leistungsort im Drittland) / VAT not applicable: services supplied to a business established outside the EU",
    confidence: "L",
    source: "at.md §3 (wording not verified; same rule as DE)",
  },
  GB: {
    text: "Outside the scope of UK VAT",
    confidence: "M",
    source: "gb.md §3",
  },
};

const OUTSIDE_SCOPE_FALLBACK: LegalMentionDefault = {
  text: "VAT not applicable: services supplied to a business established outside the EU",
  confidence: "L",
  source:
    "international.md §a1 (Art. 44 B2B rule); national wording not researched",
};

const ZERO_RATED_EXPORT: Readonly<Record<string, LegalMentionDefault>> = {
  CA: {
    text: "Zero-rated: service on goods temporarily imported for the service and exported again",
    confidence: "M",
    source: "ca.md §3 (CRA GST/HST Memorandum 4-5-3)",
  },
  MX: {
    text: "IVA tasa 0%: exportación de servicios",
    confidence: "L",
    source: "mx.md §3 (confirm the export conditions with a contador)",
  },
};

const FRENCH_MENTIONS: Readonly<
  Record<
    | "fr_late_payment"
    | "fr_no_early_payment_discount"
    | "fr_operation_category",
    LegalMentionDefault
  >
> = {
  fr_late_payment: {
    text: "En cas de retard de paiement, des pénalités de retard sont exigibles au taux de refinancement de la BCE majoré de 10 points, ainsi qu'une indemnité forfaitaire pour frais de recouvrement de 40 €.",
    confidence: "M",
    source:
      "fr.md §3.1 (late-payment rate and €40 recovery indemnity mandatory; default rate per commercial code)",
  },
  fr_no_early_payment_discount: {
    text: "Pas d'escompte pour paiement anticipé.",
    confidence: "M",
    source: "fr.md §3.1 (early-payment terms or a no-discount statement)",
  },
  fr_operation_category: {
    text: "Catégorie de l'opération : prestation de services",
    confidence: "H",
    source: "fr.md §3.1 (new mention since 2026-09-01)",
  },
};

export function defaultLegalMention(
  key: LegalMentionKey,
  sellerCountry: string | null | undefined,
): LegalMentionDefault | null {
  const country = effectiveTaxCountry(sellerCountry);
  if (key === "reverse_charge")
    return REVERSE_CHARGE[country] ?? REVERSE_CHARGE_FALLBACK;
  if (key === "outside_scope")
    return OUTSIDE_SCOPE[country] ?? OUTSIDE_SCOPE_FALLBACK;
  if (key === "zero_rated_export") return ZERO_RATED_EXPORT[country] ?? null;
  if (country !== "FR") return null;
  return FRENCH_MENTIONS[key];
}

export function applicableMentionKeys(
  sellerCountry: string | null | undefined,
): LegalMentionKey[] {
  const country = effectiveTaxCountry(sellerCountry);
  const system = countryTaxProfile(country).system;
  if (system === "vat") {
    return LEGAL_MENTION_KEYS.filter(
      (key) => key !== "zero_rated_export" && defaultLegalMention(key, country),
    );
  }
  if (system === "ca" || system === "mx") return ["zero_rated_export"];
  return [];
}

export type LegalMention = { key: string; text: string };

export function documentLegalMentions(input: {
  sellerCountry: string | null | undefined;
  categories: readonly TaxCategory[];
  exemptionTexts: readonly string[];
  overrides: Readonly<Partial<Record<string, string>>>;
}): LegalMention[] {
  const country = effectiveTaxCountry(input.sellerCountry);
  const mentions: LegalMention[] = [];
  const add = (key: LegalMentionKey) => {
    const override = input.overrides[key]?.trim();
    const fallback = defaultLegalMention(key, country)?.text;
    const text = override || fallback;
    if (text) mentions.push({ key, text });
  };
  if (input.categories.includes("reverse_charge")) add("reverse_charge");
  if (input.categories.includes("outside_scope")) add("outside_scope");
  if (input.categories.includes("zero_rated")) add("zero_rated_export");
  for (const text of new Set(
    input.exemptionTexts.map((value) => value.trim()),
  )) {
    if (text) mentions.push({ key: "exemption", text });
  }
  if (country === "FR") {
    add("fr_operation_category");
    add("fr_no_early_payment_discount");
    add("fr_late_payment");
  }
  return mentions;
}
