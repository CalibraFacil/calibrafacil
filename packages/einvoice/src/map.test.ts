import { describe, expect, it } from "vitest";
import {
  einvoiceFileName,
  einvoiceFormatsForCountry,
  einvoiceMimeType,
  isEInvoiceFormat,
} from "./formats.js";
import { einvoiceOptions, generateEInvoiceXml } from "./generate.js";
import {
  electronicAddressOf,
  isLeitwegId,
  parseEndpoint,
} from "./identifiers.js";
import { buildEInvoice, isValidIban } from "./map.js";
import { scenario } from "./scenarios.testing.js";
import type { EInvoiceSource } from "./source.js";
import { amount, el, leaf, serializeXml } from "./xml.js";

function edit(
  name: string,
  change: (source: EInvoiceSource) => EInvoiceSource,
) {
  return change(structuredClone(scenario(name).source));
}

describe("formats per country", () => {
  it("offers XRechnung, ZUGFeRD and Peppol in Germany and Factur-X in France", () => {
    expect(einvoiceFormatsForCountry("DE")).toEqual([
      "xrechnung-ubl",
      "xrechnung-cii",
      "factur-x",
      "peppol-bis",
    ]);
    expect(einvoiceFormatsForCountry("FR")).toEqual([
      "factur-x",
      "en16931-cii",
      "en16931-ubl",
    ]);
  });

  it("offers Peppol BIS in the other EU countries and the UK, and nothing elsewhere", () => {
    for (const country of [
      "BE",
      "NL",
      "AT",
      "IE",
      "IT",
      "ES",
      "PT",
      "PL",
      "GB",
    ]) {
      expect(einvoiceFormatsForCountry(country)).toEqual(["peppol-bis"]);
    }
    for (const country of ["BR", "MX", "CA", "US", null]) {
      expect(einvoiceFormatsForCountry(country)).toEqual([]);
    }
  });

  it("names the files and their types", () => {
    expect(einvoiceFileName("factur-x", "F 2026/1")).toBe(
      "F_2026_1.factur-x.pdf",
    );
    expect(einvoiceFileName("peppol-bis", "2026/0091")).toBe(
      "2026_0091.peppol-bis.xml",
    );
    expect(einvoiceMimeType("factur-x")).toBe("application/pdf");
    expect(einvoiceMimeType("xrechnung-cii")).toBe("application/xml");
    expect(isEInvoiceFormat("peppol-bis")).toBe(true);
    expect(isEInvoiceFormat("cfdi")).toBe(false);
  });
});

describe("identifiers", () => {
  it("picks the Belgian enterprise number, the SIRET and the KvK number before the VAT number", () => {
    const be = scenario("be-domestic").source.seller;
    expect(
      electronicAddressOf({
        identifiers: be.identifiers,
        country: "BE",
        override: null,
        email: null,
        allowEmail: false,
      }),
    ).toEqual({ scheme: "0208", value: "0403170701" });
    const fr = scenario("fr-domestic").source.seller;
    expect(
      electronicAddressOf({
        identifiers: fr.identifiers,
        country: "FR",
        override: null,
        email: null,
        allowEmail: false,
      }),
    ).toEqual({ scheme: "0009", value: "73282932000074" });
    const de = scenario("de-domestic").source.seller;
    expect(
      electronicAddressOf({
        identifiers: de.identifiers,
        country: "DE",
        override: null,
        email: null,
        allowEmail: false,
      }),
    ).toEqual({ scheme: "9930", value: "DE811907980" });
  });

  it("takes an explicit Peppol participant first and falls back to e-mail only where allowed", () => {
    expect(
      electronicAddressOf({
        identifiers: [],
        country: "BE",
        override: "0088:5790000435968",
        email: null,
        allowEmail: false,
      }),
    ).toEqual({ scheme: "0088", value: "5790000435968" });
    expect(
      electronicAddressOf({
        identifiers: [],
        country: "US",
        override: null,
        email: "ap@x.example",
        allowEmail: true,
      }),
    ).toEqual({ scheme: "EM", value: "ap@x.example" });
    expect(
      electronicAddressOf({
        identifiers: [],
        country: "US",
        override: null,
        email: "ap@x.example",
        allowEmail: false,
      }),
    ).toBeNull();
    expect(parseEndpoint("not an endpoint")).toBeNull();
  });

  it("recognises a Leitweg-ID and routes a German public body to it", () => {
    expect(isLeitwegId("991-33333TEST-33")).toBe(true);
    expect(isLeitwegId("4500012345")).toBe(false);
    const built = buildEInvoice(
      scenario("de-public-body").source,
      "xrechnung-ubl",
    );
    expect(built.invoice?.buyer.electronicAddress).toEqual({
      scheme: "0204",
      value: "991-33333TEST-33",
    });
  });

  it("adds the GB prefix to a UK VAT number", () => {
    const built = buildEInvoice(scenario("gb-domestic").source, "peppol-bis");
    expect(built.invoice?.seller.vatId).toBe("GB980780684");
    expect(built.invoice?.seller.electronicAddress).toEqual({
      scheme: "9932",
      value: "GB980780684",
    });
  });

  it("checks IBANs with the ISO 13616 mod 97 rule", () => {
    expect(isValidIban("DE89 3704 0044 0532 0130 00")).toBe(true);
    expect(isValidIban("DE89 3704 0044 0532 0130 01")).toBe(false);
    expect(isValidIban("not an iban")).toBe(false);
  });
});

