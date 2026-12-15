import { describe, expect, it } from "vitest";
import { requiredTaxCurrency } from "./rates.js";
import { resolveTaxPlan } from "./rules.js";
import type {
  BuyerTaxContext,
  LabTaxRegistration,
  SellerTaxContext,
} from "./types.js";

function seller(
  country: string | null,
  overrides: Partial<SellerTaxContext> = {},
): SellerTaxContext {
  return {
    country,
    subdivision: null,
    postalCode: null,
    vatNumberCountry: country,
    registrations: [],
    ...overrides,
  };
}

function buyer(
  country: string | null,
  overrides: Partial<BuyerTaxContext> = {},
): BuyerTaxContext {
  return {
    country,
    subdivision: null,
    postalCode: null,
    kind: "company",
    vatNumberCountry: null,
    treatment: "auto",
    exemptionReason: null,
    exemptions: [],
    ...overrides,
  };
}

function registration(
  overrides: Partial<LabTaxRegistration> &
    Pick<LabTaxRegistration, "country" | "taxType">,
): LabTaxRegistration {
  return {
    subdivision: null,
    registrationNumber: null,
    ratePercent: null,
    appliesToCalibration: true,
    ...overrides,
  };
}

const ON = "2026-12-14";

function plan(s: SellerTaxContext, b: BuyerTaxContext) {
  return resolveTaxPlan({ seller: s, buyer: b, onDate: ON });
}

function rates(s: SellerTaxContext, b: BuyerTaxContext) {
  return plan(s, b).lines.map(
    (line) => `${line.taxType} ${line.category} ${line.ratePercent}`,
  );
}

describe("Brazil keeps today's behaviour", () => {
  it("puts no tax line on a Brazilian lab's document, with or without a country", () => {
    for (const country of ["BR", null]) {
      const result = plan(seller(country), buyer("BR"));
      expect(result.treatment).toBe("none");
      expect(result.lines).toEqual([]);
      expect(result.warnings).toEqual([]);
    }
  });

  it("does not turn a foreign customer of a Brazilian lab into a VAT case", () => {
    expect(
      plan(seller("BR"), buyer("FR", { vatNumberCountry: "FR" })).lines,
    ).toEqual([]);
  });
});

