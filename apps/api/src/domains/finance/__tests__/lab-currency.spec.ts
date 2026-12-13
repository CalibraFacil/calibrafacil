import { describe, expect, it, vi } from "vitest";
import {
  normalizeContaAzulConnectionConfig,
  normalizeGenericFinancialErpConfig,
  type IntegrationBillingDocumentPayload,
} from "@calibra-facil/shared";
import { mappingSendsCurrency } from "@calibra-facil/shared/currency";

// The Conta Azul adapter must never be built for a refused record: a refusal
// happens before any credential or network work.
const adapterFactory = vi.hoisted(() => vi.fn());
vi.mock("../integrations/conta-azul-auth", () => ({
  createContaAzulAdapterForRecord: adapterFactory,
}));
const remoteCall = vi.hoisted(() => vi.fn());
vi.mock("../integrations/remote-http", () => ({
  buildAuthHeaders: () => ({}),
  callRemoteJson: remoteCall,
  extractRemoteId: () => null,
}));

import {
  resolveServiceOrderCurrency,
  serviceOrderBillingFacts,
} from "../job-billing-ownership";
import { assertErpCurrency } from "../lab-currency";
import {
  pushContaAzulTargetRecord,
  pushTargetRecord,
} from "../integrations/sync-push";
import type { GenericConnectionRecord } from "../integrations/types";
import type { IntegrationsEnv } from "../integrations/integrations-env";

function billingPayload(currency: string): IntegrationBillingDocumentPayload {
  return {
    externalId: "billing_document:1",
    documentNumber: "FAT-2026-0001",
    organizationId: "org-1",
    unitId: 1,
    unitName: "Matriz",
    customerExternalId: "customer:1",
    customerName: "Cliente",
    totalCents: 123456,
    currency,
    issueDate: "2026-12-01",
    dueDate: "2026-12-29",
    status: "issued",
    items: [],
  };
}

function caught(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return null;
}

describe("an order's currency (REQ-CUR-ORDER)", () => {
  it("bills an order in its own currency when its calibrations agree", () => {
    expect(
      resolveServiceOrderCurrency({
        hasOwnAmount: true,
        ownCurrency: "CAD",
        calibrations: [{ jobNumber: "CAL-1", currency: "CAD" }],
      }),
    ).toEqual({ ok: true, currency: "CAD" });
  });

  it("refuses an order whose own work and a calibration are in different currencies", () => {
    const result = resolveServiceOrderCurrency({
      hasOwnAmount: true,
      ownCurrency: "CAD",
      calibrations: [{ jobNumber: "CAL-1", currency: "BRL" }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain("CAL-1");
      expect(result.message).toContain("BRL");
      expect(result.message).toContain("CAD");
    }
  });

  it("an order opened before the setting (no currency read) stays in reais", () => {
    expect(
      resolveServiceOrderCurrency({
        hasOwnAmount: true,
        calibrations: [{ jobNumber: "CAL-1", currency: "BRL" }],
      }),
    ).toEqual({ ok: true, currency: "BRL" });
  });

  it("an order with no own amount bills in its calibrations' currency", () => {
    expect(
      resolveServiceOrderCurrency({
        hasOwnAmount: false,
        ownCurrency: "CAD",
        calibrations: [{ jobNumber: "CAL-1", currency: "USD" }],
      }),
    ).toEqual({ ok: true, currency: "USD" });
  });

  it("readiness reads the order's currency and flags the conflict", () => {
    const order = {
      amountApprovedCents: 50000,
      evaluationFeeApplied: false,
      evaluationFeeCents: 0,
      currency: "CAD",
    };
    expect(serviceOrderBillingFacts(order, []).currency).toBe("CAD");
    expect(serviceOrderBillingFacts(order, []).currencyConflict).toBeNull();
  });
});

describe("ERP connectors and currency (REQ-CUR-ERP)", () => {
  const env: IntegrationsEnv = {};
  const now = new Date("2026-12-01T12:00:00.000Z");
  const contaAzulRecord: GenericConnectionRecord = {
    integration: {
      id: "integration-1",
      organizationId: "org-1",
      type: "financial_erp",
      provider: "conta_azul",
      name: "Conta Azul",
      status: "ACTIVE",
      createdBy: "user-1",
      updatedBy: null,
      lastValidatedAt: null,
      lastValidationError: null,
      disabledAt: null,
      createdAt: now,
      updatedAt: now,
    },
    connection: {
      id: "connection-1",
      integrationId: "integration-1",
      organizationId: "org-1",
      credentialType: "oauth2",
      config: normalizeContaAzulConnectionConfig({}),
      encryptedSecret: "",
      secretIv: "",
      createdBy: "user-1",
      updatedBy: null,
      createdAt: now,
      updatedAt: now,
    },
  };

  it("assertErpCurrency lets reais through and refuses another currency with a clear code", () => {
    expect(() => assertErpCurrency("A Conta Azul", "BRL")).not.toThrow();
    expect(() => assertErpCurrency("A Conta Azul", null)).not.toThrow();
    const error = caught(() => assertErpCurrency("A Conta Azul", "CAD"));
    expect(error).toMatchObject({
      code: "erp_currency_unsupported",
      status: 400,
    });
    expect(String(error)).toContain("CAD");
    expect(String(error)).toContain("reais");
    // The generic connector carries the currency when its mapping sends it.
    expect(() =>
      assertErpCurrency("O conector de ERP", "CAD", true),
    ).not.toThrow();
  });

  it("Conta Azul refuses a CAD billing document before building its adapter", async () => {
    adapterFactory.mockReset();
    await expect(
      pushContaAzulTargetRecord({
        record: contaAzulRecord,
        target: "billing_document",
        env,
        payload: billingPayload("CAD"),
      }),
    ).rejects.toMatchObject({ code: "erp_currency_unsupported" });
    expect(adapterFactory).not.toHaveBeenCalled();
  });

  it("the generic connector's default mapping sends the currency", () => {
    const config = normalizeGenericFinancialErpConfig({
      baseUrl: "https://erp.example.com",
    });
    expect(mappingSendsCurrency(config.mappings.billing_document.fields)).toBe(
      true,
    );
  });

  it("the generic connector refuses a CAD record when its mapping drops the currency", async () => {
    const base = normalizeGenericFinancialErpConfig({
      baseUrl: "https://erp.example.com",
    });
    const config = normalizeGenericFinancialErpConfig({
      baseUrl: "https://erp.example.com",
      mappings: {
        billing_document: {
          ...base.mappings.billing_document,
          fields: base.mappings.billing_document.fields.filter(
            (field) => field.sourceField !== "currency",
          ),
        },
      },
    });
    remoteCall.mockReset();
    await expect(
      pushTargetRecord({
        integrationId: "integration-1",
        organizationId: "org-1",
        target: "billing_document",
        config,
        secret: "secret",
        payload: billingPayload("CAD"),
      }),
    ).rejects.toMatchObject({ code: "erp_currency_unsupported" });
    expect(remoteCall).not.toHaveBeenCalled();
  });
});
