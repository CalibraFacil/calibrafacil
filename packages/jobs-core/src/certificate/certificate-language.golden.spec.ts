import type {
  CertificateContentRules,
  CertificateJobData,
  CertificateTextRevision,
  CertificateTypography,
} from "@calibra-facil/certificate-data";
import {
  CalibrationCertificateHtml,
  certificateFooterHtml,
  certificateHeaderHtml,
  certificateHeaderHtmlFor,
} from "@calibra-facil/documents";
import { formatAccreditationNumber } from "@calibra-facil/shared";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import { readFileSync } from "node:fs";
import React from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { type FrozenSealForLayout } from "./layout-data";
import { buildCheckedLayoutData } from "./checked-layout-fixture";
import { recordedExecution } from "./recorded-execution-fixture";

const QR = "data:image/png;base64,R09MREVO";

const ECCENTRICITY_COLUMNS = [
  {
    key: "posicao",
    label: "Posição",
    type: "text" as const,
    role: "position" as const,
  },
  {
    key: "antes",
    label: "Antes",
    type: "number" as const,
    unit: "g",
    role: "reading" as const,
    phase: "before" as const,
  },
  {
    key: "apos",
    label: "Após",
    type: "number" as const,
    unit: "g",
    role: "reading" as const,
    phase: "after" as const,
  },
];

function goldenJob(
  overrides: Partial<CertificateJobData> = {},
): CertificateJobData {
  return {
    jobId: "CAL-2026-9001",
    verificationToken: "tok-golden",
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
      verified: true,
      providers: [
        { name: "Laboratório RBC Massa", accreditationNumber: "CAL 0123" },
        { name: "Instituto de Pesos", accreditationNumber: "CAL 0456" },
      ],
      evaluatedAt: "2026-06-26T12:00:00.000Z",
      failures: [],
    },
    lab: {
      name: "Laboratório Teste",
      cnpj: "11.111.111/0001-11",
      street: "Rua da Matriz",
      number: "1",
      city: "Canoas",
      state: "RS",
      phone: "(51) 3333-0000",
      email: "lab@example.com",
      website: "lab.example.com",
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
    assetSnapshot: {
      assetId: 1,
      assetTypeId: 1,
      assetTypeName: "Balança",
      assetTypeSlug: "balanca",
      name: "Balança",
      tag: "TAG-1",
      serialNumber: "SN-1",
      manufacturer: "Pesadora",
      model: "B-3000",
      specifications: { inmetroRegistration: "12345/2020" },
      capturedAt: "2026-06-25T12:00:00.000Z",
    },
    environmentalSnapshot: {
      temperature: "21.4",
      humidity: "55",
      pressure: "1013.25",
      recordedAt: "2026-06-25T12:00:00.000Z",
      recordedBy: "user-1",
      limits: null,
      withinLimits: false,
      outOfLimitsJustification: "Umidade acima do limite por 10 min.",
    },
    calibrationLocationSnapshot: {
      type: "customer_site",
      addressText: "Av. Brasil, 100 — Porto Alegre/RS",
    },
    serviceOrder: {
      inmetroRepairMarkNumber: null,
      receivedAt: new Date("2026-06-20T15:00:00Z"),
      intakeCondition: "Sem avarias aparentes.",
      accessories: "Cabo de força",
    },
    methodDeviations: "Ponto de 1000 g repetido duas vezes.",
    originalJobId: "CAL-2026-9000",
    amendmentReason: "Correção do número de série",
    methodSnapshot: {
      methodId: 6,
      methodName: "Massa — balança",
      methodVersion: 3,
      accreditedScope: true,
      engineVersion: "2.4.0",
      methodFingerprint: "mfp-1234",
      certificateContent: {
        procedureCode: "PC-012",
        referenceStandards: ["OIML R 76-1", "NIT-DICLA-021"],
      },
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
        {
          key: "repeticoes",
          label: "Repetibilidade",
          type: "table",
          tableRole: "repeatability",
          columns: [
            {
              key: "condicao",
              label: "Condição",
              type: "text",
              role: "condition",
            },
            ...["leitura_1", "leitura_2", "leitura_3"].map((key) => ({
              key,
              label: key,
              type: "number" as const,
              unit: "g",
              role: "reading" as const,
            })),
          ],
        },
        {
          key: "excentric",
          label: "Excentricidade",
          type: "table",
          tableRole: "eccentricity",
          columns: ECCENTRICITY_COLUMNS,
        },
      ],
      formulas: [
        {
          outputKey: "media_antes",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "mean_indication",
            group: "calibration_result",
            phase: "before",
          },
        },
        {
          outputKey: "vvc_antes",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "reference_value",
            group: "calibration_result",
            phase: "before",
          },
        },
        {
          outputKey: "erro_antes",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "primary_result",
            group: "calibration_result",
            phase: "before",
          },
        },
        {
          outputKey: "u_antes",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "expanded_uncertainty",
            group: "calibration_result",
            phase: "before",
          },
        },
        {
          outputKey: "veff_antes",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "effective_degrees_of_freedom",
            group: "uncertainty_budget",
            phase: "before",
          },
        },
        {
          outputKey: "k_antes",
          expression: "student_t(veff_antes)",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "coverage_factor",
            group: "uncertainty_budget",
            phase: "before",
          },
        },
        {
          outputKey: "erro_apos",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "primary_result",
            group: "calibration_result",
            phase: "after",
          },
        },
        {
          outputKey: "u_apos",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "expanded_uncertainty",
            group: "calibration_result",
            phase: "after",
          },
        },
        {
          outputKey: "veff_apos",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "effective_degrees_of_freedom",
            group: "uncertainty_budget",
            phase: "after",
          },
        },
        {
          outputKey: "k_apos",
          expression: "x",
          scope: { kind: "table_row", tableKey: "pontos" },
          reporting: {
            role: "coverage_factor",
            group: "uncertainty_budget",
            phase: "after",
          },
        },
        {
          outputKey: "dispersao",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "repeticoes" },
          reporting: { role: "primary_result", group: "calibration_result" },
        },
        {
          outputKey: "desvio_exc",
          expression: "x",
          unit: "g",
          scope: { kind: "table_row", tableKey: "excentric" },
          reporting: { role: "primary_result", group: "calibration_result" },
        },
      ],
    },
    standardsSnapshot: [
      {
        id: 1,
        name: "Massa padrão 1 kg",
        certificateNumber: "RBC-0123-2026",
        calibratedBy: "Laboratório RBC Massa",
        calibrationDate: "2026-01-01T00:00:00.000Z",
        nextCalibrationDate: "2027-01-01T00:00:00.000Z",
        uncertainty: 0.001,
        uncertaintyUnit: "g",
        coverageFactor: 2,
      },
      {
        id: 2,
        name: "Massa padrão 500 g",
        certificateNumber: "RBC-0456-2026",
        calibratedBy: "Instituto de Pesos",
        calibrationDate: "2026-02-01T00:00:00.000Z",
        nextCalibrationDate: "2027-02-01T00:00:00.000Z",
        uncertainty: 0.0005,
        uncertaintyUnit: "g",
        coverageFactor: 2,
      },
    ],
    data: {
      pontos: [{ carga_nominal: "500" }, { carga_nominal: "1000.5" }],
      repeticoes: [
        {
          condicao: "1000 g",
          leitura_1: "1000.1",
          leitura_2: "1000.2",
          leitura_3: "999.95",
        },
      ],
      excentric: [
        { posicao: "A", antes: "499.5", apos: "500" },
        { posicao: "B", antes: "500.25", apos: "500.05" },
      ],
    },
    results: {
      media_antes: ["500.41", "1001.62"],
      vvc_antes: ["500.0002", "1000.4998"],
      erro_antes: ["0.4098", "1.1202"],
      u_antes: ["0.0313", "0.04213"],
      veff_antes: ["14.7", "1000000000"],
      k_antes: ["2.2", "2"],
      erro_apos: ["-0.012", "0.021"],
      u_apos: ["0.0105", "0.0121"],
      veff_apos: ["Infinity", "Infinity"],
      k_apos: ["2", "2"],
      dispersao: ["0.125"],
      desvio_exc: ["0.75"],
      ...recordedExecution({ resultFingerprint: "rfp-5678" }),
    },
    ...overrides,
  };
}

