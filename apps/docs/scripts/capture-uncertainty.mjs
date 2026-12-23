/* oxlint-disable no-await-in-loop */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const webRequire = createRequire(here("../../web/package.json"));
const { chromium } = webRequire("@playwright/test");
const sharp = createRequire(
  createRequire(here("../package.json")).resolve("next/package.json"),
)("sharp");
const { tsImport } = createRequire(here("../../../package.json"))(
  "tsx/esm/api",
);

const { values: args } = parseArgs({
  options: {
    locale: { type: "string", default: "all" },
    web: { type: "string", default: "http://localhost:5173" },
    only: { type: "string" },
    out: { type: "string" },
    explore: { type: "boolean", default: false },
    part: { type: "string", default: "all" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
for (const locale of LOCALES) {
  if (locale !== "pt-BR" && locale !== "en") {
    throw new Error(`--locale must be pt-BR, en or all, not ${locale}`);
  }
}
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const OUT_METHODS = args.out
  ? args.out.replace(/\/?$/, "/")
  : here("../content/docs/metodos/");
const OUT_CERTIFICATES = args.out
  ? args.out.replace(/\/?$/, "/")
  : here("../content/docs/certificados/");
const OUT_JOBS = args.out
  ? args.out.replace(/\/?$/, "/")
  : here("../content/docs/calibracoes/");

const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const METHOD_ID = 41;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const root = "../../../";
const fixtures = await tsImport(
  `${root}packages/contracts/src/fixtures.ts`,
  import.meta.url,
);
const definition = await tsImport(
  `${root}packages/method-definition/src/index.ts`,
  import.meta.url,
);
const templates = await tsImport(
  `${root}packages/method-templates/src/index.ts`,
  import.meta.url,
);
const productToDraft = await tsImport(
  `${root}packages/method-templates/src/product-to-draft.ts`,
  import.meta.url,
);
const mathEngine = await tsImport(
  `${root}packages/math-engine/src/index.ts`,
  import.meta.url,
);
const engine = await mathEngine.loadMathEngine();

const JOB_PUBLIC_ID = fixtures.fixturePublicId(7);
const ROW = { kind: "table_row", tableKey: "pontos" };

function column(key, label, unit, quantityKind) {
  return {
    key,
    label,
    type: "number",
    ...(unit ? { unit } : {}),
    quantityKind,
  };
}

function phaseBlockExample(locale) {
  const en = locale === "en";
  const phased = (key, label, phase) => ({
    ...column(key, label, "g", "indication"),
    role: "reading",
    phase,
  });
  return {
    name: en
      ? "Balance: indication before and after adjustment"
      : "Balança: indicação antes e após o ajuste",
    description: "",
    dataFields: [
      {
        key: "pontos",
        label: en ? "Calibration points" : "Pontos de calibração",
        type: "table",
        required: true,
        tableRole: "calibration_points",
        pointColumn: "nominal",
        phaseBlockKey: "indicacao",
        phaseBlockLabel: en ? "Indication" : "Indicação",
        columns: [
          column(
            "nominal",
            en ? "Nominal load" : "Carga nominal",
            "g",
            "reference",
          ),
          phased("antes", en ? "Reading before" : "Leitura antes", "before"),
          phased("apos", en ? "Reading after" : "Leitura após", "after"),
        ],
      },
    ],
    variableBindings: [],
    formulas: [],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
    certificateContent: { referenceStandards: [], sections: [] },
  };
}

function balanceExample(locale) {
  const en = locale === "en";
  const reading = (n) =>
    column(`l${n}`, en ? `Reading ${n}` : `Leitura ${n}`, "g", "indication");
  return {
    name: en
      ? "Balance: indication error with two weights"
      : "Balança: erro de indicação com dois pesos",
    description: "",
    dataFields: [
      {
        key: "pontos",
        label: en ? "Calibration points" : "Pontos de calibração",
        type: "table",
        required: true,
        columns: [
          reading(1),
          reading(2),
          reading(3),
          reading(4),
          reading(5),
          column("m_a", en ? "Weight A" : "Peso A", "g", "reference"),
          column("m_b", en ? "Weight B" : "Peso B", "g", "reference"),
          column(
            "u_pesos",
            en ? "U of each weight" : "U de cada peso",
            "g",
            "uncertainty",
          ),
          column(
            "k_pesos",
            en ? "k of the weights" : "k dos pesos",
            null,
            "other",
          ),
          column("meia_d", en ? "Half of d" : "Metade de d", "g", "resolution"),
        ],
      },
    ],
    variableBindings: [],
    formulas: [],
    measurementModels: [
      {
        key: "e_balanca",
        label: en ? "Indication error (E)" : "Erro de indicação (E)",
        scope: ROW,
        measurand: "E",
        expression: "I - (m_A + m_B) + dI",
        outputUnit: "g",
        coverageProbability: "0.9545",
        degreesOfFreedomRule: "truncated",
        dominantContributionCoverage: "distribution_factor",
        reporting: { includeInCertificate: true, role: "primary_result" },
        quantities: [
          {
            symbol: "I",
            unit: "g",
            uncertainty: {
              kind: "typeA",
              observations: {
                kind: "values",
                sources: [1, 2, 3, 4, 5].map((n) => ({
                  kind: "table_column",
                  tableKey: "pontos",
                  columnKey: `l${n}`,
                })),
              },
            },
          },
          {
            symbol: "m_A",
            unit: "g",
            source: {
              kind: "table_column",
              tableKey: "pontos",
              columnKey: "m_a",
            },
            uncertainty: {
              kind: "normal",
              expandedUncertainty: "u_pesos",
              coverageFactor: "k_pesos",
            },
          },
          {
            symbol: "m_B",
            unit: "g",
            source: {
              kind: "table_column",
              tableKey: "pontos",
              columnKey: "m_b",
            },
            uncertainty: {
              kind: "normal",
              expandedUncertainty: "u_pesos",
              coverageFactor: "k_pesos",
            },
          },
          {
            symbol: "dI",
            unit: "g",
            source: { kind: "constant", value: "0" },
            uncertainty: { kind: "rectangular", halfWidth: "meia_d" },
          },
        ],
        relationships: [
          { kind: "correlation", between: ["m_A", "m_B"], value: "1" },
        ],
      },
    ],
    coverage: null,
    validations: [],
    uncertaintyParams: [],
    certificateContent: { referenceStandards: [], sections: [] },
  };
}

const BALANCE_ROW = {
  l1: "200.0012",
  l2: "200.0014",
  l3: "200.0011",
  l4: "200.0013",
  l5: "200.0015",
  m_a: "100.00005",
  m_b: "99.99998",
  u_pesos: "0.00016",
  k_pesos: "2",
  meia_d: "0.00005",
};

const TACHOMETER_FORMULAS = [
  [
    "media",
    "Indicação média",
    "Mean indication",
    "(leitura_1 + leitura_2 + leitura_3) / 3",
    "rpm",
    { role: "auxiliary", group: "raw_calculation" },
  ],
  [
    "erro",
    "Erro de indicação (E)",
    "Indication error (E)",
    "media - valor_referencia",
    "rpm",
    {
      includeInCertificate: true,
      role: "primary_result",
      group: "calibration_result",
    },
  ],
  [
    "var_repetibilidade",
    "Variância de repetibilidade (Tipo A)",
    "Repeatability variance (Type A)",
    "((leitura_1 - media) ^ 2 + (leitura_2 - media) ^ 2 + (leitura_3 - media) ^ 2) / 6",
    "rpm²",
    { role: "auxiliary", group: "raw_calculation" },
  ],
  [
    "var_combinada",
    "Variância combinada",
    "Combined variance",
    "var_repetibilidade + (resolucao ^ 2) / 12 + (incerteza_referencia / k_referencia) ^ 2 + u_deriva_padrao ^ 2 + u_resolucao_referencia ^ 2",
    "rpm²",
    { role: "auxiliary", group: "raw_calculation" },
  ],
  [
    "u_combinada",
    "Incerteza-padrão combinada",
    "Combined standard uncertainty",
    "sqrt(var_combinada)",
    "rpm",
    { role: "combined_standard_uncertainty", group: "uncertainty_budget" },
  ],
  [
    "veff",
    "Graus de liberdade efetivos (Welch–Satterthwaite)",
    "Effective degrees of freedom (Welch–Satterthwaite)",
    "if_zero(var_repetibilidade, 1000000000, (var_combinada ^ 2) / ((var_repetibilidade ^ 2) / 2))",
    null,
    { role: "effective_degrees_of_freedom", group: "uncertainty_budget" },
  ],
  [
    "fator_k",
    "Fator de abrangência (k)",
    "Coverage factor (k)",
    "if_zero(var_repetibilidade, normal_coverage_factor, student_t_inverse_2t(1 - coverage_probability, veff))",
    null,
    { role: "coverage_factor", group: "calibration_result" },
  ],
  [
    "u_expandida",
    "Incerteza expandida (U)",
    "Expanded uncertainty (U)",
    "fator_k * u_combinada",
    "rpm",
    { role: "expanded_uncertainty", group: "calibration_result" },
  ],
];

const TACHOMETER_ROW = { kind: "table_row", tableKey: "pontos_rotacao" };

function tachometerWorksheet(locale) {
  const template =
    templates.TEMPLATE_REGISTRY["frequency-indication"].inLanguage(locale);
  return {
    ...template.productDefinition,
    name:
      locale === "en" ? "Tachometer: indication error" : template.defaultName,
    measurementModels: [],
    formulas: TACHOMETER_FORMULAS.map(
      ([outputKey, pt, en, expression, unit, reporting]) => ({
        outputKey,
        label: locale === "en" ? en : pt,
        expression,
        scope: TACHOMETER_ROW,
        ...(unit ? { unit } : {}),
        reporting,
      }),
    ),
    coverage: {
      kind: "probability",
      probability: "0.9545",
      degreesOfFreedomRule: "truncated",
    },
  };
}

const BEFORE_ENGINE_1_0 = {
  u_combinada:
    "sqrt(var_repetibilidade + (resolucao ^ 2) / 12 + (incerteza_referencia / k_referencia) ^ 2 + u_deriva_padrao ^ 2 + u_resolucao_referencia ^ 2)",
  veff: "if_zero(var_repetibilidade, 1000000000, (u_combinada ^ 4) / ((sqrt(var_repetibilidade) ^ 4) / 2))",
  fator_k: "if_zero(var_repetibilidade, 2, student_t_inverse_2t(0.0455, veff))",
};

function frequencyBefore(locale) {
  const worksheet = tachometerWorksheet(locale);
  return {
    ...worksheet,
    formulas: worksheet.formulas
      .filter((formula) => formula.outputKey !== "var_combinada")
      .map((formula) =>
        formula.outputKey in BEFORE_ENGINE_1_0
          ? { ...formula, expression: BEFORE_ENGINE_1_0[formula.outputKey] }
          : formula,
      ),
    coverage: null,
  };
}

function methodRecord(product) {
  return {
    id: METHOD_ID,
    publicId: fixtures.fixturePublicId(METHOD_ID),
    version: 3,
    status: "DRAFT",
    assetTypeId: null,
    assetTypeName: null,
    assetTypeSlug: null,
    methodEngine: null,
    publishedAt: null,
    parentId: null,
    compiledMethod: null,
    publicationEvidence: null,
    description: "",
    variableBindings: [],
    pooledRepeatabilities: [],
    curveFits: [],
    validations: [],
    uncertaintyParams: [],
    certificateContent: { referenceStandards: [], sections: [] },
    createdAt: "2026-12-01T12:00:00.000Z",
    updatedAt: "2026-12-17T18:30:00.000Z",
    ...product,
  };
}

function compileResponse(body) {
  const draftSource =
    body && typeof body === "object" && body.draft ? body.draft : body;
  const draft = definition.productFormatToMethodDraft(draftSource);
  const result = definition.compileMethodDraft(draft, { engine });
  if (!result.ok) {
    return {
      ok: false,
      diagnostics: result.diagnostics,
      fingerprint: null,
      normalForms: [],
      compiledMethod: null,
    };
  }
  return {
    ok: true,
    diagnostics: result.diagnostics,
    fingerprint: result.method.methodFingerprint,
    normalForms: result.method.formulas.map((formula) => ({
      outputKey: formula.key,
      expression: formula.expression,
      normalForm: formula.normalForm,
      formulaFingerprint: formula.formulaFingerprint,
      variables: formula.variables,
      scope: formula.scope ?? { kind: "scalar" },
    })),
    previewResults: result.previewResults,
    compiledMethod: result.method,
  };
}

function compiledOf(product) {
  const draft = productToDraft.buildDraftFromProduct({
    ...product,
    metadata: { source: "docs" },
  });
  const compiled = definition.compileMethodDraft(draft, { engine });
  if (!compiled.ok) {
    throw new Error(
      `the example does not compile: ${JSON.stringify(compiled.diagnostics)}`,
    );
  }
  return compiled.method;
}

function session() {
  return {
    user: {
      id: "user-1",
      name: "Helena Duarte",
      email: "helena@laboratorio.test",
      image: null,
      role: "user",
    },
    session: {
      id: "session-1",
      token: "session-token",
      userId: "user-1",
      activeOrganizationId: "lab-1",
      impersonatedBy: null,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      expiresAt: "2027-12-01T00:00:00.000Z",
    },
  };
}

const LAB = {
  id: "lab-1",
  name: "Laboratório Exemplo de Calibração",
  slug: "laboratorio-exemplo",
  members: [{ role: "admin" }],
};

async function mockApi(context, routes) {
  const unmocked = new Set();
  await context.route(
    (url) => url.pathname.startsWith("/api/"),
    async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      for (const [pattern, handler] of routes) {
        if (pattern.test(url.pathname)) {
          const json = await handler(request, url);
          return route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify(json),
          });
        }
      }
      unmocked.add(`${request.method()} ${url.pathname}`);
      return route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ error: "not mocked" }),
      });
    },
  );
  return unmocked;
}

