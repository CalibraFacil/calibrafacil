import { describe, expect, it } from "vitest";
import type { EInvoiceFormat } from "./formats.js";
import { serializeEInvoice } from "./generate.js";
import { buildEInvoice } from "./map.js";
import type { EInvoiceProblemCode } from "./problems.js";
import { scenario } from "./scenarios.testing.js";
import type { EInvoiceSource } from "./source.js";
import { runRuleSet, type RuleSet } from "./validation.testing.js";

type Case = {
  label: string;
  format: EInvoiceFormat;
  ruleSets: readonly RuleSet[];
  source: EInvoiceSource;
  problem: EInvoiceProblemCode;
  officialRules: readonly string[];
};

function change(
  name: string,
  edit: (source: EInvoiceSource) => EInvoiceSource,
): EInvoiceSource {
  return edit(structuredClone(scenario(name).source));
}

function withoutIdentifier(
  party: EInvoiceSource["seller"],
  scheme: string,
): EInvoiceSource["seller"] {
  return {
    ...party,
    identifiers: party.identifiers.filter((entry) => entry.scheme !== scheme),
  };
}

const CASES: readonly Case[] = [
  {
    label: "reverse charge without the customer's VAT number",
    format: "peppol-bis",
    ruleSets: ["en16931-ubl"],
    source: change("be-de-reverse-charge", (source) => ({
      ...source,
      buyer: withoutIdentifier(source.buyer, "EU_VAT"),
      buyerEndpoint: "0088:4000001000005",
    })),
    problem: "buyer_vat_missing",
    officialRules: ["BR-AE-02"],
  },
  {
    label: "standard rate without the laboratory's VAT number",
    format: "peppol-bis",
    ruleSets: ["en16931-ubl"],
    source: change("be-domestic", (source) => ({
      ...source,
      seller: withoutIdentifier(source.seller, "EU_VAT"),
    })),
    problem: "seller_vat_missing",
    officialRules: ["BR-S-02"],
  },
  {
    label: "Peppol without a buyer reference or order number",
    format: "peppol-bis",
    ruleSets: ["peppol-ubl"],
    source: change("be-domestic", (source) => ({
      ...source,
      buyerReference: null,
      purchaseOrderReference: null,
    })),
    problem: "buyer_or_order_reference_missing",
    officialRules: ["PEPPOL-EN16931-R003"],
  },
  {
    label: "Peppol without the laboratory's electronic address",
    format: "peppol-bis",
    ruleSets: ["peppol-ubl"],
    source: change("be-domestic", (source) => ({
      ...source,
      seller: { ...source.seller, identifiers: [] },
    })),
    problem: "seller_electronic_address_missing",
    officialRules: ["PEPPOL-EN16931-R020"],
  },
  {
    label: "Peppol without the customer's electronic address",
    format: "peppol-bis",
    ruleSets: ["peppol-ubl"],
    source: change("be-domestic", (source) => ({
      ...source,
      buyer: { ...source.buyer, identifiers: [] },
    })),
    problem: "buyer_electronic_address_missing",
    officialRules: ["PEPPOL-EN16931-R010"],
  },
  {
    label: "XRechnung without the buyer reference",
    format: "xrechnung-ubl",
    ruleSets: ["xrechnung-ubl"],
    source: change("de-domestic", (source) => ({
      ...source,
      buyerReference: null,
    })),
    problem: "buyer_reference_missing",
    officialRules: ["BR-DE-15"],
  },
  {
    label: "XRechnung without a bank account",
    format: "xrechnung-cii",
    ruleSets: ["xrechnung-cii"],
    source: change("de-domestic", (source) => ({
      ...source,
      bankAccount: null,
    })),
    problem: "bank_account_missing",
    officialRules: ["BR-DE-1"],
  },
  {
    label: "XRechnung without the laboratory's phone and e-mail",
    format: "xrechnung-ubl",
    ruleSets: ["xrechnung-ubl"],
    source: change("de-domestic", (source) => ({
      ...source,
      sellerContact: { name: "Anna Schmidt", phone: null, email: null },
    })),
    problem: "seller_contact_missing",
    officialRules: ["BR-DE-6", "BR-DE-7"],
  },
  {
    label: "XRechnung without the laboratory's postcode",
    format: "xrechnung-cii",
    ruleSets: ["xrechnung-cii"],
    source: change("de-domestic", (source) => ({
      ...source,
      seller: {
        ...source.seller,
        address: { ...source.seller.address, postalCode: null },
      },
    })),
    problem: "seller_address_incomplete",
    officialRules: ["BR-DE-4"],
  },
  {
    label: "XRechnung without the customer's city",
    format: "xrechnung-ubl",
    ruleSets: ["xrechnung-ubl"],
    source: change("de-domestic", (source) => ({
      ...source,
      buyer: {
        ...source.buyer,
        address: { ...source.buyer.address, city: null },
      },
    })),
    problem: "buyer_address_incomplete",
    officialRules: ["BR-DE-8"],
  },
  {
    label: "Dutch laboratory without a bank account",
    format: "peppol-bis",
    ruleSets: ["peppol-ubl"],
    source: change("nl-domestic", (source) => ({
      ...source,
      bankAccount: null,
    })),
    problem: "bank_account_missing",
    officialRules: ["NL-R-007"],
  },
  {
    label: "Dutch credit note without the invoice it corrects",
    format: "peppol-bis",
    ruleSets: ["peppol-ubl"],
    source: change("nl-domestic", (source) => ({
      ...source,
      kind: "credit_note",
      precedingInvoice: null,
    })),
    problem: "credit_note_reference_missing",
    officialRules: ["NL-R-001"],
  },
  {
    label: "a tax total in another currency without its amount",
    format: "peppol-bis",
    ruleSets: ["en16931-ubl"],
    source: change("gb-eur-with-gbp-vat", (source) => ({
      ...source,
      taxCurrencyTaxCents: null,
    })),
    problem: "tax_currency_amount_missing",
    officialRules: ["BR-53"],
  },
];

