import { describe, expect, it } from "vitest";
import { scenario } from "@calibra-facil/einvoice/testing";
import type { EInvoiceSource } from "@calibra-facil/einvoice";
import type {
  FattureInCloudConnectionConfig,
  HoldedConnectionConfig,
  MoloniConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import type { TaxCategory } from "@calibra-facil/shared/tax";
import {
  LEGAL_MAPPING_PRODUCT,
  LEGAL_MAPPING_SERIES,
  legalBuyer,
  legalEnvelopeSchema,
  planLegalInvoice,
  type LegalSubject,
} from "./legal-plan";
import { offeredChannels, planChannel, type DeliverySubject } from "./plan";

const base = scenario("de-domestic").source;

function source(
  country: string,
  options: {
    rate?: string;
    category?: TaxCategory;
    kind?: "company" | "person" | "public_body";
    identifiers?: { scheme: string; value: string }[];
    endpoint?: string | null;
    currency?: string;
    totalCents?: number;
  } = {},
): EInvoiceSource {
  const rate = options.rate ?? "22";
  const category = options.category ?? "standard";
  const identifiers = (
    options.identifiers ?? [{ scheme: "IT_PIVA", value: "01234567897" }]
  ).map((entry) => ({
    ...entry,
    display: entry.value,
    issuingCountry: country,
  }));
  return {
    ...base,
    currency: options.currency ?? "EUR",
    totalCents: options.totalCents ?? base.totalCents,
    buyerEndpoint: options.endpoint ?? null,
    buyer: {
      ...base.buyer,
      kind: options.kind ?? "company",
      country,
      address: { ...base.buyer.address, country, subdivision: null },
      identifiers,
      taxRegistrations: [],
    },
    items: base.items.map((item) => ({
      ...item,
      taxes: [
        {
          taxType: "VAT",
          category,
          ratePercent: category === "standard" ? rate : "0",
          baseCents: item.totalCents,
          taxCents:
            category === "standard"
              ? Math.round((item.totalCents * Number(rate)) / 100)
              : 0,
          exemptionReasonCode: null,
          exemptionText: null,
        },
      ],
    })),
  };
}

function subject(
  from: EInvoiceSource,
  kind: LegalSubject["kind"] = "invoice",
): LegalSubject {
  return {
    kind,
    number: "INV-2026-0042",
    issueDate: "2026-12-15",
    dueDate: "2027-01-14",
    currency: from.currency,
    source: from,
    customerKey: "cust-1",
    taxJurisdiction: null,
  };
}

const fic: FattureInCloudConnectionConfig = {
  provider: "fatture_in_cloud",
  companyId: "1",
  companies: [],
  vatTypes: { "VAT:standard:22": "1", "VAT:exempt:0": "12" },
  paymentMethod: "MP05",
  sendToSdi: true,
  splitPayment: true,
  stampDuty: true,
  subscriptionId: null,
};

const moloni: MoloniConnectionConfig = {
  provider: "moloni",
  companyId: "5",
  companies: [],
  invoiceSetId: "11",
  creditNoteSetId: null,
  productReference: "CALIB",
  productId: "77",
  maturityDateId: "3",
  paymentMethodId: "4",
  taxes: { "VAT:standard:23": "1" },
  exemptions: { "VAT:reverse_charge:0": "M40" },
  closeDocuments: true,
};

const holded: HoldedConnectionConfig = {
  provider: "holded",
  invoiceSeriesId: null,
  creditNoteSeriesId: null,
  taxes: { "VAT:standard:21": "s_iva_21" },
  approveDocuments: true,
  webhookId: null,
};

describe("legal invoice plan", () => {
  it("maps the Italian VAT lines to the Fatture in Cloud VAT types and keeps the envelope parseable", () => {
    const planned = planLegalInvoice(subject(source("IT")), fic);
    if (!planned.ok) throw new Error(planned.block);
    expect(
      planned.accounting.lines.every((line) => line.providerTaxCode === "1"),
    ).toBe(true);
    expect(planned.legal).toMatchObject({
      language: "it",
      splitPayment: false,
      stampDutyCents: 0,
      buyer: { country: "IT", vatNumber: "01234567897", publicBody: false },
    });
    expect(
      legalEnvelopeSchema.parse({
        accounting: planned.accounting,
        legal: planned.legal,
      }),
    ).toEqual({ accounting: planned.accounting, legal: planned.legal });
  });

  it("splits the payment for an Italian public body and adds the stamp duty to an exempt invoice above the threshold", () => {
    const publicBody = planLegalInvoice(
      subject(source("IT", { kind: "public_body", endpoint: "UF7ZQX" })),
      fic,
    );
    expect(publicBody.ok && publicBody.legal.splitPayment).toBe(true);
    expect(publicBody.ok && publicBody.legal.buyer.endpoint).toBe("UF7ZQX");
    const exempt = planLegalInvoice(
      subject(source("IT", { category: "exempt", totalCents: 50_000 })),
      fic,
    );
    expect(exempt.ok && exempt.legal.stampDutyCents).toBe(200);
    const small = planLegalInvoice(
      subject(source("IT", { category: "exempt", totalCents: 7_747 })),
      fic,
    );
    expect(small.ok && small.legal.stampDutyCents).toBe(0);
    const off = planLegalInvoice(
      subject(source("IT", { category: "exempt", totalCents: 50_000 })),
      { ...fic, stampDuty: false },
    );
    expect(off.ok && off.legal.stampDutyCents).toBe(0);
  });

  it("names the unmapped tax, the missing series and the missing product for Moloni", () => {
    const pt = source("PT", {
      rate: "23",
      identifiers: [{ scheme: "PT_NIF", value: "501442600" }],
    });
    const planned = planLegalInvoice(subject(pt, "credit_note"), {
      ...moloni,
      productId: null,
      taxes: {},
    });
    expect(planned).toEqual({
      ok: false,
      block: "mapping_missing",
      problems: [
        LEGAL_MAPPING_SERIES,
        LEGAL_MAPPING_PRODUCT,
        "VAT:standard:23",
      ],
    });
  });

  it("sends exempt Moloni lines with the exemption reason instead of a tax", () => {
    const eu = source("FR", {
      category: "reverse_charge",
      identifiers: [{ scheme: "EU_VAT", value: "FR40303265045" }],
    });
    const planned = planLegalInvoice(subject(eu), moloni);
    if (!planned.ok) throw new Error(planned.block);
    expect(
      planned.legal.lines.every((line) => line.exemptionCode === "M40"),
    ).toBe(true);
    expect(planned.accounting.lines.every((line) => !line.taxable)).toBe(true);
    expect(planned.legal.buyer.vatNumber).toBe("FR40303265045");
  });

  it("refuses euro-only issuers another currency, and a company buyer without a tax number", () => {
    expect(
      planLegalInvoice(subject(source("IT", { currency: "USD" })), fic),
    ).toMatchObject({ ok: false, block: "currency_not_supported" });
    expect(
      planLegalInvoice(
        subject(source("ES", { rate: "21", identifiers: [] })),
        holded,
      ),
    ).toMatchObject({ ok: false, block: "recipient_missing" });
    const person = planLegalInvoice(
      subject(source("ES", { rate: "21", identifiers: [], kind: "person" })),
      holded,
    );
    expect(person.ok).toBe(true);
  });

  it("reads the Italian fiscal code and the national number before the EU VAT number", () => {
    const buyer = legalBuyer(
      source("IT", {
        identifiers: [
          { scheme: "EU_VAT", value: "IT01234567897" },
          { scheme: "IT_PIVA", value: "01234567897" },
          { scheme: "IT_CF", value: "RSSMRA85T10A562S" },
        ],
      }),
    );
    expect(buyer).toMatchObject({
      vatNumber: "01234567897",
      fiscalCode: "RSSMRA85T10A562S",
    });
  });

  it("offers a legal-invoice channel only once the unit has connected it", () => {
    expect(offeredChannels("IT", [])).not.toContain("fatture_in_cloud");
    expect(offeredChannels("ES", [])).not.toContain("holded");
    const connection = {
      id: "conn-1",
      provider: "holded" as const,
      channel: "holded" as const,
      environment: "production" as const,
      status: "ACTIVE",
      hasCertificate: false,
      config: holded,
    };
    expect(offeredChannels("ES", [connection])).toContain("holded");
    const deliverySubject: DeliverySubject = {
      ...subject(
        source("ES", {
          rate: "21",
          identifiers: [{ scheme: "ES_NIF", value: "B12345674" }],
        }),
      ),
      id: 9,
      unitId: 1,
      issued: true,
      sellerCountry: "ES",
      customerName: "Cliente",
      taxCents: 0,
      customerId: null,
      correctionReason: null,
      originals: {},
    };
    const plan = planChannel(deliverySubject, "holded", connection, false);
    expect(plan.option.block).toBeNull();
    expect(plan.option.format).toBe("holded-json");
    expect(plan.payload?.legal?.language).toBe("es");
    expect(
      planChannel(deliverySubject, "holded", connection, true).option.block,
    ).toBe("already_sent");
  });
});
