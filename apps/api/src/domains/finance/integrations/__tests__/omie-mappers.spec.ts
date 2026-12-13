import { describe, expect, it } from "vitest";
import {
  normalizeOmieConnectionConfig,
  type IntegrationBillingDocumentPayload,
} from "@calibra-facil/shared";
import {
  mapBillingDocumentToOmieReceivables,
  mapBillingDocumentToOmieServiceOrder,
  mapCatalogServiceToOmieServico,
  mapCustomerToOmieCliente,
  mapOmieDocumentTypeToPaymentMethod,
  mapOmieReceivableStatus,
  matchOmieReceivable,
  omieIntegrationCode,
  omieReceivableCode,
  parseOmieDate,
  parseOmieInstallmentNumber,
  parseOmieReceivableCode,
  splitBrazilianPhone,
  toOmieDate,
} from "../omie-mappers";

const config = normalizeOmieConnectionConfig({
  defaultCategoryCode: "1.01.02",
  defaultAccountId: "4242",
});

function billing(
  overrides: Partial<IntegrationBillingDocumentPayload> = {},
): IntegrationBillingDocumentPayload {
  return {
    externalId: "billing_document:57",
    documentNumber: "FAT-2026-0057",
    organizationId: "org",
    unitId: null,
    unitName: null,
    customerExternalId: "customer:12",
    customerName: "Metalúrgica Alfa",
    totalCents: 150_000,
    currency: "BRL",
    issueDate: "2026-12-10T12:00:00.000Z",
    dueDate: "2027-01-09T12:00:00.000Z",
    status: "issued",
    items: [
      {
        lineId: "l1",
        jobId: "j1",
        catalogItemExternalId: "service:4",
        description: "Calibração de manômetro",
        quantity: 2,
        unitPriceCents: 50_000,
        totalCents: 100_000,
      },
      {
        lineId: "l2",
        jobId: "j2",
        catalogItemExternalId: null,
        description: "Ajuste",
        quantity: 1,
        unitPriceCents: 50_000,
        totalCents: 50_000,
      },
    ],
    ...overrides,
  };
}

describe("integration codes", () => {
  it("turns our ids into Omie integration codes and back", () => {
    expect(omieIntegrationCode("customer:12")).toBe("cf-customer-12");
    expect(omieIntegrationCode("service:4")).toBe("cf-service-4");
    expect(omieReceivableCode(57, 2)).toBe("cf-bd-57-2");
    expect(parseOmieReceivableCode("cf-bd-57-2")).toEqual({
      documentId: 57,
      installmentNumber: 2,
    });
    expect(parseOmieReceivableCode("cf-bd-57")).toBeNull();
    expect(parseOmieReceivableCode("other-1-2")).toBeNull();
    expect(parseOmieReceivableCode(12)).toBeNull();
  });
});

describe("dates and values", () => {
  it("writes the lab's calendar day as dd/mm/aaaa", () => {
    expect(toOmieDate(new Date("2027-01-09T00:00:00.000Z"))).toBe("09/01/2027");
    // 01:00 UTC is still the 8th in São Paulo.
    expect(toOmieDate("2027-01-09T01:00:00.000Z")).toBe("08/01/2027");
    expect(parseOmieDate("09/01/2027")?.toISOString()).toBe(
      "2027-01-09T00:00:00.000Z",
    );
    expect(parseOmieDate("2027-01-09")).toBeNull();
  });

  it("splits Brazilian phones into DDD and number", () => {
    expect(splitBrazilianPhone("(11) 98765-4321")).toEqual({
      ddd: "11",
      number: "987654321",
    });
    expect(splitBrazilianPhone("+55 51 3333-4444")).toEqual({
      ddd: "51",
      number: "33334444",
    });
    expect(splitBrazilianPhone("")).toBeNull();
  });

  it("reads installment numbers", () => {
    expect(parseOmieInstallmentNumber("002/003")).toBe(2);
    expect(parseOmieInstallmentNumber("1/1")).toBe(1);
    expect(parseOmieInstallmentNumber(null)).toBe(1);
  });
});

