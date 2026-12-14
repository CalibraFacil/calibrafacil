import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { makeFixtureCa } from "@calibra-facil/signing/testing";
import { openNfseCredential } from "./credential";
import {
  DPS_PROBLEM_MESSAGES,
  DPS_PROBLEMS,
  PROVIDER_INCIDENCE_TAX_CODES,
  buildInfDps,
  buildSignedDps,
  customerRegistration,
  dpsIdOf,
  findDpsProblems,
  verifyDpsSignature,
  formatDpsInstant,
  type DpsInput,
} from "./dps";
import { NFSE_NAMESPACE } from "./nfse-xml";
import {
  DPS_SIGNATURE_PROFILE,
  XMLDSIG_SHA1,
  XMLDSIG_SHA256,
  verifyEnveloped,
} from "./signature";
import { makeIcpFixtureCertificate } from "./testing";
import { resolveDpsReadings, type DpsReadings } from "./dps-readings";
import { serializeXml } from "./xml";
import { validateAgainstXsd, type XsdLayout } from "./xsd.testing";

const ca = makeFixtureCa();
const fixture = makeIcpFixtureCertificate(ca, {
  password: "secret",
  cnpj: "11222333000181",
});
const credential = openNfseCredential(fixture.p12, "secret");

function sameCityCustomer(): DpsInput["customer"] {
  return {
    taxId: "45.997.418/0001-53",
    name: "Cliente Fixture SA",
    address: {
      municipalityCode: "3550308",
      cep: "01310-100",
      street: "Avenida Paulista",
      number: "1000",
      complement: null,
      neighbourhood: "Bela Vista",
    },
    email: null,
  };
}

function input(overrides: Partial<DpsInput> = {}): DpsInput {
  return {
    environment: "restricted_production",
    issuedAt: new Date("2026-12-10T17:32:00.000Z"),
    series: 1,
    number: 5,
    competenceDate: "2026-12-09",
    provider: {
      cnpj: "11.222.333/0001-81",
      municipalityCode: "3550308",
      municipalRegistration: "123456",
      simplesOption: "me_epp",
      simplesTaxRegime: "all_inside_simples",
      ibsCbsSimplesRegime: null,
      specialTaxRegime: "none",
      phone: "(11) 3333-4444",
      email: "fiscal@lab.example",
    },
    customer: {
      taxId: "45.997.418/0001-53",
      name: "Cliente Fixture SA",
      address: {
        municipalityCode: "3509502",
        cep: "13010-000",
        street: "Avenida Brasil",
        number: "200",
        complement: null,
        neighbourhood: "Centro",
      },
      email: "financeiro@cliente.example",
    },
    service: {
      placeMunicipalityCode: "3550308",
      nationalTaxCode: "170901",
      municipalTaxCode: null,
      nbsCode: "114044200",
      simplesActivityCode: null,
      description: "Calibração de balança. Certificado CAL-2026-0101.",
    },
    amounts: { serviceCents: 45_000, unconditionalDiscountCents: 0 },
    iss: { retention: "not_retained", rateBps: null },
    approximateTaxBps: null,
    ibsCbs: null,
    ...overrides,
  };
}

describe("DPS identity and formats", () => {
  it("the identity is the 45 characters the schema documents", () => {
    const id = dpsIdOf({
      municipalityCode: "3550308",
      providerCnpj: "11.222.333/0001-81",
      series: 1,
      number: 5,
    });
    expect(id).toBe("DPS355030821122233300018100001000000000000005");
    expect(id).toHaveLength(45);
    expect(buildInfDps(input()).attributes.Id).toBe(id);
  });

  it("writes the issue instant in Brasília time with an offset, as the schema requires", () => {
    expect(formatDpsInstant(new Date("2026-12-10T17:32:00.000Z"))).toBe(
      "2026-12-10T14:32:00-03:00",
    );
    expect(formatDpsInstant(new Date("2026-12-11T01:00:00.000Z"))).toBe(
      "2026-12-10T22:00:00-03:00",
    );
  });

  it("reads the customer as a CNPJ or a CPF, and as nothing when the check digits are wrong", () => {
    expect(customerRegistration("45.997.418/0001-53")).toEqual({
      kind: "CNPJ",
      value: "45997418000153",
    });
    expect(customerRegistration("529.982.247-25")).toEqual({
      kind: "CPF",
      value: "52998224725",
    });
    expect(customerRegistration("45.997.418/0001-54")).toBeNull();
    expect(customerRegistration("111.111.111-11")).toBeNull();
    expect(customerRegistration(null)).toBeNull();
  });
});

