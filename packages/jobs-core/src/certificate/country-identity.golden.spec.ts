import {
  buildCertificateInput,
  canonicalJson,
  certificateInputSha256,
  freezeIdentifiers,
  isCertificateInput,
  type CertificateContentRules,
  type CertificateJobData,
} from "@calibra-facil/certificate-data";
import { CalibrationCertificateHtml } from "@calibra-facil/documents";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { buildCheckedLayoutData } from "./checked-layout-fixture";
import { recordedExecution } from "./recorded-execution-fixture";

const QR = "data:image/png;base64,R09MREVO";

function brazilianJob(
  overrides: Partial<CertificateJobData> = {},
): CertificateJobData {
  return {
    jobId: "CAL-2026-7001",
    verificationToken: "tok-country",
    organizationId: "org-1",
    unitId: 1,
    performedAt: new Date("2026-06-25T12:00:00Z"),
    approvedAt: new Date("2026-06-26T12:00:00Z"),
    approverName: "Ana Aprovadora",
    signatory: {
      recordId: 7,
      name: "Ana Aprovadora",
      title: "Signatária Autorizada",
      assetTypeId: null,
      scopeDescription: null,
      authorizedAt: "2026-01-01T00:00:00.000Z",
    },
    calibratingBody: {
      source: "unit",
      unitId: 1,
      unitName: "Unidade Canoas",
      legalName: "Laboratório Teste Ltda.",
      cnpj: "11111111000111",
      street: "Rua da Matriz",
      number: "1",
      complement: "Sala 2",
      neighbourhood: "Centro",
      city: "Canoas",
      state: "RS",
      cep: "92000-000",
    },
    traceability: {
      verified: false,
      providers: [],
      evaluatedAt: "2026-06-26T12:00:00.000Z",
      failures: [{ standardId: null, reason: "no_standards" }],
    },
    lab: {
      name: "Laboratório Teste",
      cnpj: "11.111.111/0001-11",
      street: "Rua da Matriz",
      number: "1",
      neighbourhood: "Centro",
      city: "Canoas",
      state: "RS",
      cep: "92000-000",
      phone: "(51) 3333-0000",
      email: "lab@example.com",
      accreditationNumber: "9999",
      accreditationBody: "Cgcre",
      accreditationActive: true,
      technicalManagerTitle: "Gerente Técnico",
    },
    customer: {
      name: "Cliente Teste S.A.",
      taxId: "22.222.222/0001-22",
      address: {
        street: "Av. Brasil",
        number: "100",
        neighbourhood: "Industrial",
        city: "Porto Alegre",
        state: "RS",
        cep: "90000-000",
      },
    },
    asset: {
      name: "Balança",
      serialNumber: "SN-1",
      tag: "TAG-1",
      model: "B-3000",
      manufacturer: "Pesadora",
    },
    methodSnapshot: {
      methodId: 6,
      methodName: "Massa — balança",
      methodVersion: 3,
      accreditedScope: true,
      dataFields: [
        {
          key: "pontos",
          label: "Pontos",
          type: "table",
          tableRole: "calibration_points",
          pointColumn: "carga_nominal",
          columns: [
            {
              key: "carga_nominal",
              label: "Carga nominal",
              type: "number",
              unit: "g",
              quantityKind: "reference",
            },
          ],
        },
      ],
      formulas: [
        {
          outputKey: "erro",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: { role: "primary_result", group: "calibration_result" },
        },
        {
          outputKey: "u",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "expanded_uncertainty",
            group: "calibration_result",
          },
        },
        {
          outputKey: "k",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: { role: "coverage_factor", group: "uncertainty_budget" },
        },
        {
          outputKey: "veff",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "effective_degrees_of_freedom",
            group: "uncertainty_budget",
          },
        },
      ],
    },
    standardsSnapshot: [],
    data: { pontos: [{ carga_nominal: "500" }] },
    results: {
      erro: ["0.41"],
      u: ["0.031"],
      k: ["2"],
      veff: ["Infinity"],
      ...recordedExecution(),
    },
    ...overrides,
  };
}

const BRAZILIAN_LAB_IDENTITY = {
  country: "BR",
  address: {
    country: "BR",
    street: "Rua da Matriz",
    number: "1",
    locality: "Centro",
    city: "Canoas",
    subdivision: "BR-RS",
    postalCode: "92000-000",
  },
  identifiers: freezeIdentifiers([
    { scheme: "BR_CNPJ", display: "11.111.111/0001-11", isPrimary: true },
  ]),
};