function normalJob(): CertificateJobData {
  const base = goldenJob();
  return {
    ...base,
    originalJobId: null,
    amendmentReason: null,
    methodDeviations: null,
    environmentalSnapshot: null,
    traceability: {
      verified: false,
      providers: [],
      evaluatedAt: "2026-06-26T12:00:00.000Z",
      failures: [{ standardId: null, reason: "no_standards" }],
    },
    methodSnapshot: {
      ...base.methodSnapshot,
      formulas: (base.methodSnapshot.formulas ?? [])
        .filter((formula) => formula.reporting?.phase === "before")
        .map((formula) => ({
          ...formula,
          reporting: { ...formula.reporting, phase: undefined },
        })),
    },
    data: { pontos: [{ carga_nominal: "500" }] },
    results: {
      media_antes: ["500.41"],
      vvc_antes: ["500.0002"],
      erro_antes: ["0.4098"],
      u_antes: ["0.0313"],
      veff_antes: ["1000000000"],
      k_antes: ["2"],
      ...recordedExecution(),
    },
  };
}

function diagramJob(): CertificateJobData {
  const base = goldenJob();
  return {
    ...base,
    methodSnapshot: {
      ...base.methodSnapshot,
      dataFields: (base.methodSnapshot.dataFields ?? []).map((field) =>
        field.key === "excentric"
          ? {
              ...field,
              eccentricityIndicator: {
                enabled: true,
                variant: "circular_platform",
              },
            }
          : field,
      ),
    },
  };
}

type Scenario = {
  name: string;
  job: CertificateJobData;
  contentRules: CertificateContentRules;
  firstIssuance: boolean;
  accredited: boolean;
};

const SCENARIOS: Scenario[] = [
  {
    name: "amendment-current",
    job: goldenJob(),
    contentRules: "current",
    firstIssuance: true,
    accredited: true,
  },
  {
    name: "normal-current-unaccredited",
    job: normalJob(),
    contentRules: "current",
    firstIssuance: true,
    accredited: false,
  },
  {
    name: "eccentricity-diagram",
    job: diagramJob(),
    contentRules: "current",
    firstIssuance: true,
    accredited: true,
  },
  {
    name: "amendment-legacy-rerender",
    job: goldenJob(),
    contentRules: "legacy",
    firstIssuance: false,
    accredited: true,
  },
];