describe("EU VAT", () => {
  it("charges the seller's standard rate domestically", () => {
    expect(rates(seller("FR"), buyer("FR"))).toEqual(["VAT standard 20"]);
    expect(rates(seller("DE"), buyer("DE"))).toEqual(["VAT standard 19"]);
    expect(rates(seller("AT"), buyer("AT"))).toEqual(["VAT standard 20"]);
    expect(rates(seller("BE"), buyer("BE"))).toEqual(["VAT standard 21"]);
    expect(rates(seller("NL"), buyer("NL"))).toEqual(["VAT standard 21"]);
    expect(rates(seller("IT"), buyer("IT"))).toEqual(["VAT standard 22"]);
    expect(rates(seller("PT"), buyer("PT"))).toEqual(["VAT standard 23"]);
    expect(rates(seller("ES"), buyer("ES"))).toEqual(["VAT standard 21"]);
    expect(rates(seller("IE"), buyer("IE"))).toEqual(["VAT standard 23"]);
    expect(rates(seller("PL"), buyer("PL"))).toEqual(["VAT standard 23"]);
  });

  it("reverse-charges a business in another member state that gave its VAT number", () => {
    const result = plan(seller("FR"), buyer("DE", { vatNumberCountry: "DE" }));
    expect(result.treatment).toBe("reverse_charge");
    expect(result.jurisdiction).toBe("DE");
    expect(result.lines).toEqual([
      {
        taxType: "VAT",
        category: "reverse_charge",
        ratePercent: "0",
        jurisdiction: "DE",
        exemptionReasonCode: "VATEX-EU-AE",
        exemptionText: null,
      },
    ]);
  });

  it("charges domestic VAT and warns when the EU business customer gave no VAT number", () => {
    const result = plan(seller("IE"), buyer("NL"));
    expect(result.treatment).toBe("domestic");
    expect(rates(seller("IE"), buyer("NL"))).toEqual(["VAT standard 23"]);
    expect(result.warnings).toContain("buyer_vat_number_missing");
  });

  it("charges the seller's VAT to a consumer in another member state", () => {
    expect(rates(seller("DE"), buyer("FR", { kind: "person" }))).toEqual([
      "VAT standard 19",
    ]);
  });

  it("puts a business outside the EU outside the scope", () => {
    const result = plan(seller("FR"), buyer("US"));
    expect(result.treatment).toBe("export");
    expect(rates(seller("FR"), buyer("US"))).toEqual(["VAT outside_scope 0"]);
    expect(rates(seller("DE"), buyer("GB"))).toEqual(["VAT outside_scope 0"]);
  });

  it("follows the customer's forced treatment", () => {
    expect(rates(seller("FR"), buyer("DE", { treatment: "standard" }))).toEqual(
      ["VAT standard 20"],
    );
    expect(
      rates(
        seller("FR"),
        buyer("FR", { treatment: "exempt", exemptionReason: "Art." }),
      ),
    ).toEqual(["VAT exempt 0"]);
    expect(
      rates(
        seller("FR"),
        buyer("CH", { kind: "person", treatment: "zero_rated" }),
      ),
    ).toEqual(["VAT outside_scope 0"]);
    const forced = plan(
      seller("ES"),
      buyer("PT", { treatment: "reverse_charge" }),
    );
    expect(forced.treatment).toBe("reverse_charge");
    expect(forced.warnings).toContain("buyer_vat_number_missing");
  });

  it("applies the regional rates where the seller is (Madeira, Azores, French overseas)", () => {
    expect(rates(seller("PT", { subdivision: "PT-30" }), buyer("PT"))).toEqual([
      "VAT standard 22",
    ]);
    expect(rates(seller("PT", { subdivision: "PT-20" }), buyer("PT"))).toEqual([
      "VAT standard 16",
    ]);
    expect(rates(seller("FR", { postalCode: "97400" }), buyer("FR"))).toEqual([
      "VAT standard 8.5",
    ]);
    const guyane = plan(seller("FR", { postalCode: "97300" }), buyer("FR"));
    expect(guyane.lines).toEqual([]);
    expect(guyane.warnings).toContain("fr_outside_vat_territory");
  });

  it("puts the Canary Islands, Ceuta and Melilla outside Spanish VAT", () => {
    for (const subdivision of ["ES-GC", "ES-TF", "ES-CE", "ES-ML"]) {
      const result = plan(seller("ES", { subdivision }), buyer("ES"));
      expect(result.lines).toEqual([]);
      expect(result.warnings).toContain("es_outside_vat_territory");
    }
  });

  it("warns when the lab itself has no VAT number", () => {
    expect(
      plan(seller("FR", { vatNumberCountry: null }), buyer("FR")).warnings,
    ).toContain("seller_vat_number_missing");
  });

  it("assumes a domestic customer and warns when the customer's country is unknown", () => {
    const result = plan(seller("NL"), buyer(null));
    expect(result.warnings).toContain("buyer_country_missing");
    expect(rates(seller("NL"), buyer(null))).toEqual(["VAT standard 21"]);
  });
});

describe("United Kingdom", () => {
  it("charges 20% at home and nothing to a business abroad (outside the scope, no reverse charge)", () => {
    expect(rates(seller("GB"), buyer("GB"))).toEqual(["VAT standard 20"]);
    const abroad = plan(seller("GB"), buyer("FR", { vatNumberCountry: "FR" }));
    expect(abroad.treatment).toBe("export");
    expect(
      rates(seller("GB"), buyer("FR", { vatNumberCountry: "FR" })),
    ).toEqual(["VAT outside_scope 0"]);
  });

  it("shows the VAT total in sterling when invoicing in another currency, and euros for IE, ES, BE", () => {
    expect(requiredTaxCurrency("GB", "EUR")).toBe("GBP");
    expect(requiredTaxCurrency("GB", "GBP")).toBeNull();
    expect(requiredTaxCurrency("IE", "USD")).toBe("EUR");
    expect(requiredTaxCurrency("IE", "EUR")).toBeNull();
    expect(requiredTaxCurrency("ES", "USD")).toBe("EUR");
    expect(requiredTaxCurrency("BE", "GBP")).toBe("EUR");
    expect(requiredTaxCurrency("FR", "USD")).toBeNull();
    expect(requiredTaxCurrency("BR", "USD")).toBeNull();
  });
});