const MANAGED_LAB = { ...LAB, members: [{ userId: "user-1", role: "admin" }] };

function baseRoutes(lab = LAB) {
  return [
    [/\/api\/auth\/lab\/get-session$/, () => session()],
    [/\/api\/auth\/lab\/organization\/list$/, () => [lab]],
    [/\/api\/auth\/lab\/organization\/get-full-organization$/, () => lab],
    [/\/api\/notifications\/unread-count$/, () => ({ count: 0 })],
    [/\/api\/notifications$/, () => ({ data: [], total: 0 })],
    [
      /\/api\/dashboard\/nav-counts$/,
      (request) => {
        const payload = JSON.parse(request.postData() ?? "{}");
        const lists = Array.isArray(payload.lists) ? payload.lists : [];
        return { lists: lists.map(() => null), stats: null };
      },
    ],
  ];
}

async function newContext(browser, locale, routes, lab = LAB) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
  });
  context.setDefaultTimeout(30_000);
  await context.addInitScript((appLocale) => {
    try {
      window.localStorage.setItem("locale", appLocale);
      window.localStorage.setItem("theme", "light");
    } catch {}
  }, locale);
  const unmocked = await mockApi(context, [...baseRoutes(lab), ...routes]);
  return { context, unmocked };
}

function jobWithInputs(product, inputs) {
  return fixtures.buildExecutableJobDetail({
    status: "IN_PROGRESS",
    methodSnapshot: {
      ...fixtures.buildSimpleMethodSnapshot(),
      methodName: product.name,
      compiledMethod: compiledOf(product),
      dataFields: product.dataFields,
      formulas: product.formulas,
      ...(product.certificateContent
        ? { certificateContent: product.certificateContent }
        : {}),
    },
    data: inputs,
    standardsSnapshot: [],
    performedAt: "2026-12-17T13:00:00.000Z",
  });
}