function renderGolden(
  scenario: Scenario,
  language?: CertificateLanguage,
  typography: CertificateTypography = "si",
  textRevision: CertificateTextRevision = "before-1.7",
): string {
  const layout = buildCheckedLayoutData(scenario.job, {
    contentRules: scenario.contentRules,
    firstIssuance: scenario.firstIssuance,
    accredited: scenario.accredited,
    typography,
    textRevision,
    qrCodeDataUrl: QR,
    verificationUrl: "https://verify.example.com/v/tok-golden",
    ...(language ? { language } : {}),
  });
  if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
  const html = renderToString(
    React.createElement(CalibrationCertificateHtml, { data: layout.data }),
  );
  const header = certificateHeaderHtml({
    certificateNumber: layout.data.certificateNumber,
    accreditationNumberText: layout.data.accredited
      ? formatAccreditationNumber(layout.data.lab.accreditationNumber)
      : null,
    ...(language ? { language } : {}),
  });
  return [
    "<!-- header -->",
    header,
    "<!-- footer -->",
    certificateFooterHtml(language),
    "<!-- page -->",
    html,
    "",
  ].join("\n");
}

describe("golden pt-BR certificates (unchanged by the certificate languages)", () => {
  for (const scenario of SCENARIOS) {
    it(`${scenario.name} prints the same bytes as before`, async () => {
      await expect(
        renderGolden(scenario, undefined, "legacy"),
      ).toMatchFileSnapshot(`./__golden__/pt-BR/${scenario.name}.html`);
    });

    it(`${scenario.name} named explicitly as pt-BR prints the same bytes`, async () => {
      await expect(
        renderGolden(scenario, "pt-BR", "legacy"),
      ).toMatchFileSnapshot(`./__golden__/pt-BR/${scenario.name}.html`);
    });
  }

  it("a pt-BR certificate's layout data carries no language key (its hash is unchanged)", () => {
    const layout = buildCheckedLayoutData(goldenJob(), {
      contentRules: "current",
      firstIssuance: true,
      language: "pt-BR",
    });
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    expect("language" in layout.data).toBe(false);
  });
});

describe("golden pt-BR certificates under layout 1.2.0 (the degree sign)", () => {
  for (const scenario of SCENARIOS) {
    if (scenario.contentRules === "legacy") continue;
    it(`${scenario.name} prints °C and nothing else differs`, async () => {
      const html = renderGolden(scenario, "pt-BR", "si");
      await expect(html).toMatchFileSnapshot(
        `./__golden__/pt-BR@1.2.0/${scenario.name}.html`,
      );
      const before = readFileSync(
        new URL(`./__golden__/pt-BR/${scenario.name}.html`, import.meta.url),
        "utf8",
      );
      expect(html).not.toContain("ºC");
      expect(html).toBe(before.replaceAll("ºC", "°C"));
    });
  }
});

describe.each([
  "en",
  "fr-CA",
  "es",
  "es-MX",
  "fr-CA+en",
] satisfies CertificateLanguage[])("golden %s certificates", (language) => {
  for (const scenario of SCENARIOS) {
    if (scenario.contentRules === "legacy") continue;
    it(`${scenario.name}`, async () => {
      await expect(renderGolden(scenario, language)).toMatchFileSnapshot(
        `./__golden__/${language}/${scenario.name}.html`,
      );
    });
  }
});

function withoutNumbers(html: string): string {
  return html
    .replace(/lang="es(-MX)?"/g, 'lang="es"')
    .replace(/-?\d[\d., ]*\d|\d/g, "#");
}

describe("es-MX is es with Mexico's numbers", () => {
  for (const scenario of SCENARIOS) {
    if (scenario.contentRules === "legacy") continue;
    it(`${scenario.name}: the same text, only the number separators differ`, () => {
      const es = renderGolden(scenario, "es");
      const mx = renderGolden(scenario, "es-MX");
      expect(mx).not.toBe(es);
      expect(withoutNumbers(mx)).toBe(withoutNumbers(es));
      expect(mx).toContain("2.00");
      expect(es).toContain("2,00");
      if (scenario.job.environmentalSnapshot) {
        expect(mx).toContain("1,013.2 hPa");
        expect(es).toContain("1.013,2 hPa");
      }
    });
  }
});

describe("Cgcre's prescribed sentences are pt-BR in every language", () => {
  const ptGolden = readFileSync(
    new URL("./__golden__/pt-BR/amendment-current.html", import.meta.url),
    "utf8",
  );
  const MRA = "A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.";
  const HEADER =
    "Laboratório de Calibração acreditado pela Cgcre de acordo com a ABNT NBR ISO/IEC 17025, sob o número CAL 9999";
  const accredited = SCENARIOS[0];
  if (!accredited) throw new Error("no accredited scenario");

  it("the pt-BR golden carries both sentences (the bytes the others must repeat)", () => {
    expect(ptGolden).toContain(`<li>${MRA}</li>`);
    expect(ptGolden).toContain(`min-width:0;">${HEADER}</span>`);
  });

  for (const language of [
    "en",
    "fr-CA",
    "es",
    "es-MX",
    "de",
    "fr-FR",
    "it",
    "nl",
    "pl",
    "pt-PT",
  ] satisfies CertificateLanguage[]) {
    it(`${language}: both sentences in pt-BR as written, each followed by its marked translation`, () => {
      const html = renderGolden(accredited, language);
      expect(html).toContain(`<span lang="pt-BR">${MRA}</span>`);
      expect(html).toContain(`<span lang="pt-BR">${HEADER}</span>`);
      expect(html).toMatch(
        new RegExp(
          `<span lang="pt-BR">${MRA.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}</span><span class="prescribed-translation" lang="${language}">`,
        ),
      );
      expect(html).toMatch(
        /<span lang="[a-zA-Z-]+" style="display:block;font-style:italic;">(Translation|Traduction|Traducción|Übersetzung|Traduzione|Vertaling|Tłumaczenie|Tradução)/,
      );
    });
  }

  it("a certificate without the seal prints no prescribed sentence", () => {
    const unaccredited = SCENARIOS[1];
    if (!unaccredited) throw new Error("no unaccredited scenario");
    expect(renderGolden(unaccredited, "en")).not.toContain(MRA);
  });
});

