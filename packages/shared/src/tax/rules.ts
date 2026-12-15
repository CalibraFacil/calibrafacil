import {
  CANADIAN_PROVINCE_TAX,
  SPANISH_TERRITORIES_OUTSIDE_VAT,
  countryTaxProfile,
  effectiveTaxCountry,
  frenchOverseasRegion,
  isEuMemberState,
} from "./rates.js";
import type {
  BuyerTaxContext,
  CustomerTaxExemption,
  SellerTaxContext,
  TaxCategory,
  TaxLineSpec,
  TaxPlan,
  TaxType,
  TaxWarning,
} from "./types.js";

export const VATEX_REVERSE_CHARGE = "VATEX-EU-AE";
export const VATEX_OUTSIDE_SCOPE = "VATEX-EU-O";
export const VATEX_EXPORT = "VATEX-EU-G";
export const VATEX_EXEMPT = "VATEX-EU-E";

function line(
  taxType: TaxType,
  category: TaxCategory,
  ratePercent: string,
  jurisdiction: string | null,
  exemption: { code?: string | null; text?: string | null } = {},
): TaxLineSpec {
  return {
    taxType,
    category,
    ratePercent,
    jurisdiction,
    exemptionReasonCode: exemption.code ?? null,
    exemptionText: exemption.text ?? null,
  };
}

function upper(value: string | null | undefined): string | null {
  const code = (value ?? "").trim().toUpperCase();
  return code || null;
}

function isBusiness(buyer: BuyerTaxContext): boolean {
  return buyer.kind !== "person";
}

export function activeExemption(
  exemptions: readonly CustomerTaxExemption[],
  jurisdiction: string,
  onDate: string,
): { active: CustomerTaxExemption | null; expired: boolean } {
  const matching = exemptions.filter(
    (exemption) =>
      upper(exemption.jurisdiction) === jurisdiction ||
      upper(exemption.jurisdiction) === jurisdiction.split("-")[0],
  );
  const active =
    matching.find(
      (exemption) => !exemption.validUntil || exemption.validUntil >= onDate,
    ) ?? null;
  return { active, expired: active === null && matching.length > 0 };
}

type Resolution = {
  seller: SellerTaxContext;
  buyer: BuyerTaxContext;
  onDate: string;
};

function buyerCountryOf(input: Resolution, warnings: TaxWarning[]): string {
  const buyerCountry = upper(input.buyer.country);
  if (buyerCountry) return buyerCountry;
  warnings.push("buyer_country_missing");
  return effectiveTaxCountry(input.seller.country);
}

function exemptPlan(
  taxType: TaxType,
  jurisdiction: string | null,
  reason: string | null,
  warnings: TaxWarning[],
): TaxPlan {
  return {
    treatment: "exempt",
    jurisdiction,
    lines: [
      line(taxType, "exempt", "0", jurisdiction, {
        code: taxType === "VAT" ? VATEX_EXEMPT : null,
        text: reason,
      }),
    ],
    warnings,
  };
}