function withBrazilianIdentity(job: CertificateJobData): CertificateJobData {
  return {
    ...job,
    lab: { ...job.lab, ...BRAZILIAN_LAB_IDENTITY },
    calibratingBody: job.calibratingBody
      ? { ...job.calibratingBody, ...BRAZILIAN_LAB_IDENTITY }
      : job.calibratingBody,
    customer: {
      ...job.customer,
      country: "BR",
      address: {
        ...job.customer.address,
        country: "BR",
        locality: "Industrial",
        subdivision: "BR-RS",
        postalCode: "90000-000",
      },
      identifiers: freezeIdentifiers([
        { scheme: "BR_CNPJ", display: "22.222.222/0001-22", isPrimary: true },
      ]),
    },
  };
}

const FRENCH_LAB_IDENTIFIERS = freezeIdentifiers([
  { scheme: "FR_SIREN", display: "732 829 320", isPrimary: true },
  { scheme: "EU_VAT", display: "FR44732829320", issuingCountry: "FR" },
  { scheme: "FR_RCS", display: "RCS Paris 732 829 320" },
]);

function frenchLabJob(): CertificateJobData {
  const base = brazilianJob();
  const address = {
    country: "FR",
    street: "rue de la Paix",
    number: "12",
    complement: "Bâtiment B",
    city: "Paris",
    postalCode: "75002",
  };
  return {
    ...base,
    lab: {
      ...base.lab,
      name: "Laboratoire d'Étalonnage Paris",
      cnpj: null,
      street: "rue de la Paix",
      number: "12",
      complement: "Bâtiment B",
      neighbourhood: null,
      city: "Paris",
      state: null,
      cep: "75002",
      phone: "+33 1 23 45 67 89",
      email: "labo@example.fr",
      accreditationNumber: "2-1234",
      accreditationBodyCode: "cofrac",
      accreditationBody: "Cofrac",
      country: "FR",
      address,
      identifiers: FRENCH_LAB_IDENTIFIERS,
    },
    calibratingBody: {
      source: "organization",
      unitId: 1,
      unitName: "Siège",
      legalName: "Laboratoire d'Étalonnage Paris SAS",
      cnpj: null,
      street: "rue de la Paix",
      number: "12",
      complement: "Bâtiment B",
      neighbourhood: null,
      city: "Paris",
      state: null,
      cep: "75002",
      country: "FR",
      address,
      identifiers: FRENCH_LAB_IDENTIFIERS,
    },
    customer: {
      name: "Industrie Lyonnaise SA",
      taxId: "552 100 554 00013",
      country: "FR",
      address: {
        country: "FR",
        street: "quai Perrache",
        number: "8",
        city: "Lyon",
        postalCode: "69002",
      },
      identifiers: freezeIdentifiers([
        { scheme: "FR_SIRET", display: "552 100 554 00013", isPrimary: true },
      ]),
    },
  };
}

const GERMAN_CUSTOMER: CertificateJobData["customer"] = {
  name: "Musterwerk GmbH",
  taxId: "DE136695976",
  country: "DE",
  address: {
    country: "DE",
    street: "Musterstraße",
    number: "5",
    city: "Berlin",
    postalCode: "10115",
  },
  identifiers: freezeIdentifiers([
    {
      scheme: "EU_VAT",
      display: "DE136695976",
      issuingCountry: "DE",
      isPrimary: true,
    },
  ]),
};

function render(
  job: CertificateJobData,
  options: {
    contentRules?: CertificateContentRules;
    firstIssuance?: boolean;
    language?: CertificateLanguage;
  } = {},
): string {
  const layout = buildCheckedLayoutData(job, {
    contentRules: options.contentRules ?? "current",
    firstIssuance: options.firstIssuance ?? true,
    accredited: false,
    qrCodeDataUrl: QR,
    verificationUrl: "https://verify.example.com/v/tok-country",
    ...(options.language ? { language: options.language } : {}),
  });
  if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
  return `${renderToString(
    React.createElement(CalibrationCertificateHtml, { data: layout.data }),
  )}\n`;
}

