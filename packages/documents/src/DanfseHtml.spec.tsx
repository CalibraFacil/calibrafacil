/** @jsxImportSource react */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DanfseHtml, type DanfseDocumentData } from "./DanfseHtml.js";

const KEY = "3550308221122233300018100000000000122612000015A7K3";

const party = {
  taxId: "45.997.418/0001-53",
  municipalRegistration: "-",
  phone: "-",
  name: "CLIENTE FIXTURE SA",
  municipality: "Campinas / SP",
  ibgeAndCep: "3509502 / 13.010-000",
  address: "Avenida Brasil, 200, Centro",
  email: "financeiro@cliente.example",
};

function data(overrides: Partial<DanfseDocumentData> = {}): DanfseDocumentData {
  const dash = "-";
  return {
    accessKey: KEY,
    testEnvironment: false,
    header: {
      municipality: "Município: São Paulo / SP",
      generatingEnvironment: "Sistema Nacional da NFS-e",
      environmentType: "Produção",
    },
    identification: {
      number: "12",
      competence: "09/12/2026",
      issuedAt: "10/12/2026 14:32:07",
      dpsNumber: "5",
      dpsSeries: "1",
      dpsIssuedAt: "10/12/2026 14:32:00",
      emitter: "Prestador",
      situation: "NFS-e Gerada",
      purpose: "NFS-e regular",
    },
    provider: {
      ...party,
      taxId: "11.222.333/0001-81",
      name: "LABORATORIO FIXTURE LTDA",
      simples: "Optante - Microempresa ou Empresa de ...",
      simplesRegime:
        "Regime de apuração dos tributos federais e municipal pelo SN",
      simplesIbsCbsRegime: dash,
      inSimples: true,
    },
    customer: party,
    recipient: "same",
    intermediary: null,
    service: {
      taxCodes: "17.09.01 / -",
      nbs: dash,
      place: "São Paulo / SP / BR",
      taxCodeDescription: "Perícias, laudos, exames técnicos.",
      description: "Calibração de balança <OS-42> & certificado",
    },
    municipalTax: {
      taxation: "Operação tributável",
      incidencePlace: "São Paulo / SP / BR",
      specialRegime: "Nenhum",
      immunity: dash,
      suspension: dash,
      suspensionProcess: dash,
      benefit: dash,
      benefitAmount: dash,
      adjustments: dash,
      unconditionalDiscount: dash,
      base: dash,
      rate: dash,
      retention: "Não Retido",
      amount: dash,
    },
    federalTax: {
      irrf: dash,
      socialSecurity: dash,
      socialContributions: dash,
      pisCofins: { pis: dash, cofins: dash, description: dash },
    },
    ibsCbs: {
      cstAndClass: dash,
      operation: dash,
      baseAdjustments: dash,
      base: dash,
      rateReductions: dash,
      rates: dash,
      municipalEffectiveRate: dash,
      municipalAmount: dash,
      stateEffectiveRate: dash,
      stateAmount: dash,
      ibsTotal: dash,
      cbsRate: dash,
      cbsEffectiveRate: dash,
      cbsTotal: dash,
    },
    simplesNacional: {
      grossRevenue: dash,
      ibsRate: dash,
      ibsAmount: dash,
      cbsRate: dash,
      cbsAmount: dash,
    },
    totals: {
      service: "R$ 450,00",
      unconditionalDiscount: dash,
      conditionalDiscount: dash,
      retentions: dash,
      net: "R$ 450,00",
      ibsCbs: dash,
      netWithIbsCbs: "R$ 450,00",
    },
    complementaryInformation: [
      "Inf. Cont.: Pedido 77",
      "Alíquota no Simples Nacional: 6,00%",
    ],
    ...overrides,
  };
}

function render(
  overrides: Partial<DanfseDocumentData> = {},
  state?: "authorized" | "canceled" | "substituted",
) {
  return renderToStaticMarkup(
    <DanfseHtml
      data={data(overrides)}
      state={state}
      qrCodeDataUrl="data:image/png;base64,QR"
      logoDataUrl="data:image/png;base64,LOGO"
    />,
  );
}

