import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DANFSE_EMPTY,
  ellipsis,
  formatDanfseMoney,
  formatDanfseTaxId,
  readDanfseFields,
} from "./danfse";

const KEY = "3550308221122233300018100000000000122612000015A7K3";

const NOTE = readFileSync(
  new URL("../fixtures/nfse-authorized.xml", import.meta.url),
  "utf8",
);

function fields(xml = NOTE) {
  const read = readDanfseFields(xml);
  if (!read) throw new Error("not an NFS-e");
  return read;
}

describe("the fields of the DANFSe (NT 008 v1.03), read from the NFS-e XML", () => {
  it("identifies the note with its key, numbers and dates as the note writes them", () => {
    const danfse = fields();
    expect(danfse.accessKey).toBe(KEY);
    expect(danfse.consultUrl).toBe(
      `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${KEY}`,
    );
    expect(danfse.identification).toEqual({
      number: "12",
      competence: "09/12/2026",
      issuedAt: "10/12/2026 14:32:07",
      dpsNumber: "5",
      dpsSeries: "1",
      dpsIssuedAt: "10/12/2026 14:32:00",
      emitter: "Prestador",
      situation: "NFS-e Gerada",
      purpose: "NFS-e regular",
    });
    expect(danfse.header).toEqual({
      municipality: "Município: São Paulo / SP",
      generatingEnvironment: "Sistema Nacional da NFS-e",
      environmentType: "Homologação",
    });
    expect(danfse.testEnvironment).toBe(true);
    expect(
      fields(NOTE.replace("<tpAmb>2</tpAmb>", "<tpAmb>1</tpAmb>"))
        .testEnvironment,
    ).toBe(false);
  });

  it("the provider's name and address come from the emitter the national system wrote", () => {
    expect(fields().provider).toEqual({
      taxId: "11.222.333/0001-81",
      municipalRegistration: "123456",
      phone: DANFSE_EMPTY,
      name: "LABORATORIO FIXTURE LTDA",
      municipality: "São Paulo / SP",
      ibgeAndCep: "3550308 / 01.001-000",
      address: "Rua das Medidas, 100, Centro",
      email: DANFSE_EMPTY,
      simples: "Optante - Microempresa ou Empresa de ...",
      simplesRegime:
        "Regime de apuração dos tributos federais e municipal pelo SN",
      simplesIbsCbsRegime: DANFSE_EMPTY,
      inSimples: true,
    });
  });

  it("the customer is the DPS's; the recipient is the customer when indDest is 0; no intermediary", () => {
    const danfse = fields();
    expect(danfse.customer).toEqual({
      taxId: "45.997.418/0001-53",
      municipalRegistration: DANFSE_EMPTY,
      phone: DANFSE_EMPTY,
      name: "CLIENTE FIXTURE SA",
      municipality: "Campinas / SP",
      ibgeAndCep: "3509502 / 13.010-000",
      address: "Avenida Brasil, 200, Centro",
      email: "financeiro@cliente.example",
    });
    expect(danfse.recipient).toBe("same");
    expect(danfse.intermediary).toBeNull();

    const anonymous = fields(NOTE.replace(/<toma>.*<\/toma>/s, ""));
    expect(anonymous.customer).toBeNull();
  });

  it("the service, the municipal taxation and the totals mirror the XML", () => {
    const danfse = fields();
    expect(danfse.service).toMatchObject({
      taxCodes: "17.09.01 / -",
      nbs: DANFSE_EMPTY,
      place: "São Paulo / SP / BR",
      taxCodeDescription:
        "Perícias, laudos, exames técnicos e análises técnicas.",
    });
    expect(danfse.service.description).toContain("OS-2026-0042");
    expect(danfse.municipalTax).toMatchObject({
      taxation: "Operação tributável",
      incidencePlace: "São Paulo / SP / BR",
      specialRegime: "Nenhum",
      retention: "Não Retido",
    });
    expect(danfse.totals).toMatchObject({
      service: "R$ 450,00",
      unconditionalDiscount: DANFSE_EMPTY,
      net: "R$ 450,00",
      ibsCbs: DANFSE_EMPTY,
      netWithIbsCbs: "R$ 450,00",
    });
    expect(new Set(Object.values(danfse.ibsCbs))).toEqual(
      new Set([DANFSE_EMPTY]),
    );
    expect(new Set(Object.values(danfse.simplesNacional))).toEqual(
      new Set([DANFSE_EMPTY]),
    );
  });

  it("reads the IBS/CBS the national system computed when the note carries it", () => {
    const withIbs = NOTE.replace(
      "<DPS versao",
      "<IBSCBS><cLocalidadeIncid>3550308</cLocalidadeIncid><valores><vBC>450.00</vBC><vReceitaBrutaSN>450.00</vReceitaBrutaSN><uf><pIBSUF>0.10</pIBSUF></uf><mun><pIBSMun>0.05</pIBSMun></mun><fed><pCBS>0.90</pCBS></fed></valores><totCIBS><vTotNF>454.50</vTotNF><gIBS><vIBSTot>0.45</vIBSTot></gIBS><gCBS><vCBS>4.05</vCBS></gCBS></totCIBS></IBSCBS><DPS versao",
    );
    const danfse = fields(withIbs);
    expect(danfse.ibsCbs).toMatchObject({
      base: "R$ 450,00",
      rates: "0,10% / 0,05%",
      cbsRate: "0,90%",
      ibsTotal: "R$ 0,45",
      cbsTotal: "R$ 4,05",
      operation: "- / 3550308 / São Paulo / SP",
    });
    expect(danfse.simplesNacional.grossRevenue).toBe("R$ 450,00");
    expect(danfse.totals.ibsCbs).toBe("R$ 4,50");
    expect(danfse.totals.netWithIbsCbs).toBe("R$ 454,50");
  });

  function simplesNote(regime: "1" | "3", computed: string) {
    return NOTE.replace(
      "<regApTribSN>1</regApTribSN>",
      `<regApTribSN>1</regApTribSN><regApIBSCBSSN>${regime}</regApIBSCBSSN>`,
    )
      .replace(
        "</valores></infDPS>",
        "</valores><IBSCBS><cIndOp>050102</cIndOp><valores><trib><CST>000</CST><cClassTrib>000001</cClassTrib><gIBSCBS></gIBSCBS></trib></valores></IBSCBS></infDPS>",
      )
      .replace("<DPS versao", `${computed}<DPS versao`);
  }

  it("a Simples note declared by this system: the declared class, the regime, and the Simples amounts", () => {
    const danfse = fields(
      simplesNote(
        "1",
        "<IBSCBS><cLocalidadeIncid>3509502</cLocalidadeIncid><valores><vBC>450.00</vBC><vReceitaBrutaSN>450.00</vReceitaBrutaSN><uf><pIBSUF>0.05</pIBSUF></uf><mun><pIBSMun>0.05</pIBSMun></mun><fed><pCBS>0.90</pCBS></fed></valores><totCIBS><vTotNF>450.00</vTotNF><gTribSN><pIBSSN>0.10</pIBSSN><vIBSSN>0.45</vIBSSN><pCBSSN>0.90</pCBSSN><vCBSSN>4.05</vCBSSN></gTribSN></totCIBS></IBSCBS>",
      ),
    );
    expect(danfse.provider.simplesIbsCbsRegime).toBe("1");
    expect(danfse.ibsCbs.cstAndClass).toBe("000 / 000001");
    expect(danfse.ibsCbs.operation).toBe("050102 / 3509502 / Campinas / SP");
    expect(danfse.simplesNacional).toEqual({
      grossRevenue: "R$ 450,00",
      ibsRate: "0,10%",
      ibsAmount: "R$ 0,45",
      cbsRate: "0,90%",
      cbsAmount: "R$ 4,05",
    });
    expect(danfse.totals.net).toBe("R$ 450,00");
    expect(danfse.totals.netWithIbsCbs).toBe("R$ 450,00");
  });

  it("IBS and CBS paid outside the Simples: the note's total is the net plus the two taxes", () => {
    const danfse = fields(
      simplesNote(
        "3",
        "<IBSCBS><cLocalidadeIncid>3550308</cLocalidadeIncid><valores><vBC>450.00</vBC><vReceitaBrutaSN>450.00</vReceitaBrutaSN><uf><pIBSUF>0.05</pIBSUF></uf><mun><pIBSMun>0.05</pIBSMun></mun><fed><pCBS>8.80</pCBS></fed></valores><totCIBS><vTotNF>490.05</vTotNF><gIBS><vIBSTot>0.45</vIBSTot></gIBS><gCBS><vCBS>39.60</vCBS></gCBS></totCIBS></IBSCBS>",
      ),
    );
    expect(danfse.provider.simplesIbsCbsRegime).toBe("3");
    expect(danfse.ibsCbs.cstAndClass).toBe("000 / 000001");
    expect(danfse.totals.net).toBe("R$ 450,00");
    expect(danfse.totals.ibsCbs).toBe("R$ 40,05");
    expect(danfse.totals.netWithIbsCbs).toBe("R$ 490,05");
  });

  it("federal taxation: dashes when the note has none; PIS/COFINS only for a competence up to 2026", () => {
    expect(fields().federalTax).toEqual({
      irrf: DANFSE_EMPTY,
      socialSecurity: DANFSE_EMPTY,
      socialContributions: DANFSE_EMPTY,
      pisCofins: {
        pis: DANFSE_EMPTY,
        cofins: DANFSE_EMPTY,
        description: DANFSE_EMPTY,
      },
    });
    expect(
      fields(
        NOTE.replace(
          "<dCompet>2026-12-09</dCompet>",
          "<dCompet>2027-01-05</dCompet>",
        ),
      ).federalTax.pisCofins,
    ).toBeNull();

    const retained = NOTE.replace(
      "<totTrib>",
      "<tribFed><piscofins><CST>01</CST><vPis>2.93</vPis><vCofins>13.50</vCofins><tpRetPisCofins>1</tpRetPisCofins></piscofins><vRetIRRF>6.75</vRetIRRF><vRetCSLL>4.50</vRetCSLL></tribFed><totTrib>",
    );
    expect(fields(retained).federalTax).toEqual({
      irrf: "R$ 6,75",
      socialSecurity: DANFSE_EMPTY,
      socialContributions: "R$ 20,93",
      pisCofins: {
        pis: "R$ 0,00",
        cofins: "R$ 0,00",
        description: "PIS/COFINS Retidos",
      },
    });
  });

  it("always states the approximate taxes: the Simples rate, values, or dashes", () => {
    expect(fields().complementaryInformation.at(-1)).toMatch(
      /^(Totais Aproximados dos Tributos cfe\. Lei nº 12\.741\/2012: |Alíquota no Simples Nacional: )/,
    );
    const simples = NOTE.replace(
      /<totTrib>.*<\/totTrib>/s,
      "<totTrib><pTotTribSN>6.00</pTotTribSN></totTrib>",
    );
    expect(fields(simples).complementaryInformation).toEqual([
      "Alíquota no Simples Nacional: 6,00%",
    ]);
    const none = NOTE.replace(
      /<totTrib>.*<\/totTrib>/s,
      "<totTrib><indTotTrib>0</indTotTrib></totTrib>",
    );
    expect(fields(none).complementaryInformation).toEqual([
      "Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: -; Estaduais: -; Municipais: -",
    ]);
  });

  it("formats identifiers and amounts as the note specifies, and cuts long texts with reticences", () => {
    expect(formatDanfseTaxId("52998224725")).toBe("529.982.247-25");
    expect(formatDanfseTaxId(null)).toBe(DANFSE_EMPTY);
    expect(formatDanfseMoney("1234567.5")).toBe("R$ 1.234.567,50");
    expect(formatDanfseMoney(null)).toBe(DANFSE_EMPTY);
    expect(ellipsis("x".repeat(50), 40)).toBe(`${"x".repeat(37)}...`);
    expect(ellipsis("curto", 40)).toBe("curto");
  });

  it("is null for a text that is not an NFS-e", () => {
    expect(readDanfseFields("<DPS/>")).toBeNull();
    expect(readDanfseFields("not xml")).toBeNull();
  });
});