function layoutOf(
  job: CertificateJobData,
  contentRules: CertificateContentRules = "current",
) {
  const layout = buildCheckedLayoutData(job, {
    contentRules,
    firstIssuance: true,
    accredited: false,
    qrCodeDataUrl: QR,
  });
  if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
  return layout.data;
}

describe("a Brazilian lab prints the same bytes with the new frozen fields", () => {
  it.each<[CertificateContentRules, boolean]>([
    ["current", true],
    ["legacy", false],
    ["legacy", true],
  ])("content rules %s, first issuance %s", (contentRules, firstIssuance) => {
    const job = brazilianJob();
    expect(
      render(withBrazilianIdentity(job), { contentRules, firstIssuance }),
    ).toBe(render(job, { contentRules, firstIssuance }));
  });

  it.each<CertificateLanguage>([
    "pt-BR",
    "en",
    "es",
    "es-MX",
    "fr-CA",
    "fr-CA+en",
  ])("in %s", (language) => {
    const job = brazilianJob();
    expect(render(withBrazilianIdentity(job), { language })).toBe(
      render(job, { language }),
    );
  });

  it("an old frozen record without the new fields carries the same layout data as before", () => {
    const job = brazilianJob();
    expect(layoutOf(withBrazilianIdentity(job))).toEqual(layoutOf(job));
    expect(layoutOf(job).lab).not.toHaveProperty("identifiers");
    expect(layoutOf(job).customer).not.toHaveProperty("taxIdLabel");
  });

  it("prints CNPJ and the customer's CNPJ / CPF as today", () => {
    const html = render(withBrazilianIdentity(brazilianJob()));
    expect(html).toContain("CNPJ <!-- -->11.111.111/0001-11");
    expect(html).toContain("CNPJ / CPF");
    expect(html).toContain("22.222.222/0001-22");
  });
});

describe("a French lab", () => {
  const html = render(frenchLabJob(), { language: "fr-CA" });
  const data = layoutOf(frenchLabJob());

  it("matches its golden certificate", async () => {
    await expect(html).toMatchFileSnapshot(
      "./__golden__/intl/fr-lab-fr-CA.html",
    );
  });

  it("prints no lab tax ID: neither in the masthead nor for the calibrating body", () => {
    expect(data.lab.cnpj).toBeNull();
    expect(data.lab.identifiers).toEqual([]);
    expect(data.calibratingBody?.cnpj).toBeNull();
    expect(data.calibratingBody?.identifiers).toEqual([]);
    for (const text of ["CNPJ", "SIREN", "732 829 320", "FR44732829320"]) {
      expect(html).not.toContain(text);
    }
  });

  it("prints its address in French order", () => {
    expect(data.lab.addressText).toBe(
      "12 rue de la Paix — Bâtiment B — 75002 Paris",
    );
    expect(data.calibratingBody?.addressText).toBe(
      "12 rue de la Paix — Bâtiment B — 75002 Paris",
    );
    expect(data.customer.addressText).toBe("8 quai Perrache — 69002 Lyon");
  });

  it("prints no customer identifier, as France prints none on a certificate", () => {
    expect(data.customer.taxId).toBeNull();
    expect(html).not.toContain("552 100 554 00013");
  });

  it("keeps the lab address in French order on a legacy re-render too", () => {
    const legacy = layoutOf(frenchLabJob(), "legacy");
    expect(legacy.lab.addressText).toBe(
      "12 rue de la Paix — Bâtiment B — 75002 Paris",
    );
    expect(legacy.lab.identifiers).toEqual([]);
  });
});

