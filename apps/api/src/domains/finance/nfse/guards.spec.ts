import {
  normalizeContaAzulConnectionConfig,
  normalizeGenericFinancialErpConfig,
  normalizeOmieConnectionConfig,
} from "@calibra-facil/shared";
import { describe, expect, it } from "vitest";
import { erpIssuesServiceInvoices } from "./erp-issuing";

describe("which ERP connections issue the service invoice themselves", () => {
  it("REQ-NFSE-ERP: Omie issues it when billing goes as a service order, not as a receivable", () => {
    expect(
      erpIssuesServiceInvoices(
        normalizeOmieConnectionConfig({ billingMode: "service_order" }),
      ),
    ).toBe("omie");
    expect(
      erpIssuesServiceInvoices(
        normalizeOmieConnectionConfig({ billingMode: "receivable" }),
      ),
    ).toBeNull();
    expect(
      erpIssuesServiceInvoices(normalizeOmieConnectionConfig()),
    ).toBeNull();
  });

  it("REQ-NFSE-ERP: Conta Azul issues it in every export mode but the receivable event", () => {
    for (const exportMode of [
      "budget_to_sale",
      "contract_generated",
      "sale",
      "sale_and_receivable",
    ]) {
      expect(
        erpIssuesServiceInvoices(
          normalizeContaAzulConnectionConfig({ exportMode }),
        ),
      ).toBe("conta_azul");
    }
    expect(
      erpIssuesServiceInvoices(
        normalizeContaAzulConnectionConfig({ exportMode: "receivable_event" }),
      ),
    ).toBeNull();
  });

  it("REQ-NFSE-ERP: a generic HTTP connection issues nothing", () => {
    expect(
      erpIssuesServiceInvoices(
        normalizeGenericFinancialErpConfig({
          baseUrl: "https://erp.example.test",
        }),
      ),
    ).toBeNull();
  });
});