function jobWith(product, row) {
  return jobWithInputs(product, { [product.dataFields[0].key]: [row] });
}

function asText(value) {
  if (Array.isArray(value)) return value.map(asText);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, asText(item)]),
    );
  }
  return String(value);
}

function weighingInputs() {
  const template = templates.TEMPLATE_REGISTRY["weighing-instrument"];
  const [scenario] = template.previewScenarios;
  return asText(scenario.inputs);
}

async function crop(page, locator, pad = 12) {
  const size = await locator.boundingBox();
  if (size && size.height + 400 > HEIGHT) {
    await page.setViewportSize({
      width: WIDTH,
      height: Math.ceil(size.height + 400),
    });
    await sleep(500);
  }
  await locator.scrollIntoViewIfNeeded();
  await sleep(300);
  const rect = await locator.boundingBox();
  if (!rect) throw new Error("no region to capture");
  const scrollY = await page.evaluate(() => window.scrollY);
  const x = Math.max(0, rect.x - pad);
  return page.screenshot({
    fullPage: true,
    clip: {
      x,
      y: Math.max(0, rect.y + scrollY - pad),
      width: Math.min(WIDTH - x, rect.width + pad * 2),
      height: rect.height + pad * 2,
    },
  });
}

async function save(dir, name, locale, png) {
  const file = `${dir}${name}${locale === "en" ? ".en" : ""}.webp`;
  await writeFile(file, await sharp(png).webp({ lossless: true }).toBuffer());
  console.log(`  ${file}`);
}

function pooledBalance(locale) {
  const en = locale === "en";
  const example = balanceExample(locale);
  return {
    ...example,
    pooledRepeatabilities: [
      {
        key: "historico_balanca",
        label: en
          ? "Repeatability of the balance's history"
          : "Repetibilidade do histórico da balança",
        unit: "g",
        standardDeviation: "0.00012",
        degreesOfFreedom: "18",
        basis: en
          ? "Ten series of three readings at 200 g, January to June 2026, pooled"
          : "Dez séries de três leituras a 200 g, de janeiro a junho de 2026, combinadas",
      },
    ],
    measurementModels: example.measurementModels.map((model) => ({
      ...model,
      expression: "I - (m_A + m_B) + dI + dI_rep",
      quantities: [
        ...model.quantities,
        {
          symbol: "dI_rep",
          label: en ? "Repeatability" : "Repetibilidade",
          unit: "g",
          source: { kind: "constant", value: "0" },
          uncertainty: {
            kind: "typeA",
            pooled: "historico_balanca",
            averagedReadings: "3",
          },
        },
      ],
    })),
  };
}

function linkedAdjustment(locale) {
  const en = locale === "en";
  const reading = (key, label) => column(key, label, "g", "indication");
  const error = (key, label, readingKey) => ({
    key,
    label,
    scope: ROW,
    measurand: "E",
    expression: "I - m + d",
    outputUnit: "g",
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    quantities: [
      {
        symbol: "I",
        label: en ? "Indication" : "Indicação",
        unit: "g",
        source: {
          kind: "table_column",
          tableKey: "pontos",
          columnKey: readingKey,
        },
        uncertainty: { kind: "standard", standardUncertainty: "0" },
        shared: false,
      },
      {
        symbol: "m",
        label: en ? "Mass of the weights" : "Massa dos pesos",
        unit: "g",
        source: { kind: "table_column", tableKey: "pontos", columnKey: "m" },
        uncertainty: { kind: "standard", standardUncertainty: "u_m" },
        shared: true,
      },
      {
        symbol: "d",
        label: en ? "Rounding" : "Arredondamento",
        unit: "g",
        source: { kind: "constant", value: "0" },
        uncertainty: { kind: "rectangular", halfWidth: "meia_d" },
        shared: false,
      },
    ],
  });
  return {
    name: en
      ? "Balance: change by the adjustment"
      : "Balança: mudança pelo ajuste",
    description: "",
    dataFields: [
      {
        key: "pontos",
        label: en ? "Calibration points" : "Pontos de calibração",
        type: "table",
        required: true,
        columns: [
          reading("antes", en ? "Indication before" : "Indicação antes"),
          reading("apos", en ? "Indication after" : "Indicação após"),
          column(
            "m",
            en ? "Mass of the weights" : "Massa dos pesos",
            "g",
            "reference",
          ),
          column(
            "u_m",
            en ? "u of the weights" : "u dos pesos",
            "g",
            "uncertainty",
          ),
          column("meia_d", en ? "Half of d" : "Metade de d", "g", "resolution"),
        ],
      },
    ],
    variableBindings: [],
    formulas: [],
    measurementModels: [
      error(
        "erro_antes",
        en ? "Error before the adjustment" : "Erro antes do ajuste",
        "antes",
      ),
      error(
        "erro_apos",
        en ? "Error after the adjustment" : "Erro após o ajuste",
        "apos",
      ),
      {
        key: "mudanca",
        label: en ? "Change by the adjustment" : "Mudança pelo ajuste",
        scope: ROW,
        measurand: "D",
        expression: "E_apos - E_antes",
        outputUnit: "g",
        coverageProbability: "0.9545",
        degreesOfFreedomRule: "truncated",
        dominantContributionCoverage: "distribution_factor",
        quantities: [
          {
            symbol: "E_apos",
            label: en ? "Error after" : "Erro após",
            unit: "g",
            uncertainty: { kind: "measurementModel", key: "erro_apos" },
          },
          {
            symbol: "E_antes",
            label: en ? "Error before" : "Erro antes",
            unit: "g",
            uncertainty: { kind: "measurementModel", key: "erro_antes" },
          },
        ],
      },
    ],
    coverage: null,
    validations: [],
    uncertaintyParams: [],
    certificateContent: { referenceStandards: [], sections: [] },
  };
}

async function stacked(parts) {
  const images = await Promise.all(
    parts.map(async (png) => ({ png, meta: await sharp(png).metadata() })),
  );
  const width = Math.max(...images.map((image) => image.meta.width ?? 0));
  const gap = 24 * SCALE;
  const height =
    images.reduce((sum, image) => sum + (image.meta.height ?? 0), 0) +
    gap * (images.length - 1);
  let top = 0;
  const composite = images.map((image) => {
    const layer = { input: image.png, top, left: 0 };
    top += (image.meta.height ?? 0) + gap;
    return layer;
  });
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 255, g: 255, b: 255, alpha: 1 },
    },
  })
    .composite(composite)
    .png()
    .toBuffer();
}

