/**
 * Omie and the laboratory currency (REQ-CUR-ERP-OMIE): Omie books every amount
 * in reais and its API takes no currency, so a service or a billing document
 * (its receivables or its OS) in another currency is refused with
 * `erp_currency_unsupported` before any client is built or any call is made.
 * A customer carries no amount and always goes.
 */
import { describe, expect, it, vi } from "vitest";
import {
  normalizeOmieConnectionConfig,
  type IntegrationBillingDocumentPayload,
  type IntegrationCatalogItemPayload,
} from "@calibra-facil/shared";

const clientFactory = vi.hoisted(() => vi.fn());
vi.mock("../omie-connection", () => ({
  createOmieClientForRecord: clientFactory,
  markOmieActionRequired: vi.fn(),
}));
vi.mock("../sync-state", () => ({
  getExistingLink: vi.fn(async () => null),
  upsertLink: vi.fn(async () => undefined),
}));
vi.mock("../../../../lib/org-db", () => ({
  orgDb: () => ({
    transaction: async (run: (o: unknown) => unknown) => run({}),
  }),
}));

import { OmieClient, OmiePacer } from "../omie-client";
import { pushOmieTargetRecord } from "../omie-push";
import type { GenericConnectionRecord } from "../types";
import type { IntegrationsEnv } from "../integrations-env";

const env: IntegrationsEnv = {};
const now = new Date("2026-12-01T12:00:00.000Z");
const record: GenericConnectionRecord = {
  integration: {
    id: "integration-omie",
    organizationId: "org-1",
    type: "financial_erp",
    provider: "omie",
    name: "Omie",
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
    id: "connection-omie",
    integrationId: "integration-omie",
    organizationId: "org-1",
    credentialType: "api_key",
    config: normalizeOmieConnectionConfig({}),
    encryptedSecret: "",
    secretIv: "",
    createdBy: "user-1",
    updatedBy: null,
    createdAt: now,
    updatedAt: now,
  },
};

function billingDocument(currency: string): IntegrationBillingDocumentPayload {
  return {
    externalId: "billing_document:57",
    documentNumber: "FAT-57",
    organizationId: "org-1",
    unitId: null,
    unitName: null,
    customerExternalId: "customer:12",
    customerName: "Alfa",
    totalCents: 123_456,
    currency,
    issueDate: "2026-12-10T12:00:00.000Z",
    dueDate: "2027-01-09T12:00:00.000Z",
    status: "issued",
    items: [],
  };
}

function service(currency: string): IntegrationCatalogItemPayload {
  return {
    externalId: "service:3",
    organizationId: "org-1",
    kind: "service",
    code: "SVC-3",
    name: "Calibração de balança",
    description: null,
    priceCents: 15_000,
    currency,
    unitOfMeasureId: null,
    categoryId: null,
    fiscalMetadata: null,
    active: true,
  };
}

/** A real OmieClient whose transport records every call. */
function recordingClient(calls: string[]) {
  const fetchImpl: typeof fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body));
    calls.push(body.call);
    return Response.json({
      codigo_cliente_omie: 2485994,
      codigo_cliente_integracao: "cf-customer-12",
      codigo_status: "0",
      descricao_status: "Cliente cadastrado com sucesso!",
    });
  };
  return new OmieClient({
    appKey: "key-123456",
    appSecret: "secret-123456",
    fetchImpl,
    pacer: new OmiePacer({ sleep: async () => undefined }),
    minRequestIntervalMs: 0,
    sleep: async () => undefined,
  });
}

describe("Omie refuses records in another currency than reais", () => {
  it("a CAD billing document is refused before any client or call (nor the customer auto-sync)", async () => {
    clientFactory.mockReset();
    const calls: string[] = [];
    const refused = pushOmieTargetRecord({
      record,
      target: "billing_document",
      env,
      payload: billingDocument("CAD"),
      client: recordingClient(calls),
    });
    await expect(refused).rejects.toMatchObject({
      code: "erp_currency_unsupported",
    });
    await expect(refused).rejects.toThrow(/O Omie recebe valores em reais/);
    expect(calls).toEqual([]);
    expect(clientFactory).not.toHaveBeenCalled();
  });

  it("a CAD service is refused before any call", async () => {
    clientFactory.mockReset();
    await expect(
      pushOmieTargetRecord({
        record,
        target: "catalog_item",
        env,
        payload: service("CAD"),
      }),
    ).rejects.toMatchObject({ code: "erp_currency_unsupported" });
    expect(clientFactory).not.toHaveBeenCalled();
  });

  it("a customer carries no amount and still goes", async () => {
    const calls: string[] = [];
    const pushed = await pushOmieTargetRecord({
      record,
      target: "customer",
      env,
      payload: {
        externalId: "customer:12",
        organizationId: "org-1",
        name: "Alfa",
        taxId: null,
        email: null,
        phone: null,
        address: null,
        createdAt: null,
        updatedAt: null,
      },
      client: recordingClient(calls),
    });
    expect(calls).toEqual(["UpsertCliente"]);
    expect(pushed.remoteEntityId).toBe("2485994");
  });
});