describe("DANFSe (NT 008 v1.03, standard model)", () => {
  it("is one A4 page with the header the note prescribes: logo, version title, municipality and environments", () => {
    const html = render();
    expect(html).toContain('data-pdf-layout="full-page"');
    expect(html).toContain("size: A4 portrait; margin: 2mm");
    expect(html).toContain('src="data:image/png;base64,LOGO"');
    expect(html).toContain("DANFSe v2.1");
    expect(html).toContain("Documento Auxiliar da NFS-e");
    expect(html).toContain("Município: São Paulo / SP");
    expect(html).toContain("Ambiente Gerador: Sistema Nacional da NFS-e");
    expect(html).toContain("Tipo de Ambiente: Produção");
    // A production note carries no "no legal value" mark and no watermark.
    expect(html).not.toContain("SEM VALIDADE JURÍDICA");
    expect(html).not.toContain('class="watermark"');
  });

  it("identifies the note and points the QR code's caption at the national portal", () => {
    const html = render();
    expect(html).toContain(KEY);
    expect(html).toContain('src="data:image/png;base64,QR"');
    expect(html).toContain(
      "A autenticidade desta NFS-e pode ser verificada pela leitura deste código QR ou pela consulta da chave de acesso no portal nacional da NFS-e",
    );
    for (const label of [
      "Chave de Acesso da NFS-e",
      "Número da NFS-e",
      "Competência da NFS-e",
      "Data e Hora da Emissão da NFS-e",
      "Número da DPS",
      "Série da DPS",
      "Data e Hora da Emissão da DPS",
      "Emitente da NFS-e",
      "Situação da NFS-e",
      "Finalidade",
    ]) {
      expect(html, label).toContain(label);
    }
    expect(html).toContain("10/12/2026 14:32:07");
  });

  it("prints every block of the model, with the allowed sentences for what the note does not identify", () => {
    const html = render();
    for (const title of [
      "Prestador / Fornecedor",
      "Tomador / Adquirente",
      "Serviço Prestado",
      "Tributação Municipal (ISSQN)",
      "Tributação Federal (Exceto CBS)",
      "Tributação IBS / CBS",
      "Simples Nacional",
      "Valor Total da NFS-e",
      "Informações Complementares",
    ]) {
      expect(html, title).toContain(title);
    }
    expect(html).toContain(
      "O destinatário é o próprio tomador/adquirente da operação",
    );
    expect(html).toContain(
      "Intermediário da operação não identificado na NFS-e",
    );
    expect(html).toContain("R$ 450,00");
    expect(html).toContain(
      "Inf. Cont.: Pedido 77 | Alíquota no Simples Nacional: 6,00%",
    );
    // Lines the note lets out when empty are left out.
    expect(html).not.toContain("Benefício Municipal");
    expect(html).not.toContain("Alíq. Total do IBS no Simples Nacional");
    // What a person typed is escaped.
    expect(html).toContain("&lt;OS-42&gt; &amp; certificado");
  });

  it("a note without a customer, outside the ISSQN or of a provider outside the Simples says so", () => {
    const base = data();
    const html = render({
      customer: null,
      recipient: null,
      municipalTax: null,
      provider: { ...base.provider, inSimples: false },
    });
    expect(html).toContain(
      "Tomador/Adquirente da operação não identificado na NFS-e",
    );
    expect(html).toContain(
      "Destinatário da operação não identificado na NFS-e",
    );
    expect(html).toContain(
      "Tributação Municipal (ISSQN) - Operação não sujeita ao ISSQN",
    );
    expect(html).not.toContain("Receita Bruta no Simples Nacional");
  });

  it("shows the optional lines when the note has their data", () => {
    const base = data();
    const html = render({
      municipalTax: base.municipalTax
        ? {
            ...base.municipalTax,
            unconditionalDiscount: "R$ 50,00",
            suspension: "Exigibilidade Suspensa por Decisão Judicial",
          }
        : null,
      simplesNacional: { ...base.simplesNacional, ibsRate: "0,10%" },
      federalTax: { ...base.federalTax, pisCofins: null },
    });
    expect(html).toContain("Total de Ajustes (Deduções/Reduções)");
    expect(html).toContain("Suspensão da Exigibilidade do ISSQN");
    expect(html).toContain("Alíq. Total do IBS no Simples Nacional");
    // After 2026 the PIS/COFINS line is not printed.
    expect(html).not.toContain("PIS - Débito Apuração Própria");
  });

  it("a test note says it has no legal value; canceled and substituted notes carry their watermark", () => {
    expect(render({ testEnvironment: true })).toContain(
      '<div class="no-legal-value">NFS-e SEM VALIDADE JURÍDICA</div>',
    );
    expect(render({}, "canceled")).toContain(
      '<div class="watermark"><span>CANCELADA</span></div>',
    );
    expect(render({}, "substituted")).toContain(
      '<div class="watermark"><span>SUBSTITUÍDA</span></div>',
    );
  });
});