function dominatedBalance(locale, coverage = "distribution_factor") {
  const example = balanceExample(locale);
  return {
    ...example,
    measurementModels: example.measurementModels.map((model) => ({
      ...model,
      dominantContributionCoverage: coverage,
      relationships: [],
    })),
    previewScenarios: [
      {
        key: "meia_d_dominante",
        label:
          locale === "en"
            ? "200 g, resolution half-width 0.002 g"
            : "200 g, semiamplitude da resolução 0,002 g",
        inputs: { pontos: [{ ...BALANCE_ROW, meia_d: "0.002" }] },
      },
    ],
  };
}

function toleranceLimit(outputKey, label, expression, role) {
  return {
    outputKey,
    label,
    expression,
    unit: "g",
    scope: ROW,
    reporting: { role, group: "calibration_result" },
  };
}

function balanceWithDecisionRule(locale) {
  const en = locale === "en";
  const example = balanceExample(locale);
  return {
    ...example,
    formulas: [
      toleranceLimit(
        "ema_inferior",
        en ? "Lower limit (−MPE)" : "Limite inferior (−EMA)",
        "-0.003",
        "tolerance_lower_limit",
      ),
      toleranceLimit(
        "ema_superior",
        en ? "Upper limit (+MPE)" : "Limite superior (+EMA)",
        "0.003",
        "tolerance_upper_limit",
      ),
    ],
    certificateContent: {
      ...example.certificateContent,
      decisionRule: {
        kind: "guarded_acceptance",
        guardBand: { basis: "ilac_g8", multiplier: "1" },
        specification: en
          ? "Maximum permissible error ±3 mg, as agreed with the customer"
          : "Erro máximo admissível ±3 mg, acordado com o cliente",
        conformanceProbabilityOnCertificate: true,
      },
    },
  };
}

const validationRecord = await tsImport(
  `${root}apps/api/src/domains/methods/validation-record.ts`,
  import.meta.url,
);
const documentsModule = await tsImport(
  `${root}packages/documents/src/index.ts`,
  import.meta.url,
);

function recordScenarios(locale) {
  return templates.TEMPLATE_REGISTRY["weighing-instrument"]
    .inLanguage(locale)
    .previewScenarios.map((scenario) => ({
      key: scenario.key,
      label: scenario.label,
      inputs: scenario.inputs,
    }));
}

function publishedRecordVersion(product, version, locale) {
  const row = {
    id: METHOD_ID,
    name: product.name,
    version,
    status: "PUBLISHED",
    templateKey: "weighing-instrument",
    templateVersion: 6,
    dataFields: product.dataFields,
    variableBindings: [],
    formulas: product.formulas,
    measurementModels: product.measurementModels,
    coverage: product.coverage ?? null,
    validations: [],
    certificateContent: product.certificateContent ?? null,
    methodFingerprint: null,
    publicationEvidence: null,
    monteCarloValidation: null,
  };
  const scenarios = recordScenarios(locale);
  const compiled = definition.compileMethodDraft(
    validationRecord.storedDraft(row),
    {
      engine,
      requirePublishable: true,
      previewScenarios: scenarios,
      includePreviewScenariosInFingerprint: false,
    },
  );
  if (!compiled.ok) throw new Error("the record example does not compile");
  return {
    ...row,
    compiledMethod: compiled.method,
    methodFingerprint: compiled.method.methodFingerprint,
    publicationEvidence: JSON.parse(
      JSON.stringify({
        methodFingerprint: compiled.method.methodFingerprint,
        engineVersion: compiled.method.engine.engineVersion,
        engineContractVersion: compiled.method.engine.contractVersion,
        engineModuleSha256: compiled.method.engine.moduleSha256,
        applicationRelease: "2026.12.21",
        compiledAt: "2026-12-16T13:00:00.000Z",
        previewScenarios: scenarios,
        previewResults: compiled.previewResults,
        diagnostics: compiled.diagnostics,
        publicationFingerprint: compiled.method.methodFingerprint.replace(
          "method:",
          "publication:",
        ),
      }),
    ),
  };
}

function validationRecordHtml(locale) {
  globalThis.React ??= createRequire(
    here("../../../packages/documents/package.json"),
  )("react");
  const product = weighingProduct(locale);
  const current = publishedRecordVersion(product, 2, locale);
  const [scenario] = recordScenarios(locale);
  const outcome = validationRecord.methodValidationRecordData(
    {
      labName: "Laboratório Exemplo de Calibração",
      timeZone: "America/Sao_Paulo",
      method: current,
      previous: publishedRecordVersion(product, 1, locale),
      previousVersion: 1,
      events: [
        ["new_version", "Helena Duarte", "2026-12-15T12:00:00.000Z"],
        ["request_approval", "Helena Duarte", "2026-12-15T17:40:00.000Z"],
        ["technical_review", "Rafael Moura", "2026-12-16T13:00:00.000Z"],
        ["quality_approve", "Carla Nunes", "2026-12-16T15:10:00.000Z"],
      ]
        .map(([action, name, at], index) => ({
          id: index + 1,
          action,
          changes: null,
          performedByName: name,
          performedAt: new Date(at),
        }))
        .concat([
          {
            id: 9,
            action: "laboratory_validation",
            changes: {
              methodFingerprint: current.methodFingerprint,
              validation: {
                intendedUse:
                  locale === "en"
                    ? "Non-automatic weighing instruments of class I and II up to 220 g, in the laboratory."
                    : "Instrumentos de pesagem não automáticos de classe I e II até 220 g, no laboratório.",
                requirements:
                  locale === "en"
                    ? "U ≤ 0.002 g at 100 g, at about 95 % coverage."
                    : "U ≤ 0,002 g em 100 g, com abrangência de aproximadamente 95 %.",
                reference:
                  locale === "en"
                    ? "EURAMET cg-18 v4.0, Appendix H1: the guide's own result for this point."
                    : "EURAMET cg-18 v4.0, Apêndice H1: o resultado do próprio guia para este ponto.",
                comparisons: [
                  {
                    scenarioKey: scenario.key,
                    resultKey: "erro_indicacao",
                    row: 0,
                    referenceValue: "0.0007",
                    referenceExpandedUncertainty: "0.0018",
                  },
                ],
                statement:
                  locale === "en"
                    ? "Fit for the intended use: the result agrees with the guide's within the uncertainties (|Eₙ| ≤ 1)."
                    : "Adequado ao uso pretendido: o resultado concorda com o do guia dentro das incertezas (|Eₙ| ≤ 1).",
              },
            },
            performedByName: "Carla Nunes",
            performedAt: new Date("2026-12-16T15:30:00.000Z"),
          },
        ]),
      templateAwaitsValidation: true,
      templateName: product.name,
      scope: {
        at: "2026-12-16T15:30:00.000Z",
        inside: true,
        reason: "inside",
        lines: 2,
      },
    },
    engine,
    (id) => id,
  );
  if (!outcome.ok) throw new Error("no record");
  return {
    current,
    html: documentsModule.renderMethodValidationRecordHtml(outcome.data, {
      language: locale,
    }),
  };
}