describe("mapCustomerToOmieCliente", () => {
  it("maps a customer with address and integration code", () => {
    expect(
      mapCustomerToOmieCliente({
        externalId: "customer:12",
        organizationId: "org",
        name: "Metalúrgica Alfa Indústria e Comércio de Peças Usinadas de Precisão LTDA",
        taxId: "11.222.333/0001-81",
        email: "financeiro@alfa.test",
        phone: "(11) 3333-4444",
        address: null,
        addressParts: {
          street: "Rua das Flores",
          number: "100",
          neighbourhood: "Centro",
          city: "São Paulo",
          state: "sp",
          cep: "01001-000",
        },
        createdAt: null,
        updatedAt: null,
      }),
    ).toEqual({
      codigo_cliente_integracao: "cf-customer-12",
      razao_social:
        "Metalúrgica Alfa Indústria e Comércio de Peças Usinadas de P",
      nome_fantasia:
        "Metalúrgica Alfa Indústria e Comércio de Peças Usinadas de Precisão LTDA",
      tags: [{ tag: "CalibraFácil" }],
      cnpj_cpf: "11222333000181",
      email: "financeiro@alfa.test",
      telefone1_ddd: "11",
      telefone1_numero: "33334444",
      endereco: "Rua das Flores",
      endereco_numero: "100",
      bairro: "Centro",
      cidade: "São Paulo",
      estado: "SP",
      cep: "01001000",
    });
  });

  it("leaves an invalid tax id out instead of sending it", () => {
    const cliente = mapCustomerToOmieCliente({
      externalId: "customer:1",
      organizationId: "org",
      name: "Sem documento",
      taxId: "123",
      email: null,
      phone: null,
      address: "Av. Brasil, 1",
      createdAt: null,
      updatedAt: null,
    });
    expect(cliente).not.toHaveProperty("cnpj_cpf");
    expect(cliente.endereco).toBe("Av. Brasil, 1");
  });
});

describe("mapCatalogServiceToOmieServico", () => {
  it("maps a service with price and the default fiscal codes", () => {
    expect(
      mapCatalogServiceToOmieServico(
        {
          externalId: "service:4",
          organizationId: "org",
          kind: "service",
          code: "SVC-4",
          name: "Calibração de manômetro",
          description: null,
          priceCents: 25_050,
          currency: "BRL",
          unitOfMeasureId: null,
          categoryId: null,
          fiscalMetadata: null,
          active: true,
        },
        { defaultMunicipalServiceCode: "1401", defaultLc116Code: "14.01" },
      ),
    ).toEqual({
      intEditar: { cCodIntServ: "cf-service-4" },
      cabecalho: {
        cDescricao: "Calibração de manômetro",
        cCodigo: "SVC-4",
        nPrecoUnit: 250.5,
        cCodServMun: "1401",
        cCodLC116: "14.01",
      },
      descricao: { cDescrCompleta: "Calibração de manômetro" },
    });
  });

  it("refuses a product", () => {
    expect(() =>
      mapCatalogServiceToOmieServico(
        {
          externalId: "material:1",
          organizationId: "org",
          kind: "product",
          code: null,
          name: "Peça",
          description: null,
          priceCents: 100,
          currency: "BRL",
          unitOfMeasureId: null,
          categoryId: null,
          fiscalMetadata: null,
          active: true,
        },
        config,
      ),
    ).toThrow(/serviços/);
  });
});

describe("mapBillingDocumentToOmieReceivables", () => {
  it("pushes one receivable per installment, keyed by our code", () => {
    const lancamentos = mapBillingDocumentToOmieReceivables({
      payload: billing(),
      installments: [
        {
          installmentNumber: 2,
          dueDate: new Date("2027-02-09T00:00:00.000Z"),
          amountCents: 75_000,
        },
        {
          installmentNumber: 1,
          dueDate: new Date("2027-01-09T00:00:00.000Z"),
          amountCents: 75_000,
        },
      ],
      config,
    });

    expect(lancamentos).toHaveLength(2);
    expect(lancamentos[0]).toMatchObject({
      codigo_lancamento_integracao: "cf-bd-57-1",
      codigo_cliente_fornecedor_integracao: "cf-customer-12",
      data_vencimento: "09/01/2027",
      data_previsao: "09/01/2027",
      valor_documento: 750,
      codigo_categoria: "1.01.02",
      id_conta_corrente: 4242,
      numero_parcela: "001/002",
      numero_documento: "FAT-2026-0057",
      data_emissao: "10/12/2026",
    });
    expect(lancamentos[1]).toMatchObject({
      codigo_lancamento_integracao: "cf-bd-57-2",
      numero_parcela: "002/002",
      data_vencimento: "09/02/2027",
    });
  });

  it("falls back to one receivable for the whole amount on the due date", () => {
    const [only, ...rest] = mapBillingDocumentToOmieReceivables({
      payload: billing(),
      installments: [],
      config,
    });
    expect(rest).toEqual([]);
    expect(only).toMatchObject({
      codigo_lancamento_integracao: "cf-bd-57-1",
      valor_documento: 1500,
      data_vencimento: "09/01/2027",
      numero_parcela: "001/001",
    });
  });

  it("refuses without a revenue category, a customer, or when void/draft", () => {
    const noCategory = normalizeOmieConnectionConfig({});
    expect(() =>
      mapBillingDocumentToOmieReceivables({
        payload: billing(),
        installments: [],
        config: noCategory,
      }),
    ).toThrow(/categoria/);
    expect(() =>
      mapBillingDocumentToOmieReceivables({
        payload: billing({ customerExternalId: null }),
        installments: [],
        config,
      }),
    ).toThrow(/cliente/);
    expect(() =>
      mapBillingDocumentToOmieReceivables({
        payload: billing({ status: "void" }),
        installments: [],
        config,
      }),
    ).toThrow(/cancelado/);
    expect(() =>
      mapBillingDocumentToOmieReceivables({
        payload: billing({ status: "draft" }),
        installments: [],
        config,
      }),
    ).toThrow(/Emita/);
  });
});