describe("mapping an issued billing document", () => {
  it("turns the spread discount back into one allowance per VAT rate", () => {
    const built = buildEInvoice(
      scenario("de-domestic").source,
      "xrechnung-ubl",
    );
    expect(built.problems).toEqual([]);
    expect(built.invoice?.allowances).toEqual([
      {
        amountCents: 1000,
        category: "S",
        ratePercent: "19",
        reason: "Discount",
        reasonCode: "95",
      },
    ]);
    expect(built.invoice?.totals).toEqual({
      lineCents: 34_950,
      allowanceCents: 1_000,
      taxExclusiveCents: 33_950,
      taxCents: 6_451,
      taxInTaxCurrencyCents: null,
      taxInclusiveCents: 40_401,
      prepaidCents: 0,
      payableCents: 40_401,
    });
  });

  it("drops the VAT numbers on an outside-scope invoice, as EN 16931 requires", () => {
    const built = buildEInvoice(
      scenario("de-us-outside-scope").source,
      "factur-x",
    );
    expect(built.invoice?.seller.vatId).toBeNull();
    expect(built.invoice?.seller.taxRegistration).toBe("2181508150");
    expect(built.invoice?.vatBreakdown[0]).toMatchObject({
      category: "O",
      exemptionCode: "VATEX-EU-O",
    });
    expect(built.invoice?.lines[0]?.ratePercent).toBeNull();
  });

  it("joins the notes into one for Peppol and keeps them apart with subject codes in CII", () => {
    const peppol = buildEInvoice(
      edit("be-domestic", (source) => ({ ...source, notes: "Thank you" })),
      "peppol-bis",
    );
    expect(peppol.invoice?.notes).toHaveLength(1);
    const cii = buildEInvoice(scenario("fr-domestic").source, "factur-x");
    expect(cii.invoice?.notes.map((note) => note.subjectCode)).toEqual([
      "REG",
      "AAB",
      "PMD",
    ]);
  });

  it("explains, in codes the app translates, why a document cannot become an e-invoice", () => {
    const canadian = edit("de-domestic", (source) => ({
      ...source,
      items: source.items.map((item) => ({
        ...item,
        taxes: [
          { ...item.taxes[0]!, taxType: "GST" as const },
          { ...item.taxes[0]!, taxType: "QST" as const },
        ],
      })),
    }));
    expect(
      buildEInvoice(canadian, "xrechnung-ubl").problems.map(
        (entry) => entry.code,
      ),
    ).toContain("line_multiple_taxes");
    const untaxed = edit("de-domestic", (source) => ({
      ...source,
      items: source.items.map((item) => ({ ...item, taxes: [] })),
    }));
    expect(buildEInvoice(untaxed, "factur-x").problems).toContainEqual({
      code: "line_tax_missing",
      line: 1,
    });
    const gst = edit("de-domestic", (source) => ({
      ...source,
      items: source.items.map((item) => ({
        ...item,
        taxes: item.taxes.map((tax) => ({ ...tax, taxType: "GST" as const })),
      })),
    }));
    expect(buildEInvoice(gst, "factur-x").problems).toContainEqual({
      code: "tax_not_vat",
      line: 1,
    });
    const wrongTotal = edit("de-domestic", (source) => ({
      ...source,
      totalCents: 1,
    }));
    expect(buildEInvoice(wrongTotal, "factur-x").problems).toContainEqual({
      code: "totals_inconsistent",
      line: null,
    });
    const brazil = edit("de-domestic", (source) => ({
      ...source,
      seller: {
        ...source.seller,
        country: "BR",
        address: { ...source.seller.address, country: "BR" },
      },
    }));
    expect(buildEInvoice(brazil, "factur-x").problems).toContainEqual({
      code: "format_not_offered",
      line: null,
    });
  });

  it("lists every format of the seller's country with its problems", () => {
    const options = einvoiceOptions(
      edit("de-domestic", (source) => ({ ...source, bankAccount: null })),
      "DE",
    );
    expect(
      options.map((option) => [
        option.format,
        option.problems.map((entry) => entry.code),
      ]),
    ).toEqual([
      ["xrechnung-ubl", ["bank_account_missing"]],
      ["xrechnung-cii", ["bank_account_missing"]],
      ["factur-x", []],
      ["peppol-bis", ["bank_account_missing"]],
    ]);
    const refused = generateEInvoiceXml(
      edit("de-domestic", (source) => ({ ...source, bankAccount: null })),
      "xrechnung-ubl",
    );
    expect(refused.ok).toBe(false);
  });
});

describe("XML writer", () => {
  it("escapes text and attributes and formats amounts with two decimals", () => {
    expect(
      serializeXml(
        el("a", { b: 'x"<' }, leaf("c", "R&D <1>"), leaf("d", null)),
      ),
    ).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n<a b="x&quot;&lt;">\n  <c>R&amp;D &lt;1&gt;</c>\n</a>\n',
    );
    expect(amount(0)).toBe("0.00");
    expect(amount(5)).toBe("0.05");
    expect(amount(123_456)).toBe("1234.56");
    expect(amount(-1_050)).toBe("-10.50");
  });
});