describe("Canada", () => {
  const qstRegistered = seller("CA", {
    subdivision: "CA-QC",
    registrations: [
      registration({ country: "CA", subdivision: "CA-QC", taxType: "QST" }),
    ],
  });

  it("charges GST + QST to a Quebec customer when the lab is QST-registered", () => {
    expect(rates(qstRegistered, buyer("CA", { subdivision: "CA-QC" }))).toEqual(
      ["GST standard 5", "QST standard 9.975"],
    );
  });

  it("charges only GST and warns when the lab has no QST registration", () => {
    const result = plan(
      seller("CA", { subdivision: "CA-ON" }),
      buyer("CA", { subdivision: "CA-QC" }),
    );
    expect(rates(seller("CA"), buyer("CA", { subdivision: "CA-QC" }))).toEqual([
      "GST standard 5",
    ]);
    expect(result.warnings).toContain("ca_qst_registration_missing");
  });

  it("charges HST by the customer's province", () => {
    expect(rates(seller("CA"), buyer("CA", { subdivision: "CA-ON" }))).toEqual([
      "HST standard 13",
    ]);
    expect(rates(seller("CA"), buyer("CA", { subdivision: "CA-NS" }))).toEqual([
      "HST standard 14",
    ]);
    expect(rates(seller("CA"), buyer("CA", { subdivision: "CA-NB" }))).toEqual([
      "HST standard 15",
    ]);
    expect(rates(seller("CA"), buyer("CA", { subdivision: "CA-AB" }))).toEqual([
      "GST standard 5",
    ]);
  });

  it("adds PST only where the lab registered and said it applies to calibration", () => {
    const bc = buyer("CA", { subdivision: "CA-BC" });
    expect(rates(seller("CA"), bc)).toEqual(["GST standard 5"]);
    expect(
      rates(
        seller("CA", {
          registrations: [
            registration({
              country: "CA",
              subdivision: "CA-BC",
              taxType: "PST",
            }),
          ],
        }),
        bc,
      ),
    ).toEqual(["GST standard 5", "PST standard 7"]);
    expect(
      rates(
        seller("CA", {
          registrations: [
            registration({
              country: "CA",
              subdivision: "CA-BC",
              taxType: "PST",
              appliesToCalibration: false,
            }),
          ],
        }),
        bc,
      ),
    ).toEqual(["GST standard 5"]);
    expect(
      rates(
        seller("CA", {
          registrations: [
            registration({
              country: "CA",
              subdivision: "CA-SK",
              taxType: "PST",
              ratePercent: "6",
            }),
          ],
        }),
        buyer("CA", { subdivision: "CA-SK" }),
      ),
    ).toEqual(["GST standard 5", "PST standard 6"]);
  });

  it("zero-rates a customer outside Canada and flags the conditions", () => {
    const result = plan(seller("CA"), buyer("US"));
    expect(result.treatment).toBe("export");
    expect(rates(seller("CA"), buyer("US"))).toEqual(["GST zero_rated 0"]);
    expect(result.warnings).toContain("ca_zero_rating_conditions");
  });

  it("falls back to the lab's province and warns when the customer has none", () => {
    const result = plan(seller("CA", { subdivision: "CA-ON" }), buyer("CA"));
    expect(result.warnings).toContain("buyer_subdivision_missing");
    expect(rates(seller("CA", { subdivision: "CA-ON" }), buyer("CA"))).toEqual([
      "HST standard 13",
    ]);
  });
});