describe("the bilingual certificate (fr-CA+en)", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");
  const html = renderGolden(scenario, "fr-CA+en");

  it("is a French document with English under each fixed text", () => {
    expect(html).toContain(
      '<html lang="fr-CA" data-pdf-layout="certificate" data-bilingual="">',
    );
    expect(html).toContain(
      'Raison sociale<span class="l2" lang="en">Legal name</span>',
    );
    expect(html).toContain(
      'Client<span class="l2 l2--inline" lang="en"> / Customer</span>',
    );
    expect(html).toContain('Erreur<span class="l2" lang="en">Error</span>');
    expect(html).toContain(
      'Lecture <!-- -->1<span class="l2" lang="en">Reading <!-- -->1</span>',
    );
  });

  it("writes every number as fr-CA does, in the English sentences too", () => {
    expect(html).toContain("1\u00a0013,2 hPa");
    expect(html).toContain('<td class="num">2,20</td>');
    expect(html).not.toMatch(/<td class="num">\d+\.\d+<\/td>/);
    expect(html).toMatch(
      /lang="en">Results before adjustment: The reported measurement uncertainty is the expanded uncertainty[^<]*approximately 95,45 %\./,
    );
  });

  it("writes dates in words in each language", () => {
    expect(html).toContain(
      'Canoas/RS, le 26 juin 2026<span class="l2" lang="en">Canoas/RS, June 26, 2026</span>',
    );
  });

  it("lists in each language's words", () => {
    expect(html).toContain(
      "Laboratório RBC Massa (accréditation CAL 0123) et Instituto de Pesos (accréditation CAL 0456)",
    );
    expect(html).toContain(
      "Laboratório RBC Massa (accreditation CAL 0123) and Instituto de Pesos (accreditation CAL 0456)",
    );
  });

  it("prints Cgcre's sentences in pt-BR, then the French and the English translation", () => {
    expect(html).toContain(
      '<span lang="pt-BR">A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.</span><span class="prescribed-translation" lang="fr-CA">Traduction',
    );
    expect(html).toContain(
      '<span class="prescribed-translation" lang="en">Translation: Cgcre is a signatory to the ILAC Mutual Recognition Arrangement.</span>',
    );
    expect(html).toMatch(
      /lang="fr-CA" style="display:block;font-style:italic;">Traduction/,
    );
    expect(html).toMatch(
      /lang="en" style="display:block;font-style:italic;">Translation:/,
    );
    expect(html).toContain(
      'Page <span class="pageNumber"></span> de <span class="totalPages"></span> / Page <span class="pageNumber"></span> of <span class="totalPages"></span>',
    );
  });
});

type ScopeScenario = {
  name: string;
  job: CertificateJobData;
  accredited: boolean;
  seal: FrozenSealForLayout;
};

function labWithBody(
  bodyCode: string,
  accreditationNumber: string,
): CertificateJobData {
  const base = goldenJob();
  return {
    ...base,
    lab: {
      ...base.lab,
      accreditationBodyCode: bodyCode,
      accreditationBody: null,
      accreditationNumber,
    },
  };
}

const SECOND_POINT_OUTSIDE: FrozenSealForLayout = {
  verdict: "partly_outside",
  outsidePointsMarked: true,
  scopeEvaluation: {
    findings: [{ kind: "u_below_cmc", tableKey: "pontos", rowIndex: 1 }],
  },
};

const SCOPE_SCENARIOS: ScopeScenario[] = [
  {
    name: "not-accredited",
    job: normalJob(),
    accredited: false,
    seal: { verdict: "not_accredited" },
  },
  {
    name: "outside-scope",
    job: normalJob(),
    accredited: false,
    seal: { verdict: "outside" },
  },
  {
    name: "partly-outside-cgcre",
    job: goldenJob(),
    accredited: false,
    seal: { verdict: "partly_outside", outsidePointsMarked: false },
  },
  {
    name: "partly-outside-marked-a2la",
    job: labWithBody("a2la", "7486.01"),
    accredited: true,
    seal: SECOND_POINT_OUTSIDE,
  },
];

function renderScope(
  scenario: ScopeScenario,
  language: CertificateLanguage,
  textRevision: CertificateTextRevision = "before-1.7",
): string {
  const layout = buildCheckedLayoutData(scenario.job, {
    contentRules: "current",
    accreditationRules: "scope",
    textRevision,
    seal: scenario.seal,
    firstIssuance: true,
    accredited: scenario.accredited,
    typography: "si",
    qrCodeDataUrl: QR,
    verificationUrl: "https://verify.example.com/v/tok-golden",
    language,
  });
  if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
  return [
    "<!-- header -->",
    certificateHeaderHtmlFor(layout.data),
    "<!-- page -->",
    renderToString(
      React.createElement(CalibrationCertificateHtml, { data: layout.data }),
    ),
    "",
  ].join("\n");
}

