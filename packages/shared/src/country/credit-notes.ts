export const CREDIT_NOTE_INSTRUMENTS = [
  "credit_note",
  "credit_statement",
] as const;

export type CreditNoteInstrument = (typeof CREDIT_NOTE_INSTRUMENTS)[number];

export const CREDIT_NOTE_REFUSALS = [
  "nfse_cancel_substitute",
  "cfdi_egreso",
] as const;

export type CreditNoteRefusal = (typeof CREDIT_NOTE_REFUSALS)[number];

export type CreditNoteAllowedRule = {
  allowed: true;
  instrument: CreditNoteInstrument;
  series: string;
  voidIssued: boolean;
};

export type CreditNoteRefusedRule = {
  allowed: false;
  refusal: CreditNoteRefusal;
};

export type CreditNoteRule = CreditNoteAllowedRule | CreditNoteRefusedRule;

function creditNote(series: string, voidIssued: boolean): CreditNoteRule {
  return { allowed: true, instrument: "credit_note", series, voidIssued };
}

function creditStatement(series: string): CreditNoteRule {
  return {
    allowed: true,
    instrument: "credit_statement",
    series,
    voidIssued: true,
  };
}

export const CREDIT_NOTE_RULES = {
  BR: { allowed: false, refusal: "nfse_cancel_substitute" },
  MX: { allowed: false, refusal: "cfdi_egreso" },
  CA: creditNote("CN", true),
  US: creditNote("CM", true),
  GB: creditNote("CN", false),
  IE: creditNote("CN", false),
  FR: creditNote("AV", false),
  DE: creditNote("RK", false),
  AT: creditNote("RK", false),
  NL: creditNote("CN", false),
  BE: creditStatement("CN"),
  ES: creditStatement("R"),
  IT: creditStatement("NC"),
  PT: creditStatement("NC"),
  PL: creditStatement("KOR"),
} as const satisfies Readonly<Record<string, CreditNoteRule>>;

type CreditRuleCountry = keyof typeof CREDIT_NOTE_RULES;

const DEFAULT_CREDIT_NOTE_RULE: CreditNoteRule = creditStatement("CN");

function creditCountry(country: string | null | undefined): string {
  const code = (country ?? "").trim().toUpperCase();
  return code || "BR";
}

function isRuleCountry(code: string): code is CreditRuleCountry {
  return Object.hasOwn(CREDIT_NOTE_RULES, code);
}

export function creditNoteRuleFor(
  country: string | null | undefined,
): CreditNoteRule {
  const code = creditCountry(country);
  return isRuleCountry(code)
    ? CREDIT_NOTE_RULES[code]
    : DEFAULT_CREDIT_NOTE_RULE;
}

export function creditNoteNumber(
  series: string,
  year: number,
  sequence: number,
): string {
  return `${series}-${year}-${sequence.toString().padStart(4, "0")}`;
}

export function creditNoteNumberPrefix(series: string, year: number): string {
  return `${series}-${year}-`;
}
