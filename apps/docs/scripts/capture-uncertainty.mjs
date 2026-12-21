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

function frequencyBefore() {
  const product = templates.TEMPLATE_REGISTRY["frequency-indication"];
  const definitionOf = product.productDefinition;
  const formulas = definitionOf.formulas
    .filter(
      (formula) =>
        formula.outputKey !== "var_repetibilidade" &&
        formula.outputKey !== "var_combinada",
    )
    .map((formula) => {
      if (formula.outputKey === "u_combinada") {
        return {
          ...formula,
          expression:
            "sqrt(u_repetibilidade ^ 2 + u_resolucao ^ 2 + u_referencia ^ 2 + u_deriva_padrao ^ 2 + u_resolucao_referencia ^ 2)",
        };
      }
      if (formula.outputKey === "veff") {
        return {
          ...formula,
          expression:
            "if_zero(u_repetibilidade, 1000000000, (u_combinada ^ 4) / ((u_repetibilidade ^ 4) / 2))",
        };
      }
      if (formula.outputKey === "fator_k") {
        return {
          ...formula,
          expression:
            "if_zero(u_repetibilidade, 2, student_t_inverse_2t(0.0455, veff))",
        };
      }
      return formula;
    });
  return {
    ...definitionOf,
    name: product.defaultName,
    formulas,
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

function baseRoutes() {
  return [
    [/\/api\/auth\/lab\/get-session$/, () => session()],
    [/\/api\/auth\/lab\/organization\/list$/, () => [LAB]],
    [/\/api\/auth\/lab\/organization\/get-full-organization$/, () => LAB],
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

async function newContext(browser, locale, routes) {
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
  const unmocked = await mockApi(context, [...baseRoutes(), ...routes]);
  return { context, unmocked };
}

function jobWith(product, row) {
  return fixtures.buildExecutableJobDetail({
    status: "IN_PROGRESS",
    methodSnapshot: {
      ...fixtures.buildSimpleMethodSnapshot(),
      methodName: product.name,
      compiledMethod: compiledOf(product),
      dataFields: product.dataFields,
      formulas: product.formulas,
    },
    data: { [product.dataFields[0].key]: [row] },
    standardsSnapshot: [],
    performedAt: "2026-12-17T13:00:00.000Z",
  });
}

function weighingRow() {
  const template = templates.TEMPLATE_REGISTRY["weighing-instrument"];
  const [scenario] = template.previewScenarios;
  const [row] = scenario.inputs.pontos_pesagem;
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key, String(value)]),
  );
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

const WEIGHING_EN = {
  carga_nominal: "Nominal load of the point",
  m_ref: "Conventional mass of the weights (m_ref)",
  indicacao: "Indication in the error test (I)",
  incerteza_padrao: "Expanded uncertainty of the weights (U)",
  k_referencia: "Coverage factor k of the weights' certificate",
  resolucao: "Resolution / scale interval (d)",
  rep_1: "Repeatability, reading 1",
  rep_2: "Repeatability, reading 2",
  rep_3: "Repeatability, reading 3",
  rep_4: "Repeatability, reading 4",
  rep_5: "Repeatability, reading 5",
  excentricidade_max: "Largest eccentricity difference (|ΔI_ecc|max)",
  carga_excentricidade: "Eccentricity test load (L_ecc)",
  u_empuxo: "Air buoyancy uncertainty (u(δm_B))",
  u_deriva: "Drift uncertainty of the weights (u(δm_D))",
  pontos_pesagem: "Weighing calibration points",
  media_repetibilidade: "Mean of the repeatability test",
  erro: "Indication error (E)",
  desvio_padrao: "Experimental standard deviation (repeatability)",
  u_repetibilidade: "Repeatability uncertainty (Type A)",
  var_res_zero: "Rounding variance at zero",
  u_res_zero: "Rounding uncertainty at zero",
  var_res_carga: "Rounding variance at load",
  u_res_carga: "Rounding uncertainty at load",
  var_excentricidade: "Eccentricity variance",
  u_excentricidade: "Eccentricity uncertainty",
  u_referencia: "Uncertainty of the reference weights",
  var_repetibilidade: "Repeatability variance (Type A)",
  var_combinada: "Combined variance",
  u_combinada: "Combined standard uncertainty",
  veff: "Effective degrees of freedom (Welch–Satterthwaite)",
  fator_k: "Coverage factor (k)",
  u_expandida: "Expanded uncertainty (U)",
};

function weighingProduct(locale) {
  const template = templates.TEMPLATE_REGISTRY["weighing-instrument"];
  const product = template.productDefinition;
  if (locale !== "en") return { ...product, name: template.defaultName };
  const label = (key, fallback) => WEIGHING_EN[key] ?? fallback;
  return {
    ...product,
    name: "Non-automatic weighing instrument: indication error",
    dataFields: product.dataFields.map((field) => ({
      ...field,
      label: label(field.key, field.label),
      columns: field.columns?.map((item) => ({
        ...item,
        label: label(item.key, item.label),
      })),
    })),
    formulas: product.formulas.map((formula) => ({
      ...formula,
      label: label(formula.outputKey, formula.label),
    })),
  };
}

function officialResults(product, row) {
  const compiled = compiledOf(product);
  const key = product.dataFields[0].key;
  const execution = definition.executeCompiledMethod(
    compiled,
    { inputs: { [key]: [row] } },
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
    indication: /^Indication in the error test/,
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
        weighingProduct(locale),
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
    name: "execucao-resultados",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const product = weighingProduct(locale);
      const opened = await openExecution(
        browser,
        locale,
        jobWith(product, weighingRow()),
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
    name: "execucao-numero-ambiguo",
    dir: OUT_JOBS,
    async run(browser, locale) {
      const product = weighingProduct(locale);
      const opened = await openExecution(
        browser,
        locale,
        jobWith(product, weighingRow()),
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
      const row = weighingRow();
      const job = {
        ...jobWith(product, row),
        results: officialResults(product, row),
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
  const template = templates.TEMPLATE_REGISTRY["frequency-indication"];
  return {
    ...template.productDefinition,
    name:
      locale === "en" ? "Tachometer: indication error" : template.defaultName,
  };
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
      accreditedScope: false,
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
      coverage: { kind: "probability", probability: "0.9545" },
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
          jobWith(weighingProduct(locale), weighingRow()),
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