function vatPlan(input: Resolution): TaxPlan {
  const warnings: TaxWarning[] = [];
  const sellerCountry = effectiveTaxCountry(input.seller.country);
  const profile = countryTaxProfile(sellerCountry);
  const buyerCountry = buyerCountryOf(input, warnings);
  const buyer = input.buyer;
  const sellerInEu = isEuMemberState(sellerCountry);

  if (!input.seller.vatNumberCountry)
    warnings.push("seller_vat_number_missing");

  if (buyer.treatment === "exempt") {
    return exemptPlan("VAT", sellerCountry, buyer.exemptionReason, warnings);
  }

  const sellerSubdivision = upper(input.seller.subdivision);
  if (
    sellerCountry === "ES" &&
    sellerSubdivision &&
    SPANISH_TERRITORIES_OUTSIDE_VAT.includes(sellerSubdivision)
  ) {
    warnings.push("es_outside_vat_territory");
    return {
      treatment: "none",
      jurisdiction: sellerSubdivision,
      lines: [],
      warnings,
    };
  }
  const overseas =
    sellerCountry === "FR"
      ? frenchOverseasRegion(input.seller.postalCode)
      : null;
  if (overseas === "outside_vat") {
    warnings.push("fr_outside_vat_territory");
    return { treatment: "none", jurisdiction: "FR", lines: [], warnings };
  }

  const standardRate =
    overseas === "dom_reduced"
      ? (profile.options.find((option) => option.region === "FR-DOM")
          ?.ratePercent ?? "8.5")
      : (profile.options.find(
          (option) =>
            option.region !== null && option.region === sellerSubdivision,
        )?.ratePercent ??
        profile.standard?.ratePercent ??
        "0");

  const domestic: TaxPlan = {
    treatment: "domestic",
    jurisdiction: sellerSubdivision ?? sellerCountry,
    lines: [line("VAT", "standard", standardRate, sellerCountry)],
    warnings,
  };

  const crossBorder = buyerCountry !== sellerCountry;
  const forced = buyer.treatment;

  if (forced === "standard") return domestic;
  if (forced === "reverse_charge") {
    return {
      treatment: "reverse_charge",
      jurisdiction: buyerCountry,
      lines: [
        line("VAT", "reverse_charge", "0", buyerCountry, {
          code: VATEX_REVERSE_CHARGE,
        }),
      ],
      warnings: buyer.vatNumberCountry
        ? warnings
        : [...warnings, "buyer_vat_number_missing"],
    };
  }
  if (forced === "zero_rated") {
    return {
      treatment: "export",
      jurisdiction: buyerCountry,
      lines: [
        line("VAT", "outside_scope", "0", buyerCountry, {
          code: VATEX_OUTSIDE_SCOPE,
        }),
      ],
      warnings,
    };
  }

  if (!crossBorder || !isBusiness(buyer)) return domestic;

  const buyerInEu = isEuMemberState(buyerCountry);
  if (sellerInEu && buyerInEu) {
    if (!buyer.vatNumberCountry) {
      return {
        ...domestic,
        warnings: [...warnings, "buyer_vat_number_missing"],
      };
    }
    return {
      treatment: "reverse_charge",
      jurisdiction: buyerCountry,
      lines: [
        line("VAT", "reverse_charge", "0", buyerCountry, {
          code: VATEX_REVERSE_CHARGE,
        }),
      ],
      warnings,
    };
  }

  return {
    treatment: "export",
    jurisdiction: buyerCountry,
    lines: [
      line("VAT", "outside_scope", "0", buyerCountry, {
        code: VATEX_OUTSIDE_SCOPE,
      }),
    ],
    warnings,
  };
}

function canadianLines(
  province: string,
  seller: SellerTaxContext,
  warnings: TaxWarning[],
): TaxLineSpec[] {
  const rule = CANADIAN_PROVINCE_TAX[province];
  if (!rule) return [line("GST", "standard", "5", "CA")];
  if (rule.hst) return [line("HST", "standard", rule.hst, province)];
  const lines = [line("GST", "standard", "5", "CA")];
  const provincial = rule.provincial;
  if (!provincial) return lines;
  const registration = seller.registrations.find(
    (candidate) =>
      candidate.country === "CA" &&
      upper(candidate.subdivision) === province &&
      candidate.taxType === provincial.taxType,
  );
  if (!registration) {
    if (provincial.taxType === "QST")
      warnings.push("ca_qst_registration_missing");
    return lines;
  }
  if (!registration.appliesToCalibration) return lines;
  lines.push(
    line(
      provincial.taxType,
      "standard",
      registration.ratePercent ?? provincial.ratePercent,
      province,
    ),
  );
  return lines;
}

function canadaPlan(input: Resolution): TaxPlan {
  const warnings: TaxWarning[] = [];
  const buyer = input.buyer;
  const buyerCountry = buyerCountryOf(input, warnings);
  if (buyer.treatment === "exempt") {
    return exemptPlan("GST", "CA", buyer.exemptionReason, warnings);
  }
  if (
    buyer.treatment === "zero_rated" ||
    (buyerCountry !== "CA" && buyer.treatment !== "standard")
  ) {
    return {
      treatment: "export",
      jurisdiction: buyerCountry,
      lines: [line("GST", "zero_rated", "0", "CA")],
      warnings: [...warnings, "ca_zero_rating_conditions"],
    };
  }
  let province = buyerCountry === "CA" ? upper(buyer.subdivision) : null;
  if (!province) {
    warnings.push("buyer_subdivision_missing");
    province = upper(input.seller.subdivision);
  }
  const lines = province
    ? canadianLines(province, input.seller, warnings)
    : [line("GST", "standard", "5", "CA")];
  return {
    treatment: "domestic",
    jurisdiction: province ?? "CA",
    lines,
    warnings,
  };
}