describe.each([
  "pt-BR",
  "en",
  "fr-CA",
  "es",
  "es-MX",
  "fr-CA+en",
] satisfies CertificateLanguage[])(
  "layout 1.3.0: the registered scope decides the mark (%s)",
  (language) => {
    for (const scenario of SCOPE_SCENARIOS) {
      it(scenario.name, async () => {
        await expect(renderScope(scenario, language)).toMatchFileSnapshot(
          `./__golden__/${language}@1.3.0/${scenario.name}.html`,
        );
      });
    }
  },
);

describe("layout 1.3.0: what each certificate says about accreditation", () => {
  const scenario = (name: string): ScopeScenario => {
    const found = SCOPE_SCENARIOS.find((entry) => entry.name === name);
    if (!found) throw new Error(`no scenario ${name}`);
    return found;
  };

  it("a laboratory without accreditation, or a calibration wholly outside the scope, says nothing about accreditation", () => {
    for (const name of ["not-accredited", "outside-scope"]) {
      const html = renderScope(scenario(name), "pt-BR");
      expect(html).not.toContain("cobertos pela acreditação");
      expect(html).not.toContain("escopo da acreditação");
      expect(html).not.toContain("Cgcre é signatária");
    }
  });

  it("with Cgcre, a partly outside calibration carries no mark and says it is issued outside the scope", () => {
    const html = renderScope(scenario("partly-outside-cgcre"), "pt-BR");
    expect(html).not.toContain('masthead__seal"');
    expect(html).toContain(
      "Este certificado é emitido fora do escopo da acreditação do laboratório.",
    );
  });

  it("with a body that allows it, the mark stays and the outside point is identified", () => {
    const html = renderScope(scenario("partly-outside-marked-a2la"), "en");
    expect(html).toContain('data-accreditation-mark="text"');
    expect(html.match(/<sup>\*<\/sup>/g)?.length).toBe(2);
    expect(html).toContain(
      "The points marked with * are outside the laboratory&#x27;s scope of accreditation.",
    );
  });

  it("UKAS: its phrase without variation, 'Not UKAS Accredited' and the prescribed disclaimer", () => {
    const html = renderScope(
      {
        name: "ukas",
        job: labWithBody("ukas", "0123"),
        accredited: true,
        seal: SECOND_POINT_OUTSIDE,
      },
      "en",
    );
    expect(html).toContain(
      "Laboratório Teste, a UKAS accredited calibration laboratory No. 0123",
    );
    expect(html).toContain("* Not UKAS Accredited");
    expect(html).toContain(
      "Calibrations marked ‘Not UKAS Accredited’ in this Certificate have been included for completeness",
    );
  });

  it("ENAC: its sentence and legend on a Spanish certificate, the generic ones otherwise", () => {
    const job = labWithBody("enac", "123/LC10.090");
    const es = renderScope(
      { name: "enac", job, accredited: true, seal: SECOND_POINT_OUTSIDE },
      "es",
    );
    expect(es).toContain(
      "Laboratorio de calibración acreditado por ENAC con acreditación Nº 123/LC10.090",
    );
    expect(es).toContain(
      "Las calibraciones marcadas con * no están amparadas por la acreditación de ENAC",
    );
    const en = renderScope(
      { name: "enac", job, accredited: true, seal: SECOND_POINT_OUTSIDE },
      "en",
    );
    expect(en).not.toContain("amparadas");
  });

  it("Cofrac: the text reference on a French certificate only", () => {
    const job = labWithBody("cofrac", "2-5904");
    const fr = renderScope(
      { name: "cofrac", job, accredited: true, seal: { verdict: "inside" } },
      "fr-CA",
    );
    expect(fr).toContain(
      "Accréditation Cofrac Étalonnage, n°2-5904, liste des sites et portée disponibles sous www.cofrac.fr",
    );
    const en = renderScope(
      { name: "cofrac", job, accredited: true, seal: { verdict: "inside" } },
      "en",
    );
    expect(en).not.toContain("portée disponibles");
  });

  it("a Cgcre certificate inside the scope is the 1.2.0 certificate", () => {
    const layout = (accreditationRules: "legacy" | "scope") => {
      const built = buildCheckedLayoutData(goldenJob(), {
        contentRules: "current",
        accreditationRules,
        seal: { verdict: "inside" },
        firstIssuance: true,
        accredited: true,
        qrCodeDataUrl: QR,
      });
      if (!built.ok) throw new Error(JSON.stringify(built.reasons));
      return built.data;
    };
    expect(layout("scope")).toEqual(layout("legacy"));
  });
});

const LAYOUT_1_5_LANGUAGES = [
  "de",
  "de+en",
  "fr-FR",
  "fr-FR+en",
] satisfies CertificateLanguage[];

describe.each(LAYOUT_1_5_LANGUAGES)(
  "layout 1.5.0: golden %s certificates",
  (language) => {
    for (const scenario of SCENARIOS) {
      if (scenario.contentRules === "legacy") continue;
      it(scenario.name, async () => {
        await expect(renderGolden(scenario, language)).toMatchFileSnapshot(
          `./__golden__/${language}@1.5.0/${scenario.name}.html`,
        );
      });
    }
    for (const scenario of SCOPE_SCENARIOS) {
      it(scenario.name, async () => {
        await expect(renderScope(scenario, language)).toMatchFileSnapshot(
          `./__golden__/${language}@1.5.0/${scenario.name}.html`,
        );
      });
    }
  },
);

