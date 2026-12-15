import { describe, expect, it } from "vitest";
import { findClauseCitation } from "../clause-citations.js";
import {
  LEGAL_MENTION_KEYS,
  applicableMentionKeys,
  defaultLegalMention,
  documentLegalMentions,
} from "./mentions.js";

describe("legal mentions on billing documents", () => {
  it("prints the seller country's reverse-charge wording with the English mention beside it", () => {
    const expected: Record<string, string> = {
      PL: "Odwrotne obciążenie / Reverse charge",
      ES: "Inversión del sujeto pasivo / Reverse charge",
      BE: "Autoliquidation / Verlegging van heffing / Reverse charge",
      NL: "Btw verlegd / Reverse charge",
      FR: "Autoliquidation / Reverse charge",
      DE: "Steuerschuldnerschaft des Leistungsempfängers / Reverse charge",
      IE: "Reverse charge applies",
    };
    for (const [country, text] of Object.entries(expected)) {
      expect(
        defaultLegalMention("reverse_charge", country)?.text,
        country,
      ).toBe(text);
    }
  });

  it("adds France's mandatory mentions to every French document", () => {
    const mentions = documentLegalMentions({
      sellerCountry: "FR",
      categories: ["standard"],
      exemptionTexts: [],
      overrides: {},
    });
    expect(mentions.map((mention) => mention.key)).toEqual([
      "fr_operation_category",
      "fr_no_early_payment_discount",
      "fr_late_payment",
    ]);
    expect(mentions.at(-1)?.text).toContain("40 €");
  });

  it("prints nothing extra on a Brazilian or domestic US document", () => {
    for (const country of ["BR", "US", null]) {
      expect(
        documentLegalMentions({
          sellerCountry: country,
          categories: ["standard"],
          exemptionTexts: [],
          overrides: {},
        }),
      ).toEqual([]);
    }
  });

  it("uses the lab's own wording when it edited a mention, and the default when it cleared it", () => {
    const mentions = documentLegalMentions({
      sellerCountry: "DE",
      categories: ["reverse_charge"],
      exemptionTexts: [],
      overrides: {
        reverse_charge:
          "Steuerschuldnerschaft des Leistungsempfängers (Reverse charge)",
      },
    });
    expect(mentions).toEqual([
      {
        key: "reverse_charge",
        text: "Steuerschuldnerschaft des Leistungsempfängers (Reverse charge)",
      },
    ]);
    expect(
      documentLegalMentions({
        sellerCountry: "DE",
        categories: ["reverse_charge"],
        exemptionTexts: [],
        overrides: { reverse_charge: "   " },
      })[0]?.text,
    ).toBe("Steuerschuldnerschaft des Leistungsempfängers / Reverse charge");
  });

  it("prints each exemption text once, and the export mention for Canada", () => {
    expect(
      documentLegalMentions({
        sellerCountry: "US",
        categories: ["exempt"],
        exemptionTexts: [
          "Exemption certificate A1",
          "Exemption certificate A1",
        ],
        overrides: {},
      }),
    ).toEqual([{ key: "exemption", text: "Exemption certificate A1" }]);
    expect(
      documentLegalMentions({
        sellerCountry: "CA",
        categories: ["zero_rated"],
        exemptionTexts: [],
        overrides: {},
      })[0]?.key,
    ).toBe("zero_rated_export");
  });

  it("lists which mentions a lab may edit, per country", () => {
    expect(applicableMentionKeys("BR")).toEqual([]);
    expect(applicableMentionKeys("US")).toEqual([]);
    expect(applicableMentionKeys("CA")).toEqual(["zero_rated_export"]);
    expect(applicableMentionKeys("DE")).toEqual([
      "reverse_charge",
      "outside_scope",
    ]);
    expect(applicableMentionKeys("FR")).toEqual([
      "reverse_charge",
      "outside_scope",
      "fr_late_payment",
      "fr_no_early_payment_discount",
      "fr_operation_category",
    ]);
  });

  it("cites no article or clause number in any default wording, and every one has a source", () => {
    for (const country of [
      "FR",
      "DE",
      "AT",
      "BE",
      "NL",
      "IT",
      "PT",
      "ES",
      "IE",
      "PL",
      "GB",
      "CA",
      "MX",
    ]) {
      for (const key of LEGAL_MENTION_KEYS) {
        const mention = defaultLegalMention(key, country);
        if (!mention) continue;
        expect(
          findClauseCitation(mention.text),
          `${country} ${key}`,
        ).toBeNull();
        expect(mention.source.length, `${country} ${key}`).toBeGreaterThan(3);
      }
    }
  });
});