function unitedStatesPlan(input: Resolution): TaxPlan {
  const warnings: TaxWarning[] = [];
  const buyer = input.buyer;
  const buyerCountry = buyerCountryOf(input, warnings);
  if (buyerCountry !== "US") {
    return {
      treatment: "none",
      jurisdiction: buyerCountry,
      lines: [],
      warnings,
    };
  }
  let state = upper(buyer.subdivision);
  if (!state) {
    warnings.push("buyer_subdivision_missing");
    state = upper(input.seller.subdivision);
  }
  if (!state)
    return { treatment: "none", jurisdiction: "US", lines: [], warnings };
  const registration = input.seller.registrations.find(
    (candidate) =>
      candidate.country === "US" &&
      upper(candidate.subdivision) === state &&
      candidate.taxType === "US_SALES_TAX",
  );
  if (!registration) {
    warnings.push("us_not_registered_in_state");
    return { treatment: "none", jurisdiction: state, lines: [], warnings };
  }
  if (!registration.appliesToCalibration) {
    warnings.push("us_calibration_not_taxable_in_state");
    return { treatment: "none", jurisdiction: state, lines: [], warnings };
  }
  const exemption = activeExemption(buyer.exemptions, state, input.onDate);
  if (exemption.active) {
    return {
      treatment: "exempt",
      jurisdiction: state,
      lines: [
        line("US_SALES_TAX", "exempt", "0", state, {
          text: `Exemption certificate ${exemption.active.certificateNumber}`,
        }),
      ],
      warnings,
    };
  }
  if (exemption.expired) warnings.push("us_exemption_expired");
  if (buyer.treatment === "exempt") {
    return exemptPlan("US_SALES_TAX", state, buyer.exemptionReason, warnings);
  }
  if (!registration.ratePercent) warnings.push("us_rate_missing");
  return {
    treatment: "domestic",
    jurisdiction: state,
    lines: [
      line("US_SALES_TAX", "standard", registration.ratePercent ?? "0", state),
    ],
    warnings,
  };
}

function mexicoPlan(input: Resolution): TaxPlan {
  const warnings: TaxWarning[] = [];
  const buyer = input.buyer;
  const buyerCountry = buyerCountryOf(input, warnings);
  if (buyer.treatment === "exempt") {
    return exemptPlan("IVA", "MX", buyer.exemptionReason, warnings);
  }
  if (
    buyer.treatment === "zero_rated" ||
    (buyerCountry !== "MX" &&
      isBusiness(buyer) &&
      buyer.treatment !== "standard")
  ) {
    return {
      treatment: "export",
      jurisdiction: buyerCountry,
      lines: [line("IVA", "zero_rated", "0", "MX")],
      warnings: [...warnings, "mx_export_conditions"],
    };
  }
  return {
    treatment: "domestic",
    jurisdiction: "MX",
    lines: [line("IVA", "standard", "16", "MX")],
    warnings,
  };
}

export function resolveTaxPlan(input: {
  seller: SellerTaxContext;
  buyer: BuyerTaxContext;
  onDate: string;
}): TaxPlan {
  const system = countryTaxProfile(input.seller.country).system;
  if (system === "vat") return vatPlan(input);
  if (system === "ca") return canadaPlan(input);
  if (system === "us") return unitedStatesPlan(input);
  if (system === "mx") return mexicoPlan(input);
  const sellerCountry = effectiveTaxCountry(input.seller.country);
  return {
    treatment: "none",
    jurisdiction: null,
    lines: [],
    warnings: sellerCountry === "BR" ? [] : ["seller_tax_rules_unavailable"],
  };
}