describe("layout 1.5.0: the German certificate", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");
  const html = renderGolden(scenario, "de");

  it("is a Kalibrierschein with DAkkS/PTB wording", () => {
    expect(html).toContain('<html lang="de" data-pdf-layout="certificate"');
    expect(html).toContain("Kalibrierschein");
    expect(html).toContain("erweiterte Messunsicherheit");
    expect(html).toContain("Erweiterungsfaktor k ergibt");
    expect(html).toContain('<td class="num">2,20</td>');
    expect(html).toContain("Überdeckungswahrscheinlichkeit von etwa 95,45 %");
    expect(html).not.toMatch(/Eichschein|geeicht/);
  });

  it("writes numbers and dates as Germany does", () => {
    expect(html).toContain("1.013,2 hPa");
    expect(html).toContain("26.06.2026");
    expect(html).toContain("Canoas/RS, 26. Juni 2026");
    expect(html).toContain(
      "Laboratório RBC Massa (Akkreditierung CAL 0123) und Instituto de Pesos (Akkreditierung CAL 0456)",
    );
  });

  it("prints Cgcre's sentences in pt-BR, each followed by its German translation", () => {
    expect(html).toContain(
      '<span lang="pt-BR">A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.</span><span class="prescribed-translation" lang="de">Übersetzung: Die Cgcre ist Unterzeichnerin',
    );
  });
});

describe("layout 1.5.0: the bilingual German/English certificate", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");
  const html = renderGolden(scenario, "de+en");

  it("is a German document with English under each fixed text", () => {
    expect(html).toContain(
      '<html lang="de" data-pdf-layout="certificate" data-bilingual="">',
    );
    expect(html).toContain(
      'Firmenname<span class="l2" lang="en">Legal name</span>',
    );
    expect(html).toContain(
      'Auftraggeber<span class="l2 l2--inline" lang="en"> / Customer</span>',
    );
    expect(html).toContain(
      'Canoas/RS, 26. Juni 2026<span class="l2" lang="en">Canoas/RS, June 26, 2026</span>',
    );
  });

  it("writes every number as German does, in the English sentences too", () => {
    expect(html).toContain("1.013,2 hPa");
    expect(html).toContain('<td class="num">2,20</td>');
    expect(html).not.toMatch(/<td class="num">\d+\.\d+<\/td>/);
    expect(html).toContain(
      'Seite <span class="pageNumber"></span> von <span class="totalPages"></span> / Page <span class="pageNumber"></span> of <span class="totalPages"></span>',
    );
  });

  it("prints Cgcre's sentences in pt-BR, then the German and the English translation", () => {
    expect(html).toContain(
      '<span class="prescribed-translation" lang="de">Übersetzung:',
    );
    expect(html).toContain(
      '<span class="prescribed-translation" lang="en">Translation: Cgcre is a signatory to the ILAC Mutual Recognition Arrangement.</span>',
    );
  });
});

describe("layout 1.5.0: the French-of-France certificate", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");
  const html = renderGolden(scenario, "fr-FR");

  it("writes France's numbers, dates and typography", () => {
    expect(html).toContain('<html lang="fr-FR" data-pdf-layout="certificate"');
    expect(html).toContain("1\u202f013,2 hPa");
    expect(html).toContain("26/06/2026");
    expect(html).toContain("Canoas/RS, le 26 juin 2026");
    expect(html).toContain("environ 95,45\u00a0%");
    expect(html).toContain("Certificat d’étalonnage");
    expect(html).toContain(
      'Page <span class="pageNumber"></span> sur <span class="totalPages"></span>',
    );
  });

  it("differs from the Canadian certificate only where France writes otherwise", () => {
    const canada = renderGolden(scenario, "fr-CA");
    expect(html).not.toBe(canada);
    expect(canada).toContain("2026-06-26");
    expect(html).not.toContain("2026-06-26");
  });

  it("the bilingual fr-FR+en certificate is French first, English second", () => {
    const both = renderGolden(scenario, "fr-FR+en");
    expect(both).toContain(
      '<html lang="fr-FR" data-pdf-layout="certificate" data-bilingual="">',
    );
    expect(both).toContain(
      'Raison sociale<span class="l2" lang="en">Legal name</span>',
    );
    expect(both).toContain(
      'Canoas/RS, le 26 juin 2026<span class="l2" lang="en">Canoas/RS, June 26, 2026</span>',
    );
  });
});

describe("layout 1.5.0 changes no certificate in a language 1.4.0 already had", () => {
  for (const language of [
    "pt-BR",
    "en",
    "fr-CA",
    "es",
    "es-MX",
    "fr-CA+en",
  ] satisfies CertificateLanguage[]) {
    it(`${language}: the 1.3.0 goldens still match`, () => {
      for (const scenario of SCOPE_SCENARIOS) {
        const golden = readFileSync(
          new URL(
            `./__golden__/${language}@1.3.0/${scenario.name}.html`,
            import.meta.url,
          ),
          "utf8",
        );
        expect(renderScope(scenario, language)).toBe(golden);
      }
    });
  }
});

const LAYOUT_1_6_LANGUAGES = [
  "it",
  "it+en",
  "nl",
  "nl+en",
  "pl",
  "pl+en",
  "pt-PT",
  "pt-PT+en",
] satisfies CertificateLanguage[];

describe.each(LAYOUT_1_6_LANGUAGES)(
  "layout 1.6.0: golden %s certificates",
  (language) => {
    for (const scenario of SCENARIOS) {
      if (scenario.contentRules === "legacy") continue;
      it(scenario.name, async () => {
        await expect(renderGolden(scenario, language)).toMatchFileSnapshot(
          `./__golden__/${language}@1.6.0/${scenario.name}.html`,
        );
      });
    }
    for (const scenario of SCOPE_SCENARIOS) {
      it(scenario.name, async () => {
        await expect(renderScope(scenario, language)).toMatchFileSnapshot(
          `./__golden__/${language}@1.6.0/${scenario.name}.html`,
        );
      });
    }
  },
);