describe("mapBillingDocumentToOmieServiceOrder", () => {
  const osConfig = normalizeOmieConnectionConfig({
    defaultCategoryCode: "1.01.02",
    billingMode: "service_order",
    serviceOrderStage: "50",
    defaultMunicipalServiceCode: "1401",
    defaultLc116Code: "14.01",
  });

  it("uses synced services by integration code and defaults for the rest", () => {
    const os = mapBillingDocumentToOmieServiceOrder({
      payload: billing(),
      installments: [],
      config: osConfig,
      syncedServiceExternalIds: new Set(["service:4"]),
    });

    expect(os).toEqual({
      Cabecalho: {
        cCodIntOS: "cf-bd-57",
        cCodIntCli: "cf-customer-12",
        dDtPrevisao: "09/01/2027",
        cEtapa: "50",
        cCodParc: "999",
        nQtdeParc: 1,
      },
      InformacoesAdicionais: {
        cDadosAdicNF:
          "CalibraFácil FAT-2026-0057\n- Calibração de manômetro\n- Ajuste",
        cCodCateg: "1.01.02",
        cNumPedido: "FAT-2026-0057",
      },
      ServicosPrestados: [
        {
          nSeqItem: 1,
          nQtde: 2,
          nValUnit: 500,
          cDescServ: "Calibração de manômetro",
          cCodIntServico: "cf-service-4",
        },
        {
          nSeqItem: 2,
          nQtde: 1,
          nValUnit: 500,
          cDescServ: "Ajuste",
          cCodServMun: "1401",
          cCodServLC116: "14.01",
        },
      ],
      Parcelas: [
        { nParcela: 1, dDtVenc: "09/01/2027", nValor: 1500, nPercentual: 100 },
      ],
    });
  });

  it("asks for the default codes when a line's service is not synced", () => {
    expect(() =>
      mapBillingDocumentToOmieServiceOrder({
        payload: billing(),
        installments: [],
        config: normalizeOmieConnectionConfig({ billingMode: "service_order" }),
        syncedServiceExternalIds: new Set(["service:4"]),
      }),
    ).toThrow(/LC 116/);
  });
});

describe("receivable status", () => {
  it.each([
    ["RECEBIDO", "PAID", false],
    ["CANCELADO", "VOID", false],
    ["ATRASADO", "OVERDUE", false],
    ["A VENCER", "OPEN", false],
    ["VENCE HOJE", "OPEN", false],
    ["EM ABERTO", "OPEN", false],
    ["PAGTO PARCIAL", "OPEN", true],
    ["???", "OPEN", true],
  ] as const)("%s → %s", (statusTitulo, installmentStatus, requiresReview) => {
    expect(mapOmieReceivableStatus(statusTitulo)).toEqual({
      installmentStatus,
      requiresReview,
    });
  });

  it("guesses the payment method from the document type", () => {
    expect(mapOmieDocumentTypeToPaymentMethod("BOL")).toBe("BOLETO");
    expect(mapOmieDocumentTypeToPaymentMethod("pix")).toBe("PIX");
    expect(mapOmieDocumentTypeToPaymentMethod("99999")).toBe("OTHER");
    expect(mapOmieDocumentTypeToPaymentMethod(undefined)).toBe("OTHER");
  });

  it("matches a receivable by our code, else by its service order", () => {
    expect(
      matchOmieReceivable({ codigo_lancamento_integracao: "cf-bd-57-2" }),
    ).toEqual({
      kind: "receivable_code",
      documentId: 57,
      installmentNumber: 2,
    });
    expect(
      matchOmieReceivable({ nCodOS: 998877, numero_parcela: "003/004" }),
    ).toEqual({
      kind: "service_order",
      serviceOrderId: "998877",
      installmentNumber: 3,
    });
    expect(matchOmieReceivable({ nCodOS: 0 })).toBeNull();
    expect(
      matchOmieReceivable({ codigo_lancamento_integracao: "ERP-123" }),
    ).toBeNull();
  });
});