function validatedMethodRecord(product) {
  const draft = productToDraft.buildDraftFromProduct({
    ...product,
    metadata: { source: "docs" },
  });
  const scenarios = product.previewScenarios ?? [];
  const compiled = definition.compileMethodDraft(draft, {
    engine,
    previewScenarios: scenarios,
  });
  if (!compiled.ok) {
    throw new Error(
      `the example does not compile: ${JSON.stringify(compiled.diagnostics)}`,
    );
  }
  const validation = definition.runMonteCarloValidation({
    method: compiled.method,
    scenarios,
    engine,
    ranBy: "Helena Duarte",
    ranAt: "2026-12-18T14:20:00.000Z",
  });
  return {
    ...methodRecord(product),
    status: "PENDING_APPROVAL",
    compiledMethod: compiled.method,
    methodFingerprint: compiled.method.methodFingerprint,
    publicationEvidence: { previewResults: compiled.previewResults },
    monteCarloValidation: validation,
  };
}

async function monteCarloSection(browser, locale, record) {
  const { context, unmocked } = await newContext(browser, locale, [
    [
      new RegExp(
        `/api/methods/(${METHOD_ID}|${fixtures.fixturePublicId(METHOD_ID)})$`,
      ),
      () => record,
    ],
    [/\/api\/methods\/[^/]+\/audit$/, () => ({ data: [] })],
    [/\/api\/asset-types/, () => ({ data: [], total: 0 })],
  ]);
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    console.error("  page error:", error.message),
  );
  page.on("console", (message) => {
    if (message.type() === "error") {
      console.error("  console:", message.text());
    }
  });
  await page.goto(
    `${args.web}/dashboard/methods/${fixtures.fixturePublicId(METHOD_ID)}`,
    { waitUntil: "load" },
  );
  const title =
    locale === "en"
      ? "Monte Carlo validation"
      : "Validação por Monte Carlo";
  const heading = page.getByText(title, { exact: true }).first();
  await heading.waitFor({ timeout: 60_000 }).catch(async (error) => {
    await page.screenshot({
      path: `${args.out ?? "./"}failed-monte-carlo.png`,
      fullPage: true,
    });
    console.error("  unmocked:", [...unmocked]);
    throw error;
  });
  await page.setViewportSize({ width: 1900, height: HEIGHT });
  await sleep(1500);
  const region = heading.locator("xpath=ancestor::section[1]");
  await region.scrollIntoViewIfNeeded();
  return { context, page, unmocked, png: await region.screenshot() };
}

function methodRoutes(product, { compile = true } = {}) {
  return [
    [
      new RegExp(
        `/api/methods/(${METHOD_ID}|${fixtures.fixturePublicId(METHOD_ID)})$`,
      ),
      () => methodRecord(product),
    ],
    [
      /\/api\/methods\/compile$/,
      (request) =>
        compile ? compileResponse(JSON.parse(request.postData() ?? "{}")) : {},
    ],
    [/\/api\/asset-types/, () => ({ data: [], total: 0 })],
  ];
}

async function openBuilder(browser, locale, product) {
  const { context, unmocked } = await newContext(
    browser,
    locale,
    methodRoutes(product),
  );
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    console.error("  page error:", error.message),
  );
  page.on("console", (message) => {
    if (message.type() === "error") console.error("  console:", message.text());
  });
  await page.goto(
    `${args.web}/dashboard/methods/${fixtures.fixturePublicId(METHOD_ID)}/edit`,
    { waitUntil: "load" },
  );
  await page
    .locator("#mb-formulas")
    .waitFor()
    .catch(async (error) => {
      await page.screenshot({ path: `${args.out ?? "./"}failed-builder.png` });
      console.error("  unmocked:", [...unmocked]);
      throw error;
    });
  await sleep(1500);
  return { context, page, unmocked };
}

async function openExecution(browser, locale, job, extraRoutes = []) {
  const { context, unmocked } = await newContext(browser, locale, [
    [new RegExp(`/api/jobs/${JOB_PUBLIC_ID}$`), () => job],
    [/\/api\/standards$/, () => fixtures.buildStandardsList([])],
    ...extraRoutes,
  ]);
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    console.error("  page error:", error.message),
  );
  page.on("console", (message) => {
    if (message.type() === "error") console.error("  console:", message.text());
  });
  await page.goto(`${args.web}/dashboard/jobs/${JOB_PUBLIC_ID}/execute`, {
    waitUntil: "load",
  });
  await page
    .getByRole("button", { name: /^(Resultados|Results)/ })
    .first()
    .waitFor({ timeout: 60_000 })
    .catch(() =>
      console.error("  no results section; unmocked:", [...unmocked]),
    );
  await sleep(2500);
  return { context, page, unmocked };
}

function weighingProduct(locale) {
  const template =
    templates.TEMPLATE_REGISTRY["weighing-instrument"].inLanguage(locale);
  return { ...template.productDefinition, name: template.defaultName };
}

function officialResults(product, inputs) {
  const compiled = compiledOf(product);
  const execution = definition.executeCompiledMethod(
    compiled,
    { inputs },
    { engine },
  );
  return { ...execution.outputs, __compiledExecution: execution };
}

const TEXT = {
  "pt-BR": {
    compile: /^Compilar$/,
    results: /^Resultados/,
    details: /^Detalhes do cálculo/,
    trace: /^Rastreabilidade do cálculo/,
    indication: /^Indicação no ensaio de erro/,
    ambiguous: "100.000",
  },
  en: {
    compile: /^Compile$/,
    results: /^Results/,
    details: /^Calculation details/,
    trace: /^Calculation traceability/,
    indication: /^Indication in the error of indication test/,
    ambiguous: "100,000",
  },
};

function section(page, title) {
  return page
    .locator("section")
    .filter({ has: page.getByRole("button", { name: title }) })
    .last();
}

async function openSection(page, title) {
  await page.getByRole("button", { name: title }).first().click();
  await sleep(800);
  return section(page, title);
}

