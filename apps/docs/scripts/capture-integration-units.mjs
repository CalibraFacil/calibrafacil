/* oxlint-disable no-await-in-loop */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(here("../../web/package.json"));
const { chromium } = require("@playwright/test");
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
    mailpit: { type: "string", default: "http://localhost:8025" },
    only: { type: "string" },
    out: { type: "string" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
for (const locale of LOCALES) {
  if (locale !== "pt-BR" && locale !== "en") {
    throw new Error(`--locale must be pt-BR, en or all, not ${locale}`);
  }
}
const OUT = args.out
  ? args.out.replace(/\/?$/, "/")
  : here("../content/docs/integracoes/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-12T15:00:00-03:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const contracts = await tsImport(
  "../../../packages/contracts/src/endpoints/integrations.ts",
  import.meta.url,
);
const contractFixtures = await tsImport(
  "../../../packages/contracts/src/endpoints/integrations.fixtures.ts",
  import.meta.url,
);
const shared = await tsImport(
  "../../../packages/shared/src/integrations.ts",
  import.meta.url,
);
const cnpj = await tsImport(
  "../../../packages/shared/src/cnpj.ts",
  import.meta.url,
);

const at = (iso) => new Date(iso).toISOString();
const withDigits = (base) => base + cnpj.computeCnpjCheckDigits(base);
const MATRIZ = {
  unitId: 1,
  unitName: "Matriz Campinas",
  cnpj: withDigits("482917360001"),
};
const FILIAL = {
  unitId: 2,
  unitName: "Filial Curitiba",
  cnpj: withDigits("530184260001"),
};
const UNITS = [MATRIZ, FILIAL];
const COMPANY = "Laboratório Exemplo de Calibração Ltda";

function omieIntegration({ id, unitId, billingMode }) {
  const unit = UNITS.find((candidate) => candidate.unitId === unitId) ?? null;
  const covered = unit ? [unit] : UNITS;
  const config = shared.normalizeOmieConnectionConfig({
    appKeyLast4: "4821",
    connectedCompanyName: COMPANY,
    connectedCompanyCnpj: MATRIZ.cnpj,
    defaultCategoryCode: "1.01.02",
    defaultAccountId: "4201357",
    billingMode,
  });
  const checked = covered.map((entry) => ({
    unitId: entry.unitId,
    unitName: entry.unitName,
    cnpj: entry.cnpj,
    matches: entry.cnpj === MATRIZ.cnpj,
  }));
  const base = contractFixtures.buildIntegrationSummary();
  return {
    ...base,
    id,
    provider: "omie",
    name: "Omie",
    status: "ACTIVE",
    unitId,
    unitName: unit?.unitName ?? null,
    companyCheck: {
      status: checked.every((entry) => entry.matches) ? "match" : "mismatch",
      accountCnpj: MATRIZ.cnpj,
      units: checked,
    },
    createdAt: at("2026-12-01T10:12:00-03:00"),
    updatedAt: at("2026-12-12T14:30:00-03:00"),
    connection: { id: `conn-${id}`, credentialType: "bearer", config },
    recentRuns: [],
    recentEvents: [],
  };
}

function coverage(integrations) {
  return UNITS.map((unit) => {
    const serving =
      integrations.find((entry) => entry.unitId === unit.unitId) ??
      integrations.find((entry) => entry.unitId === null) ??
      null;
    return {
      unitId: unit.unitId,
      unitName: unit.unitName,
      cnpj: unit.cnpj,
      integrationId: serving?.id ?? null,
      integrationName: serving?.name ?? null,
      provider: serving?.provider ?? null,
      scope: serving ? (serving.unitId === null ? "all_units" : "unit") : null,
      nfseIssuedByErp: serving
        ? serving.connection.config.billingMode === "service_order"
        : false,
    };
  });
}

function listOf(integrations) {
  return contracts.integrationEndpoints.list.response.parse({
    data: integrations,
    units: coverage(integrations),
  });
}

const PER_UNIT = listOf([
  omieIntegration({
    id: "omie-matriz",
    unitId: MATRIZ.unitId,
    billingMode: "service_order",
  }),
]);
const ALL_UNITS_MISMATCH = listOf([
  omieIntegration({
    id: "omie-todas",
    unitId: null,
    billingMode: "receivable",
  }),
]);
console.log("fixtures match the contracts");

const CATALOG = /^\/api\/integrations\/[^/]+\/omie\/catalog\/[a-z-]+$/;
const EMPTY_CATALOG =
  contracts.integrationEndpoints.listOmieCatalog.response.parse({
    domain: "categories",
    items: [],
    nextCursor: null,
  });
const CONTA_AZUL_APP_PATH = /^\/api\/integrations\/conta-azul\/app$/;
const CONTA_AZUL_APP =
  contracts.integrationEndpoints.getContaAzulApp.response.parse({
    source: "organization",
    clientId: "4mh1k2v0demo9client",
    clientSecretLast4: "q7Zk",
    redirectUri:
      "https://lims.seulaboratorio.com.br/api/integrations/conta-azul/oauth/callback",
    updatedAt: at("2026-12-10T09:30:00-03:00"),
  });
const LIST = /^\/api\/integrations$/;
const fixturesFor = (list) => [
  [LIST, list],
  [CATALOG, EMPTY_CATALOG],
  [CONTA_AZUL_APP_PATH, CONTA_AZUL_APP],
];

async function waitForMail(to, since) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const response = await fetch(
      `${args.mailpit}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}&limit=5`,
    );
    const { messages = [] } = await response.json();
    const fresh = messages.find((message) => new Date(message.Created) > since);
    if (fresh) {
      const full = await fetch(`${args.mailpit}/api/v1/message/${fresh.ID}`);
      return full.json();
    }
    await sleep(500);
  }
  throw new Error(`no e-mail to ${to} arrived`);
}