describe("United States", () => {
  const nc = registration({
    country: "US",
    subdivision: "US-NC",
    taxType: "US_SALES_TAX",
    ratePercent: "7",
  });

  it("charges the state rate the lab keeps when calibration is taxable there", () => {
    const result = plan(
      seller("US", { registrations: [nc] }),
      buyer("US", { subdivision: "US-NC" }),
    );
    expect(result.treatment).toBe("domestic");
    expect(result.jurisdiction).toBe("US-NC");
    expect(
      result.lines.map(
        (line) => `${line.taxType} ${line.ratePercent} ${line.jurisdiction}`,
      ),
    ).toEqual(["US_SALES_TAX 7 US-NC"]);
  });

  it("charges nothing where the lab is not registered or calibration is not taxable", () => {
    const unregistered = plan(
      seller("US", { registrations: [nc] }),
      buyer("US", { subdivision: "US-TX" }),
    );
    expect(unregistered.lines).toEqual([]);
    expect(unregistered.warnings).toContain("us_not_registered_in_state");
    const notTaxable = plan(
      seller("US", {
        registrations: [
          registration({
            country: "US",
            subdivision: "US-TX",
            taxType: "US_SALES_TAX",
            ratePercent: "6.25",
            appliesToCalibration: false,
          }),
        ],
      }),
      buyer("US", { subdivision: "US-TX" }),
    );
    expect(notTaxable.lines).toEqual([]);
    expect(notTaxable.warnings).toContain(
      "us_calibration_not_taxable_in_state",
    );
  });

  it("exempts a customer with a valid certificate for that state, and taxes after it expires", () => {
    const certificate = {
      jurisdiction: "US-NC",
      certificateNumber: "E-595E-1",
      validUntil: "2027-06-30",
    };
    const exempt = plan(
      seller("US", { registrations: [nc] }),
      buyer("US", { subdivision: "US-NC", exemptions: [certificate] }),
    );
    expect(exempt.treatment).toBe("exempt");
    expect(exempt.lines[0]?.category).toBe("exempt");
    expect(exempt.lines[0]?.exemptionText).toBe(
      "Exemption certificate E-595E-1",
    );
    const expired = plan(
      seller("US", { registrations: [nc] }),
      buyer("US", {
        subdivision: "US-NC",
        exemptions: [{ ...certificate, validUntil: "2026-01-31" }],
      }),
    );
    expect(expired.treatment).toBe("domestic");
    expect(expired.warnings).toContain("us_exemption_expired");
    const otherState = plan(
      seller("US", { registrations: [nc] }),
      buyer("US", {
        subdivision: "US-NC",
        exemptions: [{ ...certificate, jurisdiction: "US-SC" }],
      }),
    );
    expect(otherState.treatment).toBe("domestic");
  });

  it("warns when the state registration has no rate", () => {
    const result = plan(
      seller("US", {
        registrations: [
          registration({
            country: "US",
            subdivision: "US-NC",
            taxType: "US_SALES_TAX",
          }),
        ],
      }),
      buyer("US", { subdivision: "US-NC" }),
    );
    expect(result.warnings).toContain("us_rate_missing");
  });

  it("puts no sales tax on a customer abroad", () => {
    expect(
      plan(seller("US", { registrations: [nc] }), buyer("CA")).lines,
    ).toEqual([]);
  });
});

describe("Mexico", () => {
  it("defaults to IVA 16% at home and 0% for a business abroad, flagging the export conditions", () => {
    expect(rates(seller("MX"), buyer("MX"))).toEqual(["IVA standard 16"]);
    const abroad = plan(seller("MX"), buyer("US"));
    expect(rates(seller("MX"), buyer("US"))).toEqual(["IVA zero_rated 0"]);
    expect(abroad.warnings).toContain("mx_export_conditions");
    expect(rates(seller("MX"), buyer("US", { kind: "person" }))).toEqual([
      "IVA standard 16",
    ]);
  });
});

describe("countries without rules", () => {
  it("adds no line and says so", () => {
    const result = plan(seller("JP"), buyer("JP"));
    expect(result.lines).toEqual([]);
    expect(result.warnings).toEqual(["seller_tax_rules_unavailable"]);
  });
});