describe("layout 1.6.0: the Italian certificate", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");
  const html = renderGolden(scenario, "it");

  it("is a certificato di taratura with ACCREDIA's wording", () => {
    expect(html).toContain('<html lang="it" data-pdf-layout="certificate"');
    expect(html).toContain("Certificato di taratura");
    expect(html).toContain("incertezza estesa");
    expect(html).toContain(
      "fattore di copertura k, indicato per ciascun punto",
    );
    expect(html).toContain('<td class="num">2,20</td>');
    expect(html).toContain("probabilità di copertura di circa il 95,45 %");
    expect(html).not.toMatch(/calibrazion|tracciabilit/);
    expect(html.match(/verificazion/g)).toEqual(["verificazion"]);
    expect(html).toContain("non sostituisce la verificazione periodica");
  });

  it("writes numbers and dates as Italy does", () => {
    expect(html).toContain("1.013,2 hPa");
    expect(html).toContain("26/06/2026");
    expect(html).toContain("Canoas/RS, 26 giugno 2026");
    expect(html).toContain(
      "Laboratório RBC Massa (accreditamento CAL 0123) e Instituto de Pesos (accreditamento CAL 0456)",
    );
    expect(html).toContain(
      'Pagina <span class="pageNumber"></span> di <span class="totalPages"></span>',
    );
  });

  it("prints Cgcre's sentences in pt-BR, each followed by its Italian translation", () => {
    expect(html).toContain(
      '<span lang="pt-BR">A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.</span><span class="prescribed-translation" lang="it">Traduzione: La Cgcre è firmataria',
    );
  });
});

describe("layout 1.6.0: the Dutch certificate", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");
  const html = renderGolden(scenario, "nl");

  it("is a kalibratiecertificaat with RvA's wording", () => {
    expect(html).toContain('<html lang="nl" data-pdf-layout="certificate"');
    expect(html).toContain("Kalibratiecertificaat");
    expect(html).toContain("uitgebreide meetonzekerheid");
    expect(html).toContain("dekkingsfactor k die voor elk meetpunt");
    expect(html).toContain('<td class="num">2,20</td>');
    expect(html).toContain("dekkingswaarschijnlijkheid van ongeveer 95,45 %");
    expect(html).not.toMatch(/\b(?:ge)?ijk/);
    expect(html.match(/keuring/g)).toEqual(["keuring"]);
  });

  it("writes numbers and dates as the Netherlands does", () => {
    expect(html).toContain("1.013,2 hPa");
    expect(html).toContain("26-06-2026");
    expect(html).toContain("Canoas/RS, 26 juni 2026");
    expect(html).toContain(
      "Laboratório RBC Massa (accreditatie CAL 0123) en Instituto de Pesos (accreditatie CAL 0456)",
    );
  });

  it("prints Cgcre's sentences in pt-BR, each followed by its Dutch translation", () => {
    expect(html).toContain(
      '<span class="prescribed-translation" lang="nl">Vertaling: De Cgcre heeft',
    );
  });
});

describe("layout 1.6.0: the Polish certificate", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");
  const html = renderGolden(scenario, "pl");

  it("is a świadectwo wzorcowania with the wording of PCA and GUM", () => {
    expect(html).toContain('<html lang="pl" data-pdf-layout="certificate"');
    expect(html).toContain("Świadectwo wzorcowania");
    expect(html).toContain("niepewnością rozszerzoną");
    expect(html).toContain(
      "współczynnik rozszerzenia k podany dla każdego punktu",
    );
    expect(html).toContain('<td class="num">2,20</td>');
    expect(html).toContain(
      "prawdopodobieństwu rozszerzenia wynoszącemu około 95,45 %",
    );
    expect(html).not.toMatch(/sprawdzeni|kalibrac/);
    expect(html.match(/legalizac/g)).toEqual(["legalizac"]);
    expect(html).toContain("nie zastępuje legalizacji");
  });

  it("writes numbers and dates as Poland does", () => {
    expect(html).toContain("1\u00a0013,2 hPa");
    expect(html).toContain("26.06.2026");
    expect(html).toContain("Canoas/RS, 26 czerwca 2026");
    expect(html).toContain(
      'Strona <span class="pageNumber"></span> z <span class="totalPages"></span>',
    );
  });

  it("prints Cgcre's sentences in pt-BR, each followed by its Polish translation", () => {
    expect(html).toContain(
      '<span class="prescribed-translation" lang="pl">Tłumaczenie: Cgcre jest sygnatariuszem',
    );
  });
});

describe("layout 1.6.0: the European Portuguese certificate", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");
  const html = renderGolden(scenario, "pt-PT");

  it("writes IPAC's and IPQ's words, not Brazil's", () => {
    expect(html).toContain('<html lang="pt-PT" data-pdf-layout="certificate"');
    expect(html).toContain("incerteza expandida");
    expect(html).toContain("fator de expansão k, indicado para cada ponto");
    expect(html).toContain('<td class="num">2,20</td>');
    expect(html).toContain(
      "probabilidade de expansão de aproximadamente 95,45 %",
    );
    expect(html).toContain("Humidade relativa");
    expect(html).not.toContain("abrangência");
  });

  it("writes numbers and dates as Portugal does", () => {
    expect(html).toContain("1\u00a0013,2 hPa");
    expect(html).toContain("26/06/2026");
    expect(html).toContain("Canoas/RS, 26 de junho de 2026");
  });

  it("prints Cgcre's sentences in pt-BR as written, then their European Portuguese text", () => {
    expect(html).toContain(
      '<span lang="pt-BR">A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC.</span><span class="prescribed-translation" lang="pt-PT">Tradução para português europeu: A Cgcre é signatária do Acordo de Reconhecimento Mútuo da ILAC (ILAC MRA).</span>',
    );
  });

  it("differs from the Brazilian certificate", () => {
    expect(html).not.toBe(renderGolden(scenario, "pt-BR"));
  });
});

