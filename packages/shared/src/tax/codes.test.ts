import { describe, expect, it } from "vitest";
import { taxCodeId, taxCodeOptions } from "./codes.js";
import { resolveTaxPlan } from "./rules.js";
import type { BuyerTaxContext, SellerTaxContext } from "./types.js";

function seller(
  country: string,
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

const buyer: BuyerTaxContext = {
  country: "DE",
  subdivision: null,
  postalCode: null,
  kind: "company",
  vatNumberCountry: "DE",
  treatment: "auto",
  exemptionReason: null,
  exemptions: [],
};

function options(s: SellerTaxContext, b: BuyerTaxContext = buyer) {
  const plan = resolveTaxPlan({ seller: s, buyer: b, onDate: "2026-12-14" });
  return taxCodeOptions({ seller: s, buyer: b, plan }).map(
    (option) => option.id,
  );
}

describe("tax codes offered per item", () => {
  it("puts the document's default first, then the country's choices, without duplicates", () => {
    expect(options(seller("FR"))).toEqual([
      "VAT:reverse_charge:0@DE",
      "VAT:standard:20@FR",
      "VAT:standard:8.5@FR",
      "VAT:outside_scope:0@DE",
      "VAT:exempt:0@FR",
    ]);
  });

  it("offers GST, every HST rate and the provincial combinations the lab registered", () => {
    const ids = options(
      seller("CA", {
        registrations: [
          {
            country: "CA",
            subdivision: "CA-QC",
            taxType: "QST",
            registrationNumber: "1234567890TQ0001",
            ratePercent: null,
            appliesToCalibration: true,
          },
        ],
      }),
      { ...buyer, country: "CA", subdivision: "CA-QC" },
    );
    expect(ids).toEqual([
      "GST:standard:5@CA+QST:standard:9.975@CA-QC",
      "GST:standard:5@CA",
      "HST:standard:13@CA-ON",
      "HST:standard:15@CA-NB",
      "HST:standard:14@CA-NS",
      "GST:zero_rated:0@CA",
      "GST:exempt:0@CA",
    ]);
  });

  it("offers a US lab its state rates, an exemption and no tax", () => {
    const ids = options(
      seller("US", {
        registrations: [
          {
            country: "US",
            subdivision: "US-NC",
            taxType: "US_SALES_TAX",
            registrationNumber: null,
            ratePercent: "7",
            appliesToCalibration: true,
          },
        ],
      }),
      { ...buyer, country: "US", subdivision: "US-NC" },
    );
    expect(ids).toEqual([
      "US_SALES_TAX:standard:7@US-NC",
      "US_SALES_TAX:exempt:0@US-NC",
      "none",
    ]);
  });

  it("gives a Brazilian lab a single 'no tax' code", () => {
    expect(options(seller("BR"), { ...buyer, country: "BR" })).toEqual([
      "none",
    ]);
  });

  it("builds stable ids from normalized rates", () => {
    expect(
      taxCodeId([
        {
          taxType: "IVA",
          category: "standard",
          ratePercent: "16.00",
          jurisdiction: "MX",
          exemptionReasonCode: null,
          exemptionText: null,
        },
      ]),
    ).toBe("IVA:standard:16@MX");
  });
});