describe("the DPS against the official schema (v1.02)", () => {
  async function expectValid(dpsInput: DpsInput) {
    const { xml } = buildSignedDps(dpsInput, credential);
    const validation = await validateAgainstXsd(xml, "DPS");
    expect(validation.errors).toEqual([]);
    expect(validation.valid).toBe(true);
    return xml;
  }

  it("an ME/EPP that computes its taxes inside the Simples, ISS not retained", async () => {
    const xml = await expectValid(input());
    expect(xml).toContain("<tpAmb>2</tpAmb>");
    expect(xml).toContain(
      "<opSimpNac>3</opSimpNac><regApTribSN>1</regApTribSN>",
    );
    expect(xml).toContain("<tpRetISSQN>1</tpRetISSQN>");
    expect(xml).not.toContain("<pAliq>");
    expect(xml).toContain("<indTotTrib>0</indTotTrib>");
    expect(xml).toContain("<vServ>450.00</vServ>");
    expect(xml).not.toMatch(/<prest>.*<xNome>.*<\/prest>/);
  });

  it("ISS retained by the customer: the rate is stated and the address is there", async () => {
    const xml = await expectValid(
      input({
        iss: { retention: "retained_by_customer", rateBps: 250 },
        customer: sameCityCustomer(),
      }),
    );
    expect(xml).toContain("<tpRetISSQN>2</tpRetISSQN><pAliq>2.50</pAliq>");
    expect(xml).toContain("<cMun>3550308</cMun><CEP>01310100</CEP>");
  });

  it("a MEI, a CPF customer without an address, a discount, the municipal code and the approximate tax", async () => {
    const mei = await expectValid(
      input({
        provider: {
          ...input().provider,
          simplesOption: "mei",
          simplesTaxRegime: null,
          municipalRegistration: null,
          phone: null,
          email: null,
        },
        customer: {
          taxId: "529.982.247-25",
          name: "Fulano de Tal",
          address: null,
          email: null,
        },
        approximateTaxBps: 600,
      }),
    );
    expect(mei).toContain("<opSimpNac>2</opSimpNac><regEspTrib>0</regEspTrib>");
    expect(mei).toContain("<CPF>52998224725</CPF>");
    expect(mei).not.toContain("<regApTribSN>");
    expect(mei).toContain("<indTotTrib>0</indTotTrib>");

    const full = await expectValid(
      input({
        service: { ...input().service, municipalTaxCode: "001" },
        amounts: { serviceCents: 45_000, unconditionalDiscountCents: 5_000 },
        approximateTaxBps: 650,
        environment: "production",
      }),
    );
    expect(full).toContain("<tpAmb>1</tpAmb>");
    expect(full).toContain("<cTribMun>001</cTribMun><cNBS>114044200</cNBS>");
    expect(full).toContain("<vDescIncond>50.00</vDescIncond>");
    expect(full).toContain("<pTotTribSN>6.50</pTotTribSN>");
  });

  it("escapes what a person typed and keeps a long description inside the 2000 characters", async () => {
    const xml = await expectValid(
      input({
        customer: {
          ...input().customer,
          name: 'Aço & Cia <Matriz> "Sul"',
        },
        service: {
          ...input().service,
          description: `Linha 1\nLinha 2 ${"x".repeat(2100)}`,
        },
      }),
    );
    expect(xml).toContain('<xNome>Aço &amp; Cia &lt;Matriz&gt; "Sul"</xNome>');
    const description =
      /<xDescServ>([\s\S]*?)<\/xDescServ>/.exec(xml)?.[1] ?? "";
    expect(description.length).toBe(2000);
    expect(description.endsWith("…")).toBe(true);
  });
});

