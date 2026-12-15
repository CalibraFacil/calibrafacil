import { describe, expect, it } from "vitest";
import { scenario } from "@calibra-facil/einvoice/testing";
import type { EInvoiceSource } from "@calibra-facil/einvoice";
import {
  LEXWARE_DEFAULT_CATEGORIES,
  type EInvoiceConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import {
  frenchProcessingRule,
  isPublicBuyer,
  offeredChannels,
  planChannel,
  type DeliverySubject,
  type PlannedConnection,
} from "./plan";

function subject(
  source: EInvoiceSource,
  overrides: Partial<DeliverySubject> = {},
): DeliverySubject {
  return {
    kind: source.kind === "credit_note" ? "credit_note" : "invoice",
    id: 7,
    unitId: 1,
    issued: true,
    number: source.number,
    issueDate: source.issueDate,
    dueDate: source.dueDate,
    currency: source.currency,
    source,
    sellerCountry: source.seller.country,
    customerName: source.buyer.name,
    customerKey: "cust-1",
    taxJurisdiction: null,
    taxCents: 0,
    ...overrides,
  };
}

function connection(
  config: EInvoiceConnectionConfig,
  status = "ACTIVE",
): PlannedConnection {
  const channel =
    config.provider === "billit" || config.provider === "storecove"
      ? "peppol"
      : config.provider === "pennylane" || config.provider === "afnor_pa"
        ? "fr_platform"
        : config.provider === "lexware_office"
          ? "lexware_office"
          : "datev";
  return {
    id: "c-1",
    provider: config.provider,
    channel,
    environment: "sandbox",
    status,
    config,
  };
}

const billit = connection({ provider: "billit", partyId: "123" });
const pennylane = connection({ provider: "pennylane" });
const lexware = connection({
  provider: "lexware_office",
  categories: LEXWARE_DEFAULT_CATEGORIES,
  attachEInvoice: true,
});

describe("e-invoice delivery plan", () => {
  it("routes a Belgian invoice to the buyer's Peppol id and carries the UBL", () => {
    const plan = planChannel(
      subject(scenario("be-domestic").source),
      "peppol",
      billit,
      false,
    );
    expect(plan.option.block).toBeNull();
    expect(plan.option.format).toBe("peppol-bis");
    expect(plan.option.recipientScheme).toBe("0208");
    expect(plan.payload?.syntax).toBe("ubl");
    expect(plan.payload?.payload).toContain(
      "urn:fdc:peppol.eu:2017:poacc:billing:3.0",
    );
    expect(plan.payload?.recipient).toEqual({
      scheme: plan.option.recipientScheme,
      identifier: plan.option.recipientIdentifier,
    });
  });

  it("refuses before sending when the document is a draft, already out, or the channel is off", () => {
    const source = scenario("be-domestic").source;
    expect(
      planChannel(subject(source, { issued: false }), "peppol", billit, false)
        .option.block,
    ).toBe("not_issued");
    expect(
      planChannel(subject(source), "peppol", null, false).option.block,
    ).toBe("not_connected");
    expect(
      planChannel(
        subject(source),
        "peppol",
        { ...billit, status: "DISABLED" },
        false,
      ).option.block,
    ).toBe("connection_inactive");
    expect(
      planChannel(subject(source), "peppol", billit, true).option.block,
    ).toBe("already_sent");
    expect(
      planChannel(subject(source), "datev", null, false).option.block,
    ).toBe("export_only");
  });

  it("asks for the buyer's Peppol identifier when it has none", () => {
    const source = scenario("be-domestic").source;
    const bare = {
      ...source,
      buyerEndpoint: null,
      buyer: { ...source.buyer, identifiers: [] },
    };
    const plan = planChannel(subject(bare), "peppol", billit, false);
    expect(plan.option.block).not.toBeNull();
    expect(plan.payload).toBeNull();
  });

  it("sends a French invoice to the approved platform as CII with the processing rule", () => {
    const plan = planChannel(
      subject(scenario("fr-domestic").source),
      "fr_platform",
      pennylane,
      false,
    );
    expect(plan.option).toMatchObject({
      block: null,
      format: "en16931-cii",
      processingRule: "B2B",
    });
    expect(plan.payload?.syntax).toBe("cii");
    expect(plan.payload?.processingRule).toBe("B2B");
  });

  it("chooses e-reporting for consumers and foreign buyers, B2G for public bodies", () => {
    const source = scenario("fr-domestic").source;
    expect(
      frenchProcessingRule({
        source: { ...source, buyer: { ...source.buyer, kind: "person" } },
      }),
    ).toBe("B2C");
    expect(
      frenchProcessingRule({
        source: { ...source, buyer: { ...source.buyer, country: "BE" } },
      }),
    ).toBe("B2BInt");
    expect(
      frenchProcessingRule({
        source: { ...source, buyer: { ...source.buyer, kind: "public_body" } },
      }),
    ).toBe("B2G");
    const noSiren = { ...source, buyer: { ...source.buyer, identifiers: [] } };
    expect(
      planChannel(subject(noSiren), "fr_platform", pennylane, false).option
        .block,
    ).toBe("recipient_missing");
  });

  it("builds the Lexware voucher from the VAT breakdown and attaches the XRechnung", () => {
    const plan = planChannel(
      subject(scenario("de-domestic").source),
      "lexware_office",
      lexware,
      false,
    );
    expect(plan.option.block).toBeNull();
    expect(plan.payload?.voucher?.lines.length).toBeGreaterThan(0);
    for (const line of plan.payload?.voucher?.lines ?? []) {
      expect(line.categoryId).toBe(LEXWARE_DEFAULT_CATEGORIES.domestic);
    }
    expect(plan.option.format).toBe("xrechnung-ubl");
  });

  it("needs a Lexware category for reverse charge and refuses other currencies", () => {
    const reverse = planChannel(
      subject(scenario("de-at-reverse-charge").source),
      "lexware_office",
      lexware,
      false,
    );
    expect(reverse.option.block).toBe("category_missing");
    const source = scenario("de-domestic").source;
    expect(
      planChannel(
        subject(source, { currency: "USD" }),
        "lexware_office",
        lexware,
        false,
      ).option.block,
    ).toBe("currency_not_supported");
  });

  it("offers the channels of the seller's country and those already connected", () => {
    expect(offeredChannels("BE", [])).toEqual(["peppol"]);
    expect(offeredChannels("FR", [])).toEqual(["peppol", "fr_platform"]);
    expect(offeredChannels("DE", [])).toEqual([
      "peppol",
      "lexware_office",
      "datev",
    ]);
    expect(offeredChannels("BR", [])).toEqual([]);
    expect(offeredChannels("BR", [billit])).toEqual(["peppol"]);
  });

  it("recognises a public buyer by kind or Leitweg-ID", () => {
    expect(isPublicBuyer({ source: scenario("de-public-body").source })).toBe(
      true,
    );
    expect(isPublicBuyer({ source: scenario("de-domestic").source })).toBe(
      false,
    );
  });
});