async function guard(context, fixtures = []) {
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/")) {
      const fixture = fixtures.find(([pattern]) => pattern.test(url.pathname));
      if (fixture) return route.fulfill({ json: fixture[1] });
    }
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    if (url.pathname.includes("/api/auth/")) return route.continue();
    console.warn(`  aborted ${request.method()} ${request.url()}`);
    return route.abort();
  });
}

async function newContext(browser, { locale, storageState, fixtures }) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  context.setDefaultNavigationTimeout(180_000);
  context.setDefaultTimeout(90_000);
  await guard(context, fixtures);
  await context.clock.setFixedTime(CLOCK);
  await context.addInitScript((appLocale) => {
    try {
      window.localStorage.setItem("locale", appLocale);
      window.localStorage.setItem("theme", "light");
    } catch {}
  }, locale);
  return context;
}

async function labSession(browser) {
  const context = await newContext(browser, { locale: "pt-BR" });
  const page = await context.newPage();
  await page.goto(`${args.web}/sign-in`, { waitUntil: "networkidle" });
  const since = new Date(Date.now() - 1000);
  await page.locator("#email").fill(LAB_EMAIL);
  await page.locator("#email").press("Enter");
  const mail = await waitForMail(LAB_EMAIL, since);
  const code = mail.Text.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error("no 6-digit code in the sign-in e-mail");
  const otp = page.locator("input[autocomplete='one-time-code']").first();
  await otp.waitFor();
  await otp.click();
  await page.keyboard.type(code);
  await page.waitForURL(/\/dashboard/, { timeout: 120_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

function union(...locators) {
  return {
    async boundingBox() {
      const boxes = await Promise.all(
        locators.map((locator) => locator.boundingBox()),
      );
      if (boxes.some((rect) => !rect)) return null;
      const left = Math.min(...boxes.map((rect) => rect.x));
      const top = Math.min(...boxes.map((rect) => rect.y));
      const right = Math.max(...boxes.map((rect) => rect.x + rect.width));
      const bottom = Math.max(...boxes.map((rect) => rect.y + rect.height));
      return { x: left, y: top, width: right - left, height: bottom - top };
    },
    scrollIntoViewIfNeeded: () => locators[0].scrollIntoViewIfNeeded(),
  };
}

const INTEGRATIONS = "/dashboard/settings/integrations";
const card = (page, text) =>
  page.locator("section.rounded-xl.border", { hasText: text }).first();

async function omieHeaderAndScope(page) {
  const omie = card(page, COMPANY);
  await omie.waitFor();
  const scope = omie
    .locator("div.border-t", { hasText: /Unidade|Unit/ })
    .first();
  await scope.waitFor();
  return union(omie.locator("> div").first(), scope);
}

const SHOTS = [
  {
    name: "por-unidade",
    fixtures: fixturesFor(PER_UNIT),
    region: async (page) => {
      const section = card(page, /Cada unidade envia|Each unit sends/);
      await section.waitFor();
      return section;
    },
  },
  {
    name: "integracao-unidade",
    fixtures: fixturesFor(PER_UNIT),
    region: omieHeaderAndScope,
  },
  {
    name: "cnpj-divergente",
    fixtures: fixturesFor(ALL_UNITS_MISMATCH),
    region: omieHeaderAndScope,
  },
  {
    name: "outra-conta",
    fixtures: fixturesFor(PER_UNIT),
    region: async (page) => {
      const section = card(
        page,
        /Conta de ERP para outra unidade|ERP account for another unit/,
      );
      await section.waitFor();
      await section.locator("button").first().click();
      const omie = section
        .locator("section.rounded-xl.border", { hasText: /Omie/ })
        .first();
      await omie.waitFor();
      await omie.getByRole("combobox").first().click();
      await page.getByRole("option", { name: FILIAL.unitName }).first().click();
      await page.waitForTimeout(300);
      await page.locator("h1").first().click();
      return omie;
    },
  },
];

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, {
    locale,
    storageState,
    fixtures: shot.fixtures,
  });
  const page = await context.newPage();
  await page.goto(`${args.web}${INTEGRATIONS}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-integration-units-${shot.name}.png`);
    await page.screenshot({ path, fullPage: true });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  await page.waitForLoadState("networkidle");
  await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = 16;
  const scrollY = await page.evaluate(() => window.scrollY);
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y + scrollY - pad),
    width: Math.min(WIDTH, rect.width + pad * 2),
    height: rect.height + pad * 2,
  };
  const png = await page.screenshot({ clip, fullPage: true });
  const suffix = locale === "en" ? ".en" : "";
  const file = `${OUT}unidades-${shot.name}${suffix}.webp`;
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
  await context.close();
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  const storageState = await labSession(browser);
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      await capture(browser, storageState, locale, shot);
    }
  }
} finally {
  await browser.close();
}