describe("a German customer", () => {
  it("of a Brazilian lab prints its USt-IdNr. under its own label", async () => {
    const job = brazilianJob({ customer: GERMAN_CUSTOMER });
    const data = layoutOf(job);
    expect(data.customer).toEqual({
      name: "Musterwerk GmbH",
      taxId: "DE136695976",
      taxIdLabel: "USt-IdNr.",
      addressText: "Musterstraße 5 — 10115 Berlin",
    });
    const html = render(job);
    expect(html).toContain("USt-IdNr.");
    expect(html).not.toContain("CNPJ / CPF");
    await expect(html).toMatchFileSnapshot(
      "./__golden__/intl/br-lab-german-customer.html",
    );
  });

  it("of a Mexican lab prints no identifier, as Mexico prints only the RFC", () => {
    const base = brazilianJob();
    const data = layoutOf({
      ...base,
      lab: { ...base.lab, cnpj: null, country: "MX", identifiers: [] },
      calibratingBody: null,
      customer: GERMAN_CUSTOMER,
    });
    expect(data.customer.taxId).toBeNull();
    expect(data.customer.addressText).toBe("Musterstraße 5 — 10115 Berlin");
  });

  it("whose scheme is legacy (no identifiers) keeps the generic label", () => {
    const { identifiers: _identifiers, ...legacyCustomer } = GERMAN_CUSTOMER;
    const data = layoutOf(brazilianJob({ customer: legacyCustomer }));
    expect(data.customer).not.toHaveProperty("taxIdLabel");
    expect(render(brazilianJob({ customer: legacyCustomer }))).toContain(
      "CNPJ / CPF",
    );
  });
});

describe("a Mexican customer of a Mexican lab", () => {
  it("prints the RFC under its own label", () => {
    const base = brazilianJob();
    const data = layoutOf({
      ...base,
      lab: { ...base.lab, cnpj: null, country: "MX", identifiers: [] },
      calibratingBody: null,
      customer: {
        name: "Industrias del Norte SA de CV",
        taxId: "INO010101AB1",
        country: "MX",
        address: null,
        identifiers: freezeIdentifiers([
          { scheme: "MX_RFC", display: "INO010101AB1", isPrimary: true },
        ]),
      },
    });
    expect(data.customer).toMatchObject({
      taxId: "INO010101AB1",
      taxIdLabel: "RFC",
    });
  });
});

describe("a Belgian lab", () => {
  it("prints its enterprise number, in the masthead and for the calibrating body", () => {
    const base = frenchLabJob();
    const identifiers = freezeIdentifiers([
      { scheme: "BE_KBO", display: "0123.456.749", isPrimary: true },
      { scheme: "EU_VAT", display: "BE0123456749", issuingCountry: "BE" },
    ]);
    const job: CertificateJobData = {
      ...base,
      lab: { ...base.lab, country: "BE", identifiers },
      calibratingBody: base.calibratingBody
        ? { ...base.calibratingBody, country: "BE", identifiers }
        : null,
    };
    const printed = [
      {
        label: "Ondernemingsnummer / Numéro d'entreprise",
        display: "0123.456.749",
      },
    ];
    const data = layoutOf(job);
    expect(data.lab.identifiers).toEqual(printed);
    expect(data.calibratingBody?.identifiers).toEqual(printed);
    const html = render(job, { language: "fr-CA+en" });
    expect(html).toContain(
      "Ondernemingsnummer / Numéro d&#x27;entreprise<!-- --> <!-- -->0123.456.749",
    );
    expect(html).toContain(
      "Ondernemingsnummer / Numéro d&#x27;entreprise du laboratoire",
    );
    expect(html).toContain(
      "Laboratory Ondernemingsnummer / Numéro d&#x27;entreprise",
    );
    expect(html).not.toContain("BE0123456749");
  });
});

describe("an amendment of an old certificate", () => {
  const original = brazilianJob({
    originalJobId: "CAL-2026-7000",
    amendmentReason: "Correção do número de série",
  });
  const stored = JSON.parse(
    JSON.stringify(
      buildCertificateInput(original, { status: "PASS", findings: [] }),
    ),
  );

  it("carries the legacy frozen record as it is: no new key, the same hash", () => {
    expect(isCertificateInput(stored)).toBe(true);
    expect(canonicalJson(stored)).not.toContain('"identifiers"');
    expect(canonicalJson(stored)).not.toContain('"country"');
    expect(certificateInputSha256(stored)).toBe(
      certificateInputSha256(
        buildCertificateInput(original, { status: "PASS", findings: [] }),
      ),
    );
  });

  it("re-renders from that record exactly as a Brazilian amendment did", () => {
    for (const contentRules of [
      "current",
      "legacy",
    ] satisfies CertificateContentRules[]) {
      expect(render(stored.job, { contentRules, firstIssuance: false })).toBe(
        render(withBrazilianIdentity(stored.job), {
          contentRules,
          firstIssuance: false,
        }),
      );
    }
    expect(render(stored.job)).toContain("CAL-2026-7000");
  });
});