const SHOTS = [
  {
    name: "metodo-abrangencia",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const opened = await openBuilder(
        browser,
        locale,
        tachometerWorksheet(locale),
      );
      const { page } = opened;
      const region = page
        .locator("#mb-formulas p")
        .filter({ hasText: "coverage_probability" })
        .first()
        .locator("xpath=..");
      return { ...opened, png: await crop(opened.page, region) };
    },
  },
  {
    name: "metodo-modelo-medicao",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const opened = await openBuilder(browser, locale, balanceExample(locale));
      const editor = opened.page
        .locator("#mb-modelos .rounded-md.border")
        .first();
      return { ...opened, png: await crop(opened.page, editor) };
    },
  },
  {
    name: "metodo-repetibilidade-combinada",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const opened = await openBuilder(browser, locale, pooledBalance(locale));
      const section = opened.page.locator("#mb-repetibilidade");
      const quantity = opened.page
        .locator("#mb-modelos .rounded-md.border")
        .filter({ has: opened.page.locator('input[value="dI_rep"]') })
        .last();
      const png = await stacked([
        await crop(opened.page, section),
        await crop(opened.page, quantity),
      ]);
      return { ...opened, png };
    },
  },
  {
    name: "metodo-modelos-ligados",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const opened = await openBuilder(
        browser,
        locale,
        linkedAdjustment(locale),
      );
      const change = opened.page
        .locator("#mb-modelos .rounded-md.border")
        .filter({ has: opened.page.locator('input[value="E_apos"]') })
        .last()
        .locator("xpath=..");
      const shared = opened.page
        .locator("#mb-modelos .rounded-md.border")
        .filter({ has: opened.page.locator('input[value="m"]') })
        .last();
      const png = await stacked([
        await crop(opened.page, change),
        await crop(opened.page, shared),
      ]);
      return { ...opened, png };
    },
  },
  {
    name: "metodo-resultados-ligados",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const product = linkedAdjustment(locale);
      const inputs = {
        pontos: [
          {
            antes: "100.3",
            apos: "100.0",
            m: "100.0002",
            u_m: "0.08",
            meia_d: "0.05",
          },
          {
            antes: "200.5",
            apos: "200.1",
            m: "200.0004",
            u_m: "0.16",
            meia_d: "0.05",
          },
        ],
      };
      const job = fixtures.buildExecutableJobDetail({
        status: "REVIEW",
        methodSnapshot: {
          ...fixtures.buildSimpleMethodSnapshot(),
          methodName: product.name,
          compiledMethod: compiledOf(product),
          dataFields: product.dataFields,
          formulas: product.formulas,
          measurementModels: product.measurementModels,
        },
        data: inputs,
        results: JSON.parse(
          JSON.stringify(
            definition.buildOfficialExecutionResults(
              definition.executeCompiledMethod(
                compiledOf(product),
                { inputs },
                { engine },
              ),
            ),
          ),
        ),
        standardsSnapshot: [],
        performedAt: "2026-12-17T13:00:00.000Z",
      });
      const { context, unmocked } = await newContext(
        browser,
        locale,
        [
          [new RegExp(`/api/jobs/${JOB_PUBLIC_ID}$`), () => job],
          [
            /\/api\/jobs$/,
            (_request, url) => {
              const list = fixtures.buildJobsList();
              return url.searchParams.get("status") === "REVIEW"
                ? {
                    ...list,
                    data: list.data.slice(0, 1).map((row) => ({
                      ...row,
                      status: "REVIEW",
                    })),
                    total: 1,
                  }
                : { ...list, data: [], total: 0 };
            },
          ],
          [/\/api\/standards$/, () => fixtures.buildStandardsList([])],
        ],
        MANAGED_LAB,
      );
      const page = await context.newPage();
      page.on("pageerror", (error) =>
        console.error("  page error:", error.message),
      );
      await page.goto(`${args.web}/dashboard/review?tab=calibrations`, {
        waitUntil: "load",
      });
      const title = locale === "en" ? "Linked results" : "Resultados ligados";
      const heading = page.getByText(title, { exact: true }).first();
      await heading.waitFor({ timeout: 60_000 }).catch(async (error) => {
        await page.screenshot({
          path: `${args.out ?? "./"}failed-linked-results.png`,
          fullPage: true,
        });
        console.error("  unmocked:", [...unmocked]);
        throw error;
      });
      await sleep(1500);
      const region = heading.locator("xpath=ancestor::section[1]");
      return { context, page, unmocked, png: await crop(page, region) };
    },
  },
  {
    name: "metodo-curva-ajustada",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const opened = await openBuilder(browser, locale, weighingProduct(locale));
      const section = opened.page.locator("#mb-ajustes");
      return { ...opened, png: await crop(opened.page, section) };
    },
  },
  {
    name: "revisao-curva-ajustada",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const template =
        templates.TEMPLATE_REGISTRY["weighing-instrument"].inLanguage(locale);
      const product = weighingProduct(locale);
      const scenario = template.previewScenarios.find(
        (item) => item.key === "aproximacao_h1",
      );
      const inputs = scenario.inputs;
      const compiled = compiledOf(product);
      const job = fixtures.buildExecutableJobDetail({
        status: "REVIEW",
        methodSnapshot: {
          ...fixtures.buildSimpleMethodSnapshot(),
          methodName: product.name,
          compiledMethod: compiled,
          dataFields: product.dataFields,
          formulas: product.formulas,
          measurementModels: product.measurementModels,
          curveFits: product.curveFits,
        },
        data: inputs,
        results: JSON.parse(
          JSON.stringify(
            definition.buildOfficialExecutionResults(
              definition.executeCompiledMethod(compiled, { inputs }, { engine }),
            ),
          ),
        ),
        standardsSnapshot: [],
        performedAt: "2026-12-17T13:00:00.000Z",
      });
      const { context, unmocked } = await newContext(
        browser,
        locale,
        [
          [new RegExp(`/api/jobs/${JOB_PUBLIC_ID}$`), () => job],
          [
            /\/api\/jobs$/,
            (_request, url) => {
              const list = fixtures.buildJobsList();
              return url.searchParams.get("status") === "REVIEW"
                ? {
                    ...list,
                    data: list.data.slice(0, 1).map((row) => ({
                      ...row,
                      status: "REVIEW",
                    })),
                    total: 1,
                  }
                : { ...list, data: [], total: 0 };
            },
          ],
          [/\/api\/standards$/, () => fixtures.buildStandardsList([])],
        ],
        MANAGED_LAB,
      );
      const page = await context.newPage();
      page.on("pageerror", (error) =>
        console.error("  page error:", error.message),
      );
      await page.goto(`${args.web}/dashboard/review?tab=calibrations`, {
        waitUntil: "load",
      });
      const title = locale === "en" ? "Fitted curves" : "Curvas ajustadas";
      const heading = page.getByText(title, { exact: true }).first();
      await heading.waitFor({ timeout: 60_000 }).catch(async (error) => {
        await page.screenshot({
          path: `${args.out ?? "./"}failed-fitted-curve.png`,
          fullPage: true,
        });
        console.error("  unmocked:", [...unmocked]);
        throw error;
      });
      await sleep(1500);
      const region = heading.locator("xpath=ancestor::section[1]");
      return { context, page, unmocked, png: await crop(page, region) };
    },
  },
  {
    name: "metodo-compilacao",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const opened = await openBuilder(
        browser,
        locale,
        frequencyBefore(locale),
      );
      const { page } = opened;
      await page
        .getByRole("button", { name: TEXT[locale].compile })
        .first()
        .click();
      const list = page.locator("#mb-compilacao ul").first();
      await list.waitFor();
      await sleep(800);
      const panel = page.locator("#mb-compilacao > *").first();
      await page.locator("#mb-compilacao").evaluate((element) => {
        element.scrollTop = 0;
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      await sleep(400);
      return { ...opened, png: await panel.screenshot() };
    },
  },
  {
    name: "metodo-bloco-fases",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const opened = await openBuilder(
        browser,
        locale,
        phaseBlockExample(locale),
      );
      const block = opened.page
        .getByText(locale === "en" ? "Phase block" : "Bloco de fases", {
          exact: true,
        })
        .first()
        .locator("xpath=ancestor::div[contains(@class,'rounded-md')][1]");
      return { ...opened, png: await crop(opened.page, block) };
    },
  },
  {
    name: "metodo-registro-validacao",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const { current } = validationRecordHtml(locale);
      const record = {
        ...methodRecord(weighingProduct(locale)),
        ...current,
        id: METHOD_ID,
        publicId: fixtures.fixturePublicId(METHOD_ID),
      };
      const { context, unmocked } = await newContext(
        browser,
        locale,
        [
          [
            new RegExp(
              `/api/methods/(${METHOD_ID}|${fixtures.fixturePublicId(METHOD_ID)})$`,
            ),
            () => record,
          ],
          [/\/api\/methods\/[^/]+\/audit$/, () => ({ data: [] })],
          [/\/api\/asset-types/, () => ({ data: [], total: 0 })],
        ],
        MANAGED_LAB,
      );
      const page = await context.newPage();
      page.on("pageerror", (error) =>
        console.error("  page error:", error.message),
      );
      page.on("console", (message) => {
        if (message.type() === "error") {
          console.error("  console:", message.text());
        }
      });
      await page.goto(
        `${args.web}/dashboard/methods/${fixtures.fixturePublicId(METHOD_ID)}`,
        { waitUntil: "load" },
      );
      const open = page.getByRole("button", {
        name:
          locale === "en"
            ? "Download the validation record"
            : "Baixar o registro de validação",
      });
      await open.waitFor({ timeout: 60_000 }).catch(async (error) => {
        await page.screenshot({
          path: `${args.out ?? "./"}failed-validation-record.png`,
          fullPage: true,
        });
        console.error("  unmocked:", [...unmocked]);
        throw error;
      });
      await page.setViewportSize({ width: 1900, height: HEIGHT });
      await sleep(1200);
      await page
        .getByRole("button", {
          name:
            locale === "en"
              ? "Record the laboratory’s validation"
              : "Registrar a validação do laboratório",
        })
        .click();
      await sleep(800);
      const region = page
        .getByText(
          locale === "en" ? "Validation record" : "Registro de validação",
          { exact: true },
        )
        .first()
        .locator("xpath=ancestor::section[1]");
      await region.scrollIntoViewIfNeeded();
      return { context, page, unmocked, png: await region.screenshot() };
    },
  },
  {
    name: "metodo-registro-documento",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const { html } = validationRecordHtml(locale);
      const context = await browser.newContext({
        viewport: { width: 900, height: 1300 },
        deviceScaleFactor: SCALE,
      });
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: "load" });
      await sleep(300);
      return {
        context,
        page,
        unmocked: new Set(),
        png: await page.screenshot({
          clip: { x: 0, y: 0, width: 900, height: 1300 },
        }),
      };
    },
  },
  {
    name: "metodo-regra-decisao",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const opened = await openBuilder(
        browser,
        locale,
        balanceWithDecisionRule(locale),
      );
      const editor = opened.page
        .getByText(locale === "en" ? "Decision rule" : "Regra de decisão", {
          exact: true,
        })
        .first()
        .locator("xpath=ancestor::div[contains(@class,'space-y-3')][1]");
      return { ...opened, png: await crop(opened.page, editor) };
    },
  },
  {
    name: "metodo-monte-carlo",
    dir: OUT_METHODS,
    async run(browser, locale) {
      return monteCarloSection(
        browser,
        locale,
        validatedMethodRecord(dominatedBalance(locale, "student_t")),
      );
    },
  },
  {
    name: "metodo-monte-carlo-leituras",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const template =
        templates.TEMPLATE_REGISTRY["frequency-indication"].inLanguage(locale);
      return monteCarloSection(
        browser,
        locale,
        validatedMethodRecord({
          ...template.productDefinition,
          name: template.defaultName,
          previewScenarios: template.previewScenarios.slice(0, 1),
        }),
      );
    },
  },
  {
    name: "execucao-resultados",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const product = weighingProduct(locale);
      const opened = await openExecution(
        browser,
        locale,
        jobWithInputs(product, weighingInputs()),
      );
      const { page } = opened;
      await openSection(page, TEXT[locale].results);
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        for (const element of document.querySelectorAll("*")) {
          if (element.scrollTop > 0) element.scrollTop = 0;
        }
      });
      await page.setViewportSize({ width: WIDTH, height: HEIGHT + 60 });
      await sleep(500);
      return { ...opened, png: await page.screenshot() };
    },
  },
  {
    name: "execucao-contribuicao-dominante",
    dir: OUT_METHODS,
    async run(browser, locale) {
      const example = balanceExample(locale);
      const product = {
        ...example,
        measurementModels: example.measurementModels.map((model) => ({
          ...model,
          relationships: [],
        })),
      };
      const opened = await openExecution(
        browser,
        locale,
        jobWith(product, { ...BALANCE_ROW, meia_d: "0.002" }),
      );
      const readout = opened.page.locator("aside section").first();
      return { ...opened, png: await crop(opened.page, readout) };
    },
  },
  {
    name: "execucao-veredito",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const opened = await openExecution(
        browser,
        locale,
        jobWith(balanceWithDecisionRule(locale), BALANCE_ROW),
      );
      const readout = opened.page.locator("aside section").first();
      return { ...opened, png: await crop(opened.page, readout) };
    },
  },
  {
    name: "execucao-orcamento",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const opened = await openExecution(
        browser,
        locale,
        jobWith(balanceExample(locale), BALANCE_ROW),
      );
      const { page } = opened;
      await page.setViewportSize({ width: WIDTH, height: 720 });
      await page
        .getByText(
          locale === "en"
            ? "View uncertainty budget"
            : "Ver orçamento de incerteza",
          { exact: true },
        )
        .first()
        .click();
      await sleep(1200);
      const dialog = page.getByRole("dialog").first();
      await dialog.waitFor();
      const sheet = await dialog.boundingBox();
      const end = await dialog
        .getByText(/^(Prévia|Preview):/)
        .last()
        .boundingBox();
      if (!sheet || !end) throw new Error("no budget to capture");
      const png = await page.screenshot({
        clip: {
          x: sheet.x,
          y: sheet.y,
          width: sheet.width,
          height: end.y + end.height + 24 - sheet.y,
        },
      });
      return { ...opened, png };
    },
  },
  {
    name: "execucao-numero-ambiguo",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const product = weighingProduct(locale);
      const opened = await openExecution(
        browser,
        locale,
        jobWithInputs(product, weighingInputs()),
      );
      const { page } = opened;
      const cell = page
        .getByRole("textbox", { name: TEXT[locale].indication })
        .first();
      await cell.click();
      await cell.fill(TEXT[locale].ambiguous);
      await cell.evaluate((element, text) => {
        const data = new DataTransfer();
        data.setData("text/plain", `${text}\n`);
        element.dispatchEvent(
          new ClipboardEvent("paste", {
            clipboardData: data,
            bubbles: true,
            cancelable: true,
          }),
        );
      }, TEXT[locale].ambiguous);
      await sleep(1200);
      return { ...opened, png: await page.screenshot() };
    },
  },
  {
    name: "execucao-mensagem-motor",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const product = balanceExample(locale);
      const opened = await openExecution(
        browser,
        locale,
        jobWith(product, { ...BALANCE_ROW, k_pesos: "0" }),
      );
      const region = await openSection(opened.page, TEXT[locale].details);
      return { ...opened, png: await crop(opened.page, region) };
    },
  },
  {
    name: "execucao-detalhes-calculo",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const product = balanceExample(locale);
      const opened = await openExecution(
        browser,
        locale,
        jobWith(product, BALANCE_ROW),
      );
      const region = await openSection(opened.page, TEXT[locale].details);
      return { ...opened, png: await crop(opened.page, region) };
    },
  },
  {
    name: "execucao-rastreabilidade",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const product = weighingProduct(locale);
      const inputs = weighingInputs();
      const job = {
        ...jobWithInputs(product, inputs),
        results: officialResults(product, inputs),
      };
      const opened = await openExecution(browser, locale, job);
      const region = await openSection(opened.page, TEXT[locale].trace);
      return { ...opened, png: await crop(opened.page, region) };
    },
  },
];