describe("plain-word problems match the official rules", () => {
  it.each(CASES.map((entry) => [entry.label, entry] as const))(
    "%s",
    async (_label, entry) => {
      const built = buildEInvoice(entry.source, entry.format, {
        allowProblems: true,
      });
      expect(built.problems.map((item) => item.code)).toContain(entry.problem);
      if (!built.invoice) throw new Error("No invoice built");
      const xml = serializeEInvoice(built.invoice, entry.format);
      const results = await Promise.all(
        entry.ruleSets.map((ruleSet) => runRuleSet(xml, ruleSet)),
      );
      const fired = new Set(
        results
          .flat()
          .filter((failure) => failure.flag === "fatal")
          .map((failure) => failure.id),
      );
      for (const rule of entry.officialRules) {
        expect([...fired]).toContain(rule);
      }
      expect(buildEInvoice(entry.source, entry.format).invoice).toBeNull();
    },
  );

  it("an invoice mixing outside-scope and taxed lines is refused, as the official rules refuse it", async () => {
    const source = change("de-domestic", (draft) => {
      const [first, ...rest] = draft.items;
      if (!first) throw new Error("No item");
      const outside = {
        ...first,
        taxes: [
          {
            taxType: "VAT" as const,
            category: "outside_scope" as const,
            ratePercent: "0",
            baseCents: first.totalCents,
            taxCents: 0,
            exemptionReasonCode: "VATEX-EU-O",
            exemptionText: null,
          },
        ],
      };
      const restTax = rest.reduce(
        (sum, item) => sum + (item.taxes[0]?.taxCents ?? 0),
        0,
      );
      const restBase = rest.reduce(
        (sum, item) => sum + (item.taxes[0]?.baseCents ?? 0),
        0,
      );
      return {
        ...draft,
        items: [outside, ...rest],
        discountCents: rest.reduce(
          (sum, item) =>
            sum + item.totalCents - (item.taxes[0]?.baseCents ?? 0),
          0,
        ),
        totalCents: first.totalCents + restBase + restTax,
      };
    });
    const built = buildEInvoice(source, "xrechnung-ubl", {
      allowProblems: true,
    });
    expect(built.problems.map((item) => item.code)).toEqual([
      "outside_scope_mixed",
    ]);
    if (!built.invoice) throw new Error("No invoice built");
    const failures = await runRuleSet(
      serializeEInvoice(built.invoice, "xrechnung-ubl"),
      "en16931-ubl",
    );
    expect(failures.map((failure) => failure.id)).toEqual(
      expect.arrayContaining(["BR-O-11"]),
    );
  });
});
