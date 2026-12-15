export const EINVOICE_PROBLEM_CODES = [
  "document_not_issued",
  "format_not_offered",
  "seller_country_missing",
  "buyer_country_missing",
  "seller_vat_missing",
  "buyer_vat_missing",
  "seller_address_incomplete",
  "buyer_address_incomplete",
  "seller_electronic_address_missing",
  "buyer_electronic_address_missing",
  "buyer_reference_missing",
  "buyer_or_order_reference_missing",
  "seller_contact_missing",
  "bank_account_missing",
  "line_tax_missing",
  "line_multiple_taxes",
  "tax_not_vat",
  "outside_scope_mixed",
  "tax_currency_amount_missing",
  "totals_inconsistent",
  "credit_note_reference_missing",
] as const;

export type EInvoiceProblemCode = (typeof EINVOICE_PROBLEM_CODES)[number];

export type EInvoiceProblem = {
  code: EInvoiceProblemCode;
  line: number | null;
};

export function problem(
  code: EInvoiceProblemCode,
  line: number | null = null,
): EInvoiceProblem {
  return { code, line };
}

export function uniqueProblems(
  problems: readonly EInvoiceProblem[],
): EInvoiceProblem[] {
  const seen = new Set<string>();
  const unique: EInvoiceProblem[] = [];
  for (const entry of problems) {
    const key = `${entry.code}:${entry.line ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(entry);
  }
  return unique;
}
