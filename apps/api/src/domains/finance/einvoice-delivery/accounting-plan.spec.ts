import { describe, expect, it } from "vitest";
import { scenario } from "@calibra-facil/einvoice/testing";
import type { EInvoiceSource } from "@calibra-facil/einvoice";
import type {
  QuickBooksConnectionConfig,
  XeroConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import {
  ACCOUNTING_MAPPING_ACCOUNT,
  ACCOUNTING_MAPPING_ITEM,
  accountingCustomer,
  accountingInputSchema,
  allocateDiscount,
  planAccounting,
  type AccountingSubject,
} from "./accounting-plan";
import { planChannel, type DeliverySubject } from "./plan";

const gb = scenario("gb-domestic").source;

function subject(
  source: EInvoiceSource,
  taxJurisdiction: string | null = null,
): AccountingSubject {
  return {
    kind: source.kind === "credit_note" ? "credit_note" : "invoice",
    number: source.number,
    dueDate: source.dueDate,
    currency: source.currency,
    source,
    customerKey: "cust-1",
    taxJurisdiction,
  };
}

const xero: XeroConnectionConfig = {
  provider: "xero",
  tenantId: "a3b5c7d9-0000-4000-8000-00000000000a",
  tenants: [],
  accountCode: "200",
  taxTypes: { "VAT:standard:20": "OUTPUT2" },
  invoiceStatus: "AUTHORISED",
  attachPdf: true,
  allocateCreditNotes: true,
};

const quickbooksUs: QuickBooksConnectionConfig = {
  provider: "quickbooks_online",
  realmId: "1",
  companyCountry: "US",
  itemId: "21",
  salesTax: "automated",
  taxCodes: {},
  attachPdf: false,
};

function withTaxes(
  source: EInvoiceSource,
  taxes: EInvoiceSource["items"][number]["taxes"],
): EInvoiceSource {
  return {
    ...source,
    items: source.items.map((item) => ({ ...item, taxes })),
  };
}

describe("accounting plan", () => {
  it("spreads the document discount over the lines by their totals, to the cent", () => {
    expect(allocateDiscount([100_00, 50_00, 50_00], 10_01)).toEqual([
      5_01, 2_50, 2_50,
    ]);
    expect(allocateDiscount([100, 0], 0)).toEqual([0, 0]);
    expect(allocateDiscount([3, 3, 3], 2)).toEqual([1, 1, 0]);
  });

  it("maps every UK VAT line to the Xero tax rate and keeps our tax per line", () => {
    const planned = planAccounting(subject(gb), xero);
    expect(planned.missing).toEqual([]);
    expect(planned.input.lines.length).toBe(gb.items.length);
    for (const line of planned.input.lines) {
      expect(line.taxKey).toBe("VAT:standard:20");
      expect(line.providerTaxCode).toBe("OUTPUT2");
      expect(line.taxable).toBe(true);
    }
    expect(planned.input.taxCents).toBe(
      gb.items
        .flatMap((item) => item.taxes)
        .reduce((sum, tax) => sum + tax.taxCents, 0),
    );
    expect(accountingInputSchema.parse(planned.input)).toEqual(planned.input);
  });

  it("names each treatment that has no mapping, and the missing account", () => {
    const reverse = withTaxes(gb, [
      {
        taxType: "VAT",
        category: "reverse_charge",
        ratePercent: "0",
        baseCents: 100_00,
        taxCents: 0,
        exemptionReasonCode: "VATEX-EU-AE",
        exemptionText: null,
      },
    ]);
    const planned = planAccounting(subject(reverse), {
      ...xero,
      accountCode: null,
    });
    expect(planned.missing).toEqual([
      ACCOUNTING_MAPPING_ACCOUNT,
      "VAT:reverse_charge:0",
    ]);
  });

  it("keys Canadian GST with QST by the province and needs a QuickBooks code", () => {
    const quebec = withTaxes({ ...gb, currency: "CAD" }, [
      {
        taxType: "GST",
        category: "standard",
        ratePercent: "5",
        baseCents: 100_00,
        taxCents: 5_00,
        exemptionReasonCode: null,
        exemptionText: null,
      },
      {
        taxType: "QST",
        category: "standard",
        ratePercent: "9.975",
        baseCents: 100_00,
        taxCents: 9_98,
        exemptionReasonCode: null,
        exemptionText: null,
      },
    ]);
    const canada: QuickBooksConnectionConfig = {
      ...quickbooksUs,
      companyCountry: "CA",
      salesTax: "codes",
      itemId: null,
    };
    const planned = planAccounting(subject(quebec, "CA-QC"), canada);
    expect(planned.missing).toEqual([
      ACCOUNTING_MAPPING_ITEM,
      "GST:standard:5+QST:standard:9.975@CA-QC",
    ]);
    const mapped = planAccounting(subject(quebec, "CA-QC"), {
      ...canada,
      itemId: "21",
      taxCodes: { "GST:standard:5+QST:standard:9.975@CA-QC": "7" },
    });
    expect(mapped.missing).toEqual([]);
    expect(mapped.input.lines[0]?.providerTaxCode).toBe("7");
  });

  it("leaves US sales tax to QuickBooks: lines only say taxable or not", () => {
    const texas = withTaxes({ ...gb, currency: "USD" }, [
      {
        taxType: "US_SALES_TAX",
        category: "standard",
        ratePercent: "8.25",
        baseCents: 100_00,
        taxCents: 8_25,
        exemptionReasonCode: null,
        exemptionText: null,
      },
    ]);
    const planned = planAccounting(subject(texas, "US-TX"), quickbooksUs);
    expect(planned.missing).toEqual([]);
    expect(planned.input.lines[0]).toMatchObject({
      taxKey: "US_SALES_TAX:standard:8.25@US-TX",
      taxable: true,
      providerTaxCode: null,
    });
    const coded = planAccounting(subject(texas, "US-TX"), {
      ...quickbooksUs,
      salesTax: "codes",
    });
    expect(coded.missing).toEqual(["US_SALES_TAX:standard:8.25@US-TX"]);
  });

  it("builds the customer from the frozen buyer: legal name, street, region code", () => {
    const customer = accountingCustomer(gb, "cust-1");
    expect(customer.key).toBe("cust-1");
    expect(customer.name).toBe(gb.buyer.legalName ?? gb.buyer.name);
    expect(customer.address.country).toBe(gb.buyer.address.country);
    expect(customer.address.lines.length).toBeGreaterThan(0);
  });

  it("blocks the channel with mapping_missing and lists what is missing", () => {
    const deliverySubject: DeliverySubject = {
      kind: "invoice",
      id: 1,
      unitId: 1,
      issued: true,
      number: gb.number,
      issueDate: gb.issueDate,
      dueDate: gb.dueDate,
      currency: gb.currency,
      source: gb,
      sellerCountry: "GB",
      customerName: gb.buyer.name,
      customerKey: "cust-1",
      taxJurisdiction: "GB",
      taxCents: 0,
      customerId: null,
      correctionReason: null,
      originals: {},
    };
    const connection = {
      id: "c-1",
      provider: "xero" as const,
      channel: "xero" as const,
      environment: "production" as const,
      status: "ACTIVE",
      hasCertificate: false,
    };
    const blocked = planChannel(
      deliverySubject,
      "xero",
      { ...connection, config: { ...xero, taxTypes: {} } },
      false,
    );
    expect(blocked.option.block).toBe("mapping_missing");
    expect(blocked.option.problems).toEqual(["VAT:standard:20"]);
    const ready = planChannel(
      deliverySubject,
      "xero",
      { ...connection, config: xero },
      false,
    );
    expect(ready.option.block).toBeNull();
    expect(ready.option.format).toBe("xero-json");
    expect(ready.payload?.accounting?.lines[0]?.providerTaxCode).toBe(
      "OUTPUT2",
    );
  });
});
