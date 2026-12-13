import { describe, expect, it } from "vitest";
import {
  normalizeOmieConnectionConfig,
  type IntegrationBillingDocumentPayload,
} from "@calibra-facil/shared";
import { createFinancialErpAdapter } from "../financial-erp-adapters";
import {
  OmieFinancialErpAdapter,
  type OmieAdapterLinks,
} from "../omie-adapter";
import { OmieApiError, OmieClient, OmiePacer } from "../omie-client";

type Call = {
  resource: string;
  method: string;
  param: Record<string, unknown>;
};

/** An OmieClient whose transport is a script of answers per method. */
function scriptedClient(
  answers: Record<string, Array<() => Response>>,
  calls: Call[],
) {
  const fetchImpl: typeof fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body));
    const resource = String(input)
      .replace("https://app.omie.com.br/api/v1/", "")
      .replace(/\/$/, "");
    calls.push({ resource, method: body.call, param: body.param[0] });
    const next = answers[body.call]?.shift();
    if (!next) throw new Error(`unexpected ${body.call}`);
    return next();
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

function memoryLinks() {
  const links = new Map<
    string,
    Parameters<OmieAdapterLinks["upsertLink"]>[0]
  >();
  const api: OmieAdapterLinks = {
    getExistingLink: async ({ target, localEntityId }) => {
      const link = links.get(`${target}|${localEntityId}`);
      return link
        ? {
            remoteEntityId: link.remoteEntityId,
            remoteEntityType: link.remoteEntityType ?? null,
          }
        : null;
    },
    upsertLink: async (link) => {
      links.set(`${link.target}|${link.localEntityId}`, link);
    },
  };
  return { links, api };
}

const payload: IntegrationBillingDocumentPayload = {
  externalId: "billing_document:57",
  documentNumber: "FAT-57",
  organizationId: "org",
  unitId: null,
  unitName: null,
  customerExternalId: "customer:12",
  customerName: "Alfa",
  totalCents: 100_000,
  currency: "BRL",
  issueDate: "2026-12-10T12:00:00.000Z",
  dueDate: "2027-01-09T12:00:00.000Z",
  status: "issued",
  items: [
    {
      lineId: "l1",
      jobId: "j1",
      catalogItemExternalId: "service:4",
      description: "Calibração",
      quantity: 1,
      unitPriceCents: 100_000,
      totalCents: 100_000,
    },
  ],
};

describe("OmieFinancialErpAdapter", () => {
  it("is what the shared factory builds for provider omie", () => {
    const calls: Call[] = [];
    const adapter = createFinancialErpAdapter({
      provider: "omie",
      integrationId: "i",
      organizationId: "org",
      config: normalizeOmieConnectionConfig({}),
      client: scriptedClient({}, calls),
    });
    expect(adapter).toBeInstanceOf(OmieFinancialErpAdapter);
    expect(adapter.provider).toBe("omie");
  });

  it("pushes one receivable per installment and links document and installments", async () => {
    const calls: Call[] = [];
    const { links, api } = memoryLinks();
    const adapter = new OmieFinancialErpAdapter({
      integrationId: "i",
      organizationId: "org",
      config: normalizeOmieConnectionConfig({ defaultCategoryCode: "1.01.02" }),
      client: scriptedClient(
        {
          UpsertContaReceber: [
            () =>
              Response.json({
                codigo_lancamento_omie: 9001,
                codigo_status: "0",
              }),
            () =>
              Response.json({
                codigo_lancamento_omie: 9002,
                codigo_status: "0",
              }),
          ],
        },
        calls,
      ),
      links: api,
      billing: {
        loadInstallments: async () => [
          {
            id: 501,
            installmentNumber: 1,
            dueDate: new Date("2027-01-09T00:00:00.000Z"),
            amountCents: 50_000,
          },
          {
            id: 502,
            installmentNumber: 2,
            dueDate: new Date("2027-02-09T00:00:00.000Z"),
            amountCents: 50_000,
          },
        ],
        listSyncedServiceExternalIds: async () => new Set(),
      },
    });

    const ref = await adapter.exportBillingDocument(payload);

    expect(
      calls.map((call) => call.param.codigo_lancamento_integracao),
    ).toEqual(["cf-bd-57-1", "cf-bd-57-2"]);
    expect(ref).toMatchObject({
      remoteEntityId: "9001",
      remoteDisplayId: "cf-bd-57-1",
      remoteEntityType: "omie_conta_receber",
    });
    expect(
      links.get("receivable_installment|receivable_installment:502"),
    ).toMatchObject({
      remoteEntityId: "9002",
      remoteDisplayId: "cf-bd-57-2",
      metadata: expect.objectContaining({ integrationCode: "cf-bd-57-2" }),
    });
    expect(links.get("billing_document|billing_document:57")).toMatchObject({
      remoteEntityId: "9001",
    });
  });

  it("creates a service order once and recovers one created earlier", async () => {
    const calls: Call[] = [];
    const { links, api } = memoryLinks();
    const config = normalizeOmieConnectionConfig({
      defaultCategoryCode: "1.01.02",
      billingMode: "service_order",
    });
    const adapter = new OmieFinancialErpAdapter({
      integrationId: "i",
      organizationId: "org",
      config,
      client: scriptedClient(
        {
          IncluirOS: [
            () =>
              Response.json(
                {
                  faultstring:
                    "ERROR: Ordem de Serviço já cadastrada para o Código de Integração [cf-bd-57]",
                },
                { status: 500 },
              ),
          ],
          ConsultarOS: [
            () =>
              Response.json({ Cabecalho: { nCodOS: 777, cNumOS: "000123" } }),
          ],
        },
        calls,
      ),
      links: api,
      billing: {
        loadInstallments: async () => [],
        listSyncedServiceExternalIds: async () => new Set(["service:4"]),
      },
    });

    const first = await adapter.exportBillingDocument(payload);
    expect(first).toMatchObject({
      remoteEntityId: "777",
      remoteDisplayId: "000123",
      remoteEntityType: "omie_ordem_servico",
    });
    expect(calls.map((call) => call.method)).toEqual([
      "IncluirOS",
      "ConsultarOS",
    ]);
    expect(calls[0]?.param).toMatchObject({
      ServicosPrestados: [
        expect.objectContaining({ cCodIntServico: "cf-service-4" }),
      ],
    });

    // Linked: not pushed again.
    const second = await adapter.exportBillingDocument(payload);
    expect(second.remoteEntityId).toBe("777");
    expect(calls).toHaveLength(2);
    expect(links.size).toBe(1);
  });

  it("lets an Omie refusal through untouched", async () => {
    const calls: Call[] = [];
    const adapter = new OmieFinancialErpAdapter({
      integrationId: "i",
      organizationId: "org",
      config: normalizeOmieConnectionConfig({}),
      client: scriptedClient(
        {
          UpsertCliente: [
            () =>
              Response.json(
                { faultstring: "ERROR: A chave de acesso não é válida" },
                { status: 500 },
              ),
          ],
        },
        calls,
      ),
    });

    await expect(
      adapter.upsertCustomer({
        externalId: "customer:1",
        organizationId: "org",
        name: "Alfa",
        taxId: null,
        email: null,
        phone: null,
        address: null,
        createdAt: null,
        updatedAt: null,
      }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        error instanceof OmieApiError && error.kind === "auth",
    );
  });
});