const CERTIFICATE_PARTIES = {
  "pt-BR": {
    customer: "Metalúrgica Exemplo do Sul Ltda.",
    item: "Tacômetro digital",
    signatoryTitle: "Signatária autorizada",
  },
  en: {
    customer: "Northfield Instruments Inc.",
    item: "Digital tachometer",
    signatoryTitle: "Authorized signatory",
  },
};

function withCoverage(product, coverage) {
  if (coverage.kind === "probability") return { ...product, coverage };
  return {
    ...product,
    coverage,
    formulas: product.formulas.map((formula) =>
      formula.outputKey === "fator_k"
        ? { ...formula, expression: "coverage_factor" }
        : formula,
    ),
  };
}

function frequencyProduct(locale) {
  return tachometerWorksheet(locale);
}

function frequencyRow() {
  const template = templates.TEMPLATE_REGISTRY["frequency-indication"];
  const [scenario] = template.previewScenarios;
  const [row] = scenario.inputs.pontos_rotacao;
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, String(value)]),
  );
}

function steadyFrequencyRow() {
  const row = frequencyRow();
  return { ...row, leitura_2: row.leitura_1, leitura_3: row.leitura_1 };
}

function certificateJob(locale, product, row = frequencyRow()) {
  const party = CERTIFICATE_PARTIES[locale];
  const compiled = compiledOf(product);
  const execution = definition.executeCompiledMethod(
    compiled,
    { inputs: { pontos_rotacao: [row] } },
    { engine },
  );
  if (!execution.ok) throw new Error(JSON.stringify(execution.diagnostics));
  return {
    jobId: "CAL-2026-0418",
    verificationToken: "3f6c2a9e-8b1d-4f7a-9c35-0d2e6b8a1f47",
    organizationId: "org-example",
    unitId: 1,
    performedAt: new Date("2026-12-17T13:00:00Z"),
    approvedAt: new Date("2026-12-18T17:30:00Z"),
    approverName: "Helena Duarte",
    signatory: {
      recordId: 1,
      name: "Helena Duarte",
      title: party.signatoryTitle,
      assetTypeId: null,
      scopeDescription: null,
      authorizedAt: "2026-01-05T12:00:00.000Z",
    },
    lab: {
      name: "Laboratório Exemplo de Calibração",
      cnpj: "48.291.736/0001-55",
      street: "Rua das Balanças",
      number: "120",
      city: "Canoas",
      state: "RS",
      cep: "92010-000",
      accreditationNumber: null,
      accreditationActive: false,
    },
    customer: { name: party.customer, address: null },
    asset: {
      name: party.item,
      serialNumber: "TC-20417",
      tag: "TAC-007",
      model: "RT-900",
      manufacturer: "Rotamet",
    },
    environmentalSnapshot: {
      temperature: "20.6",
      humidity: "48",
      pressure: "1012.4",
      recordedAt: "2026-12-17T13:00:00.000Z",
      recordedBy: "user-tech",
      limits: null,
      withinLimits: true,
      outOfLimitsJustification: null,
    },
    methodSnapshot: {
      methodId: METHOD_ID,
      methodName: product.name,
      methodVersion: 3,
      methodFingerprint: compiled.methodFingerprint,
      certificateContent: { procedureCode: "PC-012", referenceStandards: [] },
      dataFields: product.dataFields,
      formulas: product.formulas,
    },
    standardsSnapshot: [],
    data: { pontos_rotacao: [row] },
    results: { ...execution.outputs, __compiledExecution: execution },
  };
}

