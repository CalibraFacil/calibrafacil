import {
  NFSE_CERTIFICATE_REFUSALS,
  NFSE_IBSCBS_GAPS,
} from "@calibra-facil/schemas";
import { z } from "zod";

export const NFSE_PLAIN_BLOCKER_CODES = [
  "profile_missing",
  "emitter_cnpj_missing",
  "certificate_missing",
  "production_not_enabled",
  "currency_not_brl",
  "substitute_not_linked",
  "already_linked",
  "nothing_to_invoice",
  "material_lines",
  "lines_without_codes",
  "discount_with_mixed_codes",
  "amount_not_positive",
  "negative_lines",
  "total_mismatch",
  "provider_cnpj_invalid",
  "provider_not_in_simples",
  "provider_municipality_unknown",
  "simples_regime_missing",
  "series_out_of_range",
  "number_invalid",
  "competence_date_invalid",
  "competence_after_issue",
  "competence_requires_ibscbs",
  "nbs_required_with_ibscbs",
  "ibscbs_operation_invalid",
  "ibscbs_classification_invalid",
  "ibscbs_simples_regime_missing",
  "simples_activity_missing",
  "simples_activity_mismatch",
  "customer_tax_id_invalid",
  "customer_name_missing",
  "customer_address_incomplete",
  "customer_address_required_for_retention",
  "national_tax_code_invalid",
  "description_missing",
  "discount_exceeds_amount",
  "retention_rate_missing",
  "retention_not_allowed_for_mei",
  "retention_outside_incidence",
] as const;
export type NfsePlainBlockerCode = (typeof NFSE_PLAIN_BLOCKER_CODES)[number];

export const nfseIssueBlockerSchema = z.discriminatedUnion("code", [
  z.object({ code: z.enum(NFSE_PLAIN_BLOCKER_CODES) }),
  z.object({
    code: z.literal("certificate_refused"),
    refusal: z.enum(NFSE_CERTIFICATE_REFUSALS),
  }),
  z.object({
    code: z.literal("place_municipality_unknown"),
    servicePlace: z.enum(["provider", "customer"]).nullable(),
  }),
  z.object({
    code: z.literal("erp_issues_notes"),
    erpName: z.string(),
    scope: z.enum(["unit", "all_units"]),
    unitName: z.string().nullable(),
  }),
  z.object({
    code: z.literal("ibscbs_settings_incomplete"),
    gaps: z.array(z.enum(NFSE_IBSCBS_GAPS)),
  }),
]);
export type NfseIssueBlocker = z.infer<typeof nfseIssueBlockerSchema>;
export type NfseIssueBlockerCode = NfseIssueBlocker["code"];