describe("the IBS and CBS group, from competence 2027-01-01", () => {
  const RELEASE: DpsReadings = { simplesFields: true, emptyClassGroup: false };
  const PLACES = {
    at_lab: "050101",
    on_site: "050102",
  } as const;
  const REGIMES = [
    ["inside_simples", "1"],
    ["cbs_inside_ibs_regular", "2"],
    ["outside_simples", "3"],
  ] as const;

  function in2027(overrides: Partial<DpsInput> = {}): DpsInput {
    const base = input();
    return input({
      issuedAt: new Date("2027-01-04T13:00:00.000Z"),
      competenceDate: "2027-01-04",
      provider: { ...base.provider, ibsCbsSimplesRegime: "inside_simples" },
      service: { ...base.service, simplesActivityCode: "09" },
      ibsCbs: { operationCode: "050101", cst: "000", classCode: "000001" },
      readings: RELEASE,
      ...overrides,
    });
  }

  async function expectValid(dpsInput: DpsInput, layout: XsdLayout) {
    const { xml } = buildSignedDps(dpsInput, credential);
    const validation = await validateAgainstXsd(xml, "DPS", layout);
    expect(validation.errors).toEqual([]);
    return xml;
  }

  for (const [place, operationCode] of Object.entries(PLACES)) {
    for (const [regime, code] of REGIMES) {
      it(`golden: ME/EPP, service ${place}, regime ${code}`, async () => {
        const dpsInput = in2027({
          provider: {
            ...in2027().provider,
            ibsCbsSimplesRegime: regime,
          },
          service: {
            ...in2027().service,
            placeMunicipalityCode: place === "on_site" ? "3509502" : "3550308",
          },
          ibsCbs: { operationCode, cst: "000", classCode: "000001" },
        });
        expect(findDpsProblems(dpsInput)).toEqual([]);
        const xml = await expectValid(dpsInput, "v1.02+nt009-release4");
        expect(xml).toContain(
          `<regApTribSN>1</regApTribSN><regApIBSCBSSN>${code}</regApIBSCBSSN><regEspTrib>0</regEspTrib>`,
        );
        expect(xml).toContain(
          "<cNBS>114044200</cNBS><cAtvSN>09</cAtvSN><xDescServ>",
        );
        expect(xml).toContain(
          `</valores><IBSCBS><cIndOp>${operationCode}</cIndOp><valores><trib><CST>000</CST><cClassTrib>000001</cClassTrib></trib></valores></IBSCBS></infDPS>`,
        );
        await expect(serializeXml(buildInfDps(dpsInput))).toMatchFileSnapshot(
          `../fixtures/golden/dps-ibscbs-${place}-regime-${code}.xml`,
        );
      });
    }
  }

  it("before the Simples release the group alone is sent, valid against today's official schema", async () => {
    const dpsInput = in2027({
      readings: resolveDpsReadings({
        issuedAt: new Date("2026-12-23T15:00:00Z"),
      }),
    });
    expect(dpsInput.readings).toEqual({
      simplesFields: false,
      emptyClassGroup: false,
    });
    const xml = await expectValid(dpsInput, "v1.02");
    expect(xml).toContain("<IBSCBS><cIndOp>050101</cIndOp>");
    expect(xml).not.toContain("regApIBSCBSSN");
    expect(xml).not.toContain("cAtvSN");
  });

  it("a MEI declares the group without the ME/EPP fields", async () => {
    const base = in2027();
    const dpsInput = in2027({
      provider: {
        ...base.provider,
        simplesOption: "mei",
        simplesTaxRegime: null,
        ibsCbsSimplesRegime: null,
      },
      service: { ...base.service, simplesActivityCode: null },
    });
    expect(findDpsProblems(dpsInput)).toEqual([]);
    const xml = await expectValid(dpsInput, "v1.02");
    expect(xml).toContain("<opSimpNac>2</opSimpNac><regEspTrib>0</regEspTrib>");
    expect(xml).toContain("<IBSCBS>");
    expect(xml).not.toContain("cAtvSN");
  });

  it("the empty class group is a switch, sent only for a class taxed in full", async () => {
    const empty = in2027({
      readings: { simplesFields: true, emptyClassGroup: true },
    });
    const xml = await expectValid(empty, "v1.02+nt009-release4");
    expect(xml).toContain(
      "<cClassTrib>000001</cClassTrib><gIBSCBS></gIBSCBS></trib>",
    );
    const other = await expectValid(
      in2027({
        readings: { simplesFields: true, emptyClassGroup: true },
        ibsCbs: { operationCode: "050101", cst: "200", classCode: "200001" },
      }),
      "v1.02+nt009-release4",
    );
    expect(other).not.toContain("gIBSCBS");
  });

  it("the switches follow the published release date unless set", () => {
    const before = new Date("2026-12-24T02:59:00Z");
    const after = new Date("2026-12-24T03:00:00Z");
    expect(resolveDpsReadings({ issuedAt: before }).simplesFields).toBe(false);
    expect(resolveDpsReadings({ issuedAt: after })).toEqual({
      simplesFields: true,
      emptyClassGroup: true,
    });
    expect(
      resolveDpsReadings({ issuedAt: after, simplesFields: "off" }),
    ).toEqual({ simplesFields: false, emptyClassGroup: false });
    expect(
      resolveDpsReadings({
        issuedAt: before,
        simplesFields: "on",
        emptyClassGroup: "off",
      }),
    ).toEqual({ simplesFields: true, emptyClassGroup: false });
  });

  it("names what is missing or wrong", () => {
    const base = in2027();
    const cases: Array<[Partial<DpsInput>, string]> = [
      [{ ibsCbs: null }, "competence_requires_ibscbs"],
      [
        { service: { ...base.service, nbsCode: null } },
        "nbs_required_with_ibscbs",
      ],
      [
        { ibsCbs: { operationCode: "5010", cst: "000", classCode: "000001" } },
        "ibscbs_operation_invalid",
      ],
      [
        {
          ibsCbs: { operationCode: "050101", cst: "000", classCode: "200001" },
        },
        "ibscbs_classification_invalid",
      ],
      [
        { provider: { ...base.provider, ibsCbsSimplesRegime: null } },
        "ibscbs_simples_regime_missing",
      ],
      [
        { service: { ...base.service, simplesActivityCode: null } },
        "simples_activity_missing",
      ],
      [
        { service: { ...base.service, simplesActivityCode: "10" } },
        "simples_activity_mismatch",
      ],
    ];
    for (const [overrides, problem] of cases) {
      expect(findDpsProblems(in2027(overrides))).toEqual([problem]);
      expect(
        DPS_PROBLEM_MESSAGES[problem as keyof typeof DPS_PROBLEM_MESSAGES],
      ).not.toMatch(/art\.|§|E0\d{3}/);
    }
  });

  it("after the Simples release an ME/EPP needs the regime and the activity even in 2026", () => {
    const december = input({
      issuedAt: new Date("2026-12-28T13:00:00.000Z"),
      competenceDate: "2026-12-28",
      readings: RELEASE,
    });
    expect(findDpsProblems(december)).toEqual([
      "ibscbs_simples_regime_missing",
      "simples_activity_missing",
    ]);
  });
});