async function paddedShot(locator, pad = 24) {
  return sharp(await locator.screenshot())
    .extend({
      top: pad,
      bottom: pad,
      left: pad,
      right: pad,
      background: "#ffffff",
    })
    .png()
    .toBuffer();
}

async function captureCertificates(browser) {
  const { buildCheckedCertificateLayoutData } = await tsImport(
    `${root}packages/jobs-core/src/certificate/layout-data.ts`,
    import.meta.url,
  );
  const documents = await tsImport(
    `${root}packages/documents/src/index.ts`,
    import.meta.url,
  );
  const React = createRequire(here("../../../packages/jobs-core/package.json"))(
    "react",
  );
  globalThis.React = React;
  const { renderToString } = createRequire(
    here("../../../packages/jobs-core/package.json"),
  )("react-dom/server");
  const variants = [
    {
      name: "certificado-abrangencia-probabilidade",
      coverage: {
        kind: "probability",
        probability: "0.9545",
        degreesOfFreedomRule: "truncated",
      },
    },
    {
      name: "certificado-abrangencia-fator",
      coverage: { kind: "factor", factor: "2", probability: "0.9545" },
      row: steadyFrequencyRow(),
    },
  ];
  for (const locale of LOCALES) {
    for (const variant of variants) {
      if (ONLY && !ONLY.has(variant.name)) continue;
      const product = withCoverage(frequencyProduct(locale), variant.coverage);
      const layout = buildCheckedCertificateLayoutData(
        certificateJob(locale, product, variant.row),
        definition.engineCoverageFactorOf(engine),
        {
          contentRules: "current",
          firstIssuance: true,
          accredited: false,
          language: locale,
          verificationUrl:
            "https://verificar.example.com/v/3f6c2a9e-8b1d-4f7a-9c35-0d2e6b8a1f47",
        },
      );
      if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
      console.log(
        `  ${variant.name} (${locale}): ${layout.data.uncertaintyStatement}`,
      );
      const html = renderToString(
        React.createElement(documents.CalibrationCertificateHtml, {
          data: layout.data,
        }),
      );
      const context = await browser.newContext({
        viewport: { width: 900, height: 2400 },
        deviceScaleFactor: SCALE,
        colorScheme: "light",
      });
      const page = await context.newPage();
      await page.setContent(`<!DOCTYPE html>${html}`, { waitUntil: "load" });
      await sleep(300);
      const uncertainty = page
        .locator("section")
        .filter({
          has: page.locator("h2", {
            hasText: /Incerteza de medição|Measurement uncertainty/,
          }),
        })
        .first();
      await save(
        OUT_CERTIFICATES,
        variant.name,
        locale,
        await paddedShot(uncertainty),
      );
      if (variant.coverage.kind === "probability") {
        const provenance = page.locator(".provenance").first();
        await save(
          OUT_CERTIFICATES,
          "certificado-proveniencia",
          locale,
          await paddedShot(provenance),
        );
      }
      await context.close();
    }
  }
}

async function explore(browser, locale, name, open) {
  const { context, page, unmocked } = await open();
  await page.screenshot({
    path: `${args.out}${name}-${locale}.png`,
    fullPage: true,
  });
  console.log(`  explored ${name} (${locale}); unmocked:`, [...unmocked]);
  await context.close();
}

await mkdir(OUT_METHODS, { recursive: true });
await mkdir(OUT_JOBS, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  if (args.part === "all" || args.part === "certificates") {
    await captureCertificates(browser);
  }
  for (const locale of args.part === "certificates" ? [] : LOCALES) {
    console.log(locale);
    if (args.explore) {
      await explore(browser, locale, "builder-weighing", () =>
        openBuilder(browser, locale, weighingProduct(locale)),
      );
      await explore(browser, locale, "execute-weighing", () =>
        openExecution(
          browser,
          locale,
          jobWithInputs(weighingProduct(locale), weighingInputs()),
        ),
      );
      continue;
    }
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      const { context, png, unmocked } = await shot.run(browser, locale);
      if (unmocked.size > 0) console.warn("  unmocked:", [...unmocked]);
      await save(shot.dir, shot.name, locale, png);
      await context.close();
    }
  }
} finally {
  await browser.close();
}