describe("layout 1.6.0: the bilingual certificates with English", () => {
  const scenario = SCENARIOS[0];
  if (!scenario) throw new Error("no scenario");

  for (const [language, primary, legalName, placeAndDate] of [
    ["it+en", "it", "Ragione sociale", "Canoas/RS, 26 giugno 2026"],
    ["nl+en", "nl", "Statutaire naam", "Canoas/RS, 26 juni 2026"],
    ["pl+en", "pl", "Nazwa firmy", "Canoas/RS, 26 czerwca 2026"],
    [
      "pt-PT+en",
      "pt-PT",
      "Denominação social",
      "Canoas/RS, 26 de junho de 2026",
    ],
  ] as const) {
    it(`${language}: its language first, English under each fixed text, its numbers in both`, () => {
      const html = renderGolden(scenario, language);
      expect(html).toContain(
        `<html lang="${primary}" data-pdf-layout="certificate" data-bilingual="">`,
      );
      expect(html).toContain(
        `${legalName}<span class="l2" lang="en">Legal name</span>`,
      );
      expect(html).toContain(
        `${placeAndDate}<span class="l2" lang="en">Canoas/RS, June 26, 2026</span>`,
      );
      expect(html).toContain('<td class="num">2,20</td>');
      expect(html).not.toMatch(/<td class="num">\d+\.\d+<\/td>/);
      expect(html).toContain(
        '<span class="prescribed-translation" lang="en">Translation: Cgcre is a signatory to the ILAC Mutual Recognition Arrangement.</span>',
      );
    });
  }
});

describe("layout 1.6.0 changes no certificate in a language 1.5.0 already had", () => {
  for (const language of [
    "de",
    "de+en",
    "fr-FR",
    "fr-FR+en",
  ] satisfies CertificateLanguage[]) {
    it(`${language}: the 1.5.0 goldens still match`, () => {
      for (const scenario of SCOPE_SCENARIOS) {
        const golden = readFileSync(
          new URL(
            `./__golden__/${language}@1.5.0/${scenario.name}.html`,
            import.meta.url,
          ),
          "utf8",
        );
        expect(renderScope(scenario, language)).toBe(golden);
      }
    });
  }
});

const LAYOUT_1_7_LANGUAGES = [
  "es",
  "es-MX",
  "pl",
  "pl+en",
] satisfies CertificateLanguage[];

const LAYOUT_1_7_TERMS: Partial<
  Record<CertificateLanguage, ReadonlyArray<readonly [string, string]>>
> = {
  es: [["incertidumbre típica combinada", "incertidumbre estándar combinada"]],
  "es-MX": [
    ["incertidumbre típica combinada", "incertidumbre estándar combinada"],
  ],
  pl: [
    ["złożonej niepewności standardowej", "niepewności standardowej złożonej"],
  ],
  "pl+en": [
    ["złożonej niepewności standardowej", "niepewności standardowej złożonej"],
  ],
};

describe.each(LAYOUT_1_7_LANGUAGES)(
  "layout 1.7.0: golden %s certificates",
  (language) => {
    for (const scenario of SCENARIOS) {
      if (scenario.contentRules === "legacy") continue;
      it(scenario.name, async () => {
        await expect(
          renderGolden(scenario, language, "si", "current"),
        ).toMatchFileSnapshot(
          `./__golden__/${language}@1.7.0/${scenario.name}.html`,
        );
      });
    }
    for (const scenario of SCOPE_SCENARIOS) {
      it(scenario.name, async () => {
        await expect(
          renderScope(scenario, language, "current"),
        ).toMatchFileSnapshot(
          `./__golden__/${language}@1.7.0/${scenario.name}.html`,
        );
      });
    }
  },
);

describe("layout 1.7.0 changes only the combined standard uncertainty's words", () => {
  for (const language of LAYOUT_1_7_LANGUAGES) {
    it(`${language}: the earlier certificate with the term replaced`, () => {
      const terms = LAYOUT_1_7_TERMS[language] ?? [];
      expect(terms.length).toBeGreaterThan(0);
      for (const scenario of SCENARIOS) {
        if (scenario.contentRules === "legacy") continue;
        const earlier = renderGolden(scenario, language);
        const today = renderGolden(scenario, language, "si", "current");
        expect(today).not.toBe(earlier);
        expect(today).toBe(
          terms.reduce(
            (html, [before, after]) => html.replaceAll(before, after),
            earlier,
          ),
        );
      }
    });
  }

  it("a language whose words did not change prints the same certificate", () => {
    for (const language of [
      "pt-BR",
      "en",
      "de",
      "fr-FR",
      "it",
    ] satisfies CertificateLanguage[]) {
      for (const scenario of SCENARIOS) {
        if (scenario.contentRules === "legacy") continue;
        expect(renderGolden(scenario, language, "si", "current")).toBe(
          renderGolden(scenario, language),
        );
      }
    }
  });
});