describe("optional contact data", () => {
  it("a phone or an e-mail that does not fit the schema is left out, never sent wrong", async () => {
    const base = input();
    const { xml } = buildSignedDps(
      {
        ...base,
        provider: { ...base.provider, phone: "123", email: "sem arroba" },
        customer: { ...base.customer, email: `${"a".repeat(80)}@x.test` },
      },
      credential,
    );
    expect(xml).not.toContain("<fone>");
    expect(xml).not.toContain("<email>");
    expect((await validateAgainstXsd(xml, "DPS")).valid).toBe(true);

    const kept = buildSignedDps(
      {
        ...base,
        provider: {
          ...base.provider,
          phone: "(11) 3333-4444",
          email: " lab@exemplo.test ",
        },
      },
      credential,
    ).xml;
    expect(kept).toContain("<fone>1133334444</fone>");
    expect(kept).toContain("<email>lab@exemplo.test</email>");
    expect((await validateAgainstXsd(kept, "DPS")).valid).toBe(true);
  });
});

describe("truncation", () => {
  it("cuts a long name on a character boundary, never inside a surrogate pair", () => {
    const base = input();
    const { xml } = buildSignedDps(
      {
        ...base,
        customer: {
          ...base.customer,
          name: `${"A".repeat(298)}😀${"B".repeat(5)}`,
        },
      },
      credential,
    );
    const name = /<xNome>([^<]*)<\/xNome>/.exec(xml)?.[1] ?? "";
    expect(Array.from(name)).toHaveLength(300);
    expect(name.endsWith("😀…")).toBe(true);
    expect(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(
        name,
      ),
    ).toBe(false);
  });
});

describe("what stops a DPS before it is built", () => {
  it("a valid input has no problem, and every problem has its message", () => {
    expect(findDpsProblems(input())).toEqual([]);
    for (const problem of DPS_PROBLEMS) {
      expect(DPS_PROBLEM_MESSAGES[problem]).not.toBe("");
    }
  });

  it("a provider outside the Simples Nacional is refused, with the reason", () => {
    const problems = findDpsProblems(
      input({
        provider: {
          ...input().provider,
          simplesOption: "not_optant",
          simplesTaxRegime: null,
        },
      }),
    );
    expect(problems).toEqual(["provider_not_in_simples"]);
    expect(DPS_PROBLEM_MESSAGES.provider_not_in_simples).toContain("IBS e CBS");
    expect(() =>
      buildInfDps(
        input({
          provider: { ...input().provider, simplesOption: "not_optant" },
        }),
      ),
    ).toThrow();
  });

  it("a competence date from 2027-01-01 is refused while the DPS cannot declare IBS and CBS", () => {
    const inJanuary = { issuedAt: new Date("2027-01-04T13:00:00.000Z") };
    expect(
      findDpsProblems(input({ ...inJanuary, competenceDate: "2026-12-31" })),
    ).toEqual([]);
    expect(
      findDpsProblems(input({ ...inJanuary, competenceDate: "2027-01-01" })),
    ).toEqual(["competence_requires_ibscbs"]);
    expect(
      findDpsProblems(
        input({
          ...inJanuary,
          competenceDate: "2027-01-04",
          provider: {
            ...input().provider,
            simplesOption: "mei",
            simplesTaxRegime: null,
          },
        }),
      ),
    ).toEqual(["competence_requires_ibscbs"]);
    expect(DPS_PROBLEM_MESSAGES.competence_requires_ibscbs).toContain(
      "Emissor Nacional",
    );
    expect(DPS_PROBLEM_MESSAGES.competence_requires_ibscbs).toContain(
      "Vincular NFS-e",
    );
    expect(() =>
      buildInfDps(input({ ...inJanuary, competenceDate: "2027-01-01" })),
    ).toThrow(/competence_requires_ibscbs/);
  });

  it("names each missing or wrong piece of data", () => {
    const cases: Array<[Partial<DpsInput>, string]> = [
      [{ series: 70000 }, "series_out_of_range"],
      [{ number: 0 }, "number_invalid"],
      [{ competenceDate: "09/12/2026" }, "competence_date_invalid"],
      [{ competenceDate: "2026-12-11" }, "competence_after_issue"],
      [
        { customer: { ...input().customer, taxId: "123" } },
        "customer_tax_id_invalid",
      ],
      [
        { customer: { ...input().customer, name: "  " } },
        "customer_name_missing",
      ],
      [
        {
          customer: {
            ...input().customer,
            address: {
              municipalityCode: "9999999",
              cep: "13010000",
              street: "Rua",
              number: "1",
              complement: null,
              neighbourhood: "Centro",
            },
          },
        },
        "customer_address_incomplete",
      ],
      [
        { service: { ...input().service, placeMunicipalityCode: "0000001" } },
        "place_municipality_unknown",
      ],
      [
        { service: { ...input().service, nationalTaxCode: "1709" } },
        "national_tax_code_invalid",
      ],
      [
        { service: { ...input().service, description: "" } },
        "description_missing",
      ],
      [
        { amounts: { serviceCents: 0, unconditionalDiscountCents: 0 } },
        "amount_not_positive",
      ],
      [
        { amounts: { serviceCents: 100, unconditionalDiscountCents: 100 } },
        "discount_exceeds_amount",
      ],
      [
        {
          provider: { ...input().provider, municipalityCode: "1234567" },
        },
        "provider_municipality_unknown",
      ],
      [
        { provider: { ...input().provider, simplesTaxRegime: null } },
        "simples_regime_missing",
      ],
    ];
    for (const [overrides, problem] of cases) {
      expect(findDpsProblems(input(overrides)), problem).toContain(problem);
    }
  });

  it("retention asks for the rate and the customer's address, and a MEI cannot retain", () => {
    expect(
      findDpsProblems(
        input({
          iss: { retention: "retained_by_customer", rateBps: null },
          customer: { ...input().customer, address: null },
        }),
      ),
    ).toEqual([
      "customer_address_required_for_retention",
      "retention_rate_missing",
    ]);
    expect(
      findDpsProblems(
        input({
          provider: {
            ...input().provider,
            simplesOption: "mei",
            simplesTaxRegime: null,
          },
          iss: { retention: "retained_by_customer", rateBps: 200 },
        }),
      ),
    ).toEqual(["retention_not_allowed_for_mei", "retention_outside_incidence"]);
  });

  it("retention by a customer in another municipality is stopped for services whose ISS is due where the laboratory is (rule E0031)", () => {
    const retained = {
      retention: "retained_by_customer",
      rateBps: 200,
    } as const;
    expect(findDpsProblems(input({ iss: retained }))).toEqual([
      "retention_outside_incidence",
    ]);
    expect(
      findDpsProblems(input({ iss: retained, customer: sameCityCustomer() })),
    ).toEqual([]);
    for (const nationalTaxCode of PROVIDER_INCIDENCE_TAX_CODES) {
      expect(
        findDpsProblems(
          input({
            iss: retained,
            service: { ...input().service, nationalTaxCode },
          }),
        ),
        nationalTaxCode,
      ).toEqual(["retention_outside_incidence"]);
    }
    expect(
      findDpsProblems(
        input({
          iss: retained,
          service: { ...input().service, nationalTaxCode: "110201" },
        }),
      ),
    ).toEqual([]);
    expect(DPS_PROBLEM_MESSAGES.retention_outside_incidence).toContain(
      "O sistema nacional recusa a retenção pelo tomador",
    );
  });
});

describe("the signature of the DPS", () => {
  it("uses one profile for every signature, SHA-256 (see signature.ts: unconfirmed, a single constant)", () => {
    expect(DPS_SIGNATURE_PROFILE).toBe(XMLDSIG_SHA256);
    const { xml } = buildSignedDps(input(), credential);
    expect(xml).toContain(
      '<SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256">',
    );
    expect(xml).toContain(
      '<DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256">',
    );
    expect(xml).toContain(
      '<CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315">',
    );
    expect(xml).toContain(
      '<Reference URI="#DPS355030821122233300018100001000000000000005">',
    );
    expect(xml).toContain(
      `<X509Certificate>${credential.certificateBase64}</X509Certificate>`,
    );
  });

  it("verifies with the emitter's certificate, and not after any change to the signed data", () => {
    const { xml } = buildSignedDps(input(), credential);
    const check = (text: string) =>
      verifyEnveloped({
        xml: text,
        signedName: "infDPS",
        namespace: NFSE_NAMESPACE,
        certificatePem: credential.certificatePem,
      });
    expect(check(xml)).toBe(true);
    expect(
      check(xml.replace("<vServ>450.00</vServ>", "<vServ>4.50</vServ>")),
    ).toBe(false);
    expect(check(xml.replace("<nDPS>5</nDPS>", "<nDPS>6</nDPS>"))).toBe(false);
    const value =
      /<SignatureValue>([^<]+)<\/SignatureValue>/.exec(xml)?.[1] ?? "";
    const forged = Buffer.from(value, "base64");
    forged[0] = (forged[0] ?? 0) ^ 0xff;
    expect(check(xml.replace(value, forged.toString("base64")))).toBe(false);
  });

  it("verifies against the certificate the document itself carries, and not once altered", () => {
    const { xml } = buildSignedDps(input(), credential);
    expect(verifyDpsSignature(xml)).toBe(true);
    expect(
      verifyDpsSignature(xml.replace("<nDPS>5</nDPS>", "<nDPS>6</nDPS>")),
    ).toBe(false);
    expect(verifyDpsSignature("<DPS/>")).toBe(false);
  });

  it("is deterministic: the same input and key give the same document (a retry sends the same bytes)", () => {
    expect(buildSignedDps(input(), credential).xml).toBe(
      buildSignedDps(input(), credential).xml,
    );
  });

  it("the SHA-1 profile, kept as the fallback, also yields a schema-valid, verifiable document", async () => {
    const { xml } = buildSignedDps(input(), credential, XMLDSIG_SHA1);
    expect(xml).toContain("xmldsig#rsa-sha1");
    expect((await validateAgainstXsd(xml, "DPS")).valid).toBe(true);
    expect(
      verifyEnveloped({
        xml,
        signedName: "infDPS",
        namespace: NFSE_NAMESPACE,
        certificatePem: credential.certificatePem,
        profile: XMLDSIG_SHA1,
      }),
    ).toBe(true);
  });

  it("the text the digest is taken over is the canonical form of infDPS, with its inherited namespace", () => {
    const canonical = serializeXml(buildInfDps(input()), NFSE_NAMESPACE);
    expect(
      canonical.startsWith(
        '<infDPS xmlns="http://www.sped.fazenda.gov.br/nfse" Id="DPS',
      ),
    ).toBe(true);
    expect(canonical).not.toMatch(/\/>/);
    expect(canonical).not.toMatch(/>\s+</);
  });

  const hasXmlsec = spawnSync("xmlsec1", ["--version"]).status === 0;
  it.skipIf(!hasXmlsec)(
    "xmlsec1 verifies the signature (both profiles)",
    () => {
      const dir = mkdtempSync(join(tmpdir(), "nfse-xmlsec-"));
      try {
        writeFileSync(join(dir, "ca.pem"), ca.pem);
        for (const profile of [XMLDSIG_SHA256, XMLDSIG_SHA1]) {
          const { xml } = buildSignedDps(
            input({
              customer: { ...input().customer, name: "Aço & Cia <Sul>" },
            }),
            credential,
            profile,
          );
          const file = join(dir, `dps-${profile.hash}.xml`);
          writeFileSync(file, xml);
          const output = execFileSync(
            "xmlsec1",
            [
              "--verify",
              "--id-attr:Id",
              `${NFSE_NAMESPACE}:infDPS`,
              "--trusted-pem",
              join(dir, "ca.pem"),
              file,
            ],
            { stdio: ["ignore", "pipe", "pipe"] },
          ).toString();
          expect(`${output}`).not.toContain("FAIL");
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});
