/* oxlint-disable no-await-in-loop */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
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
    review: { type: "string" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
for (const locale of LOCALES) {
  if (locale !== "pt-BR" && locale !== "en") {
    throw new Error(`--locale must be pt-BR, en or all, not ${locale}`);
  }
}
const DOCS = here("../content/docs/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const REVIEW_WIDTHS = [1440, 390];

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-14T15:00:00-03:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const profileContract = await tsImport(
  "../../../packages/contracts/src/endpoints/organization-profile.ts",
  import.meta.url,
);
const unitContract = await tsImport(
  "../../../packages/contracts/src/endpoints/units.ts",
  import.meta.url,
);
const finance = await tsImport(
  "../../../packages/contracts/src/endpoints/finance.ts",
  import.meta.url,
);
const country = await tsImport(
  "../../../packages/shared/src/country/index.ts",
  import.meta.url,
);

function identifier(id, scheme, raw, isPrimary) {
  const check = country.checkIdentifier(scheme, raw);
  return {
    id,
    scheme,
    value: check.value,
    display: check.display || check.value,
    issuingCountry: check.issuingCountry,
    isPrimary,
    validationState: check.state,
  };
}

const LABS = {
  BR: {
    organization: {
      country: "BR",
      countryConfirmed: true,
      enabledModules: [],
      timeZone: "America/Sao_Paulo",
    },
    profile: {
      country: "BR",
      countryConfirmed: true,
      countryLocked: false,
      enabledModules: [],
      currency: "BRL",
      timeZone: "America/Sao_Paulo",
      cnpj: "11222333000181",
      street: "Rua das Indústrias",
      number: "1200",
      complement: "Galpão 3",
      neighbourhood: "Distrito Industrial",
      city: "Campinas",
      state: "SP",
      cep: "13054-750",
      postalCode: "13054-750",
      subdivision: "BR-SP",
      locality: "Distrito Industrial",
      cityCode: "3509502",
      unitDetail: null,
      identifiers: [identifier(1, "BR_CNPJ", "11222333000181", true)],
    },
    currency: "BRL",
  },
  FR: {
    organization: {
      name: "Laboratoire Exemple SAS",
      country: "FR",
      countryConfirmed: true,
      enabledModules: [],
      timeZone: "Europe/Paris",
    },
    profile: {
      country: "FR",
      countryConfirmed: true,
      countryLocked: false,
      enabledModules: [],
      currency: "EUR",
      timeZone: "Europe/Paris",
      cnpj: null,
      street: "12 rue des Acacias",
      number: null,
      complement: "Bâtiment B",
      neighbourhood: null,
      city: "Lyon",
      state: null,
      cep: "69003",
      postalCode: "69003",
      subdivision: null,
      locality: null,
      cityCode: null,
      unitDetail: null,
      phone: "+33 4 72 00 00 00",
      email: "contact@labo-exemple.fr",
      website: "https://labo-exemple.fr",
      permissionariaAuthorizationNumber: null,
      permissionariaAuthorizationState: null,
      identifiers: [
        identifier(1, "FR_SIREN", "732829320", true),
        identifier(2, "EU_VAT", "FR44732829320", false),
        identifier(3, "FR_RCS", "RCS Lyon 732 829 320", false),
      ],
    },
    currency: "EUR",
  },
  FR_LOCKED: {},
  CA_INFERRED: {
    organization: {
      country: "CA",
      countryConfirmed: false,
      enabledModules: [],
      timeZone: "America/Toronto",
    },
    profile: {
      country: "CA",
      countryConfirmed: false,
      countryLocked: false,
      enabledModules: [],
      currency: "CAD",
      timeZone: "America/Toronto",
      identifiers: [],
    },
    currency: "CAD",
  },
  NEW: {
    organization: {
      country: null,
      countryConfirmed: false,
      enabledModules: [],
      timeZone: "America/Sao_Paulo",
    },
    profile: {
      country: null,
      countryConfirmed: false,
      countryLocked: false,
      enabledModules: [],
      cnpj: null,
      identifiers: [],
    },
    currency: "BRL",
  },
};
LABS.FR_LOCKED = {
  ...LABS.FR,
  profile: { ...LABS.FR.profile, countryLocked: true },
};
LABS.FR_STATES = {
  ...LABS.FR,
  profile: {
    ...LABS.FR.profile,
    identifiers: [
      identifier(1, "FR_SIREN", "732829320", true),
      identifier(2, "EU_VAT", "FR45732829320", false),
      identifier(3, "FR_RCS", "RCS Lyon 732 829 320", false),
    ],
  },
};

const labCurrency = (code) =>
  finance.financeEndpoints.getLabCurrency.response.parse({
    currency: code,
    erpSupported: code === "BRL",
  });

function withOrganization(lab) {
  return (body) => {
    const patch = (entry) =>
      entry && typeof entry === "object"
        ? { ...entry, ...lab.organization }
        : entry;
    return Array.isArray(body) ? body.map(patch) : patch(body);
  };
}

function withProfile(lab) {
  return (body) =>
    profileContract.organizationProfileEndpoints.get.response.parse({
      ...body,
      ...lab.profile,
    });
}

function withUnits(lab) {
  return (body) =>
    unitContract.unitEndpoints.listAdminUnits.response.parse({
      ...body,
      data: body.data.map((unit, index) =>
        index === 0 && lab.organization.country === "FR"
          ? {
              ...unit,
              name: "Lyon",
              legalName: null,
              cnpj: null,
              country: null,
              identifiers: [identifier(10, "FR_SIRET", "73282932000074", true)],
            }
          : unit,
      ),
    });
}

const AUTH_ORGANIZATION =
  /^\/api\/auth\/lab\/organization\/(get-full-organization|list)$/;
const PROFILE = /^\/api\/organization\/profile$/;
const CURRENCY = /^\/api\/finance\/currency$/;
const ADMIN_UNITS = /^\/api\/units\/admin\/units$/;

function labFixtures(lab) {
  return [
    [AUTH_ORGANIZATION, withOrganization(lab)],
    [PROFILE, withProfile(lab)],
    [CURRENCY, () => labCurrency(lab.currency)],
    [ADMIN_UNITS, withUnits(lab)],
  ];
}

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
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/")) {
      const fixture = fixtures.find(([pattern]) => pattern.test(url.pathname));
      if (fixture) {
        const response = await route.fetch();
        const body = response.ok() ? await response.json() : null;
        return route.fulfill({ response, json: fixture[1](body) });
      }
    }
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    if (url.pathname.includes("/api/auth/")) return route.continue();
    console.warn(`  aborted ${request.method()} ${request.url()}`);
    return route.abort();
  });
}

async function newContext(
  browser,
  {
    locale,
    storageState,
    fixtures,
    width = WIDTH,
    height = HEIGHT,
    scale = SCALE,
  },
) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "Europe/Paris",
    reducedMotion: "reduce",
    storageState,
  });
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
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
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

const english = (page) =>
  page.evaluate(() => localStorage.getItem("locale") === "en");

async function pickCountry(page, search, code) {
  const input = page.getByTestId("country-select").first();
  await input.click();
  await input.fill(search);
  await page.getByTestId(`country-option-${code}`).click();
  await sleep(300);
}

function settingsSection(page, id) {
  return page.locator(`#${id}`).first();
}

function identitySection(page) {
  return settingsSection(page, "dados-fiscais");
}

function addressSection(page) {
  return settingsSection(page, "endereco");
}

const SETTINGS_NAV =
  'nav[aria-label="Configurações"], nav[aria-label="Settings"]';

const SHOTS = [
  {
    name: "pais-onboarding",
    review: "onboarding-country-FR",
    dir: "plataforma",
    url: "/onboarding/organization",
    lab: LABS.NEW,
    region: async (page) => {
      await page.getByTestId("onboarding-country-search").fill("Fran");
      await page.getByTestId("onboarding-country-option-FR").click();
      const defaults = page.getByTestId("onboarding-regional-defaults");
      await defaults.getByText("EUR").first().waitFor();
      await sleep(400);
      return page.locator("main").first();
    },
  },
  {
    name: "pais-e-regiao",
    review: "settings-organization-FR",
    dir: "plataforma",
    url: "/dashboard/settings/organization",
    lab: LABS.FR,
    region: async (page) => {
      const section = settingsSection(page, "pais-e-regiao");
      await section.waitFor();
      await page.getByTestId("region-hidden-modules").waitFor();
      return section;
    },
  },
  {
    name: "pais-bloqueado",
    dir: "plataforma",
    url: "/dashboard/settings/organization",
    lab: LABS.FR_LOCKED,
    region: async (page) => {
      const section = settingsSection(page, "pais-e-regiao");
      await section.waitFor();
      await section
        .getByText(/(só muda pelo suporte|only be changed through support)/)
        .first()
        .waitFor();
      return section;
    },
  },
  {
    name: "identidade-fr",
    dir: "plataforma",
    url: "/dashboard/settings/organization",
    lab: LABS.FR,
    region: async (page) => {
      const section = identitySection(page);
      await section.getByTestId("identifier-row").first().waitFor();
      return section;
    },
  },
  {
    name: "endereco-fr",
    dir: "plataforma",
    url: "/dashboard/settings/organization",
    lab: LABS.FR,
    region: async (page) => {
      const address = addressSection(page);
      await address.getByTestId("address-fields").waitFor();
      return address;
    },
  },
  {
    name: "identificadores-estados",
    review: "identifiers-states",
    dir: "plataforma",
    url: "/dashboard/settings/organization",
    lab: LABS.FR_STATES,
    region: async (page) => {
      const section = identitySection(page);
      await section.getByTestId("identifier-row").first().waitFor();
      const vat = section
        .locator('[data-testid="identifier-row"][data-scheme="EU_VAT"] input')
        .first();
      await vat.fill("FR45732829320");
      await page.getByRole("heading", { level: 1 }).first().click();
      await sleep(300);
      return section.getByTestId("identifiers-list").first();
    },
  },
  {
    name: "identificador-bloqueia",
    dir: "plataforma",
    url: "/dashboard/clients/new",
    lab: LABS.FR,
    region: async (page) => {
      await pickCountry(page, (await english(page)) ? "Germ" : "Alem", "DE");
      const list = page.getByTestId("identifiers-list").first();
      const vat = list.locator('[data-scheme="EU_VAT"] input').first();
      await vat.fill("DE136695977");
      await list.getByTestId("identifier-add").click();
      await page.getByTestId("identifier-add-DE_STNR").click();
      await list.locator('[data-scheme="DE_STNR"] input').first().fill("12345");
      await list.getByTestId("identifier-add").click();
      await page.getByTestId("identifier-add-DE_HR").click();
      await list
        .locator('[data-scheme="DE_HR"] input')
        .first()
        .fill("HRB 45678");
      await page.getByRole("heading", { level: 1 }).first().click();
      await sleep(300);
      return list;
    },
    pad: 8,
  },
  {
    name: "identificadores-nao-guarde",
    dir: "plataforma",
    url: "/dashboard/settings/organization",
    lab: LABS.FR,
    region: async (page) => {
      const section = identitySection(page);
      await section.getByTestId("identifier-add").click();
      const menu = page.getByRole("menu").first();
      await menu.waitFor();
      await sleep(400);
      return union(section.getByTestId("identifier-add"), menu);
    },
    pad: 6,
    keepScroll: true,
  },
  {
    name: "endereco-br",
    review: "settings-organization-BR",
    dir: "plataforma",
    url: "/dashboard/settings/organization",
    lab: LABS.BR,
    region: async (page) => {
      const address = addressSection(page);
      await address.getByTestId("address-fields").waitFor();
      return address;
    },
  },
  {
    name: "modulos",
    review: "settings-modules-FR",
    dir: "plataforma",
    url: "/dashboard/settings/modules",
    lab: LABS.FR,
    region: async (page) => {
      const section = settingsSection(page, "modulos");
      await section.waitFor();
      await page.getByTestId("module-switch-nfse").waitFor();
      return section;
    },
  },
  {
    name: "pais-confirmacao",
    review: "country-confirmation",
    dir: "plataforma",
    url: "/dashboard",
    lab: LABS.CA_INFERRED,
    region: async (page) => {
      const dialog = page.getByTestId("country-confirmation");
      await dialog.waitFor();
      await sleep(400);
      return dialog;
    },
    pad: 24,
    keepScroll: true,
  },
  {
    name: "unidade-identidade",
    review: "unit-identity",
    dir: "plataforma",
    url: "/dashboard/settings/units",
    lab: LABS.FR,
    region: async (page) => {
      const button = page.locator('[data-testid^="unit-identity-"]').first();
      await button.waitFor();
      await button.click();
      const dialog = page.getByRole("dialog").first();
      await dialog.getByTestId("identifier-row").first().waitFor();
      await sleep(400);
      return dialog;
    },
    pad: 24,
    keepScroll: true,
  },
  {
    name: "navegacao-fr",
    height: 1300,
    review: "navigation-FR",
    dir: "plataforma",
    url: "/dashboard/settings",
    lab: LABS.FR,
    region: async (page) => {
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      const nav = page.locator(SETTINGS_NAV).last();
      if (!(await nav.isVisible())) return page.locator("main").first();
      await nav.getByRole("link", { name: /^(Módulos|Modules)$/ }).waitFor();
      await sleep(400);
      return nav;
    },
  },
  {
    name: "cliente-br",
    height: 2000,
    review: "customer-form-BR",
    dir: "cadastros",
    url: "/dashboard/clients/new",
    lab: LABS.BR,
    region: async (page) => {
      const form = page.locator("form").first();
      await page.getByTestId("country-select").first().waitFor();
      await page.getByTestId("address-fields").first().waitFor();
      return form;
    },
  },
  {
    name: "cliente-de",
    height: 2000,
    review: "customer-form-DE",
    dir: "cadastros",
    url: "/dashboard/clients/new",
    lab: LABS.FR,
    region: async (page) => {
      await pickCountry(page, (await english(page)) ? "Germ" : "Alem", "DE");
      await page
        .locator("form")
        .first()
        .getByRole("textbox")
        .first()
        .fill("Muster Messtechnik GmbH");
      await page
        .locator('[data-scheme="EU_VAT"] input')
        .first()
        .fill("DE136695976");
      const fields = page.getByTestId("address-fields").first();
      await fields.getByLabel(/^(Rua|Street)$/).fill("Industriestraße");
      await fields.getByLabel(/^(Número|Number)$/).fill("5");
      await fields.getByLabel("PLZ", { exact: true }).fill("38116");
      await fields.getByLabel(/^(Cidade|City)$/).fill("Braunschweig");
      await page.getByRole("heading", { level: 1 }).first().click();
      await sleep(300);
      return page.locator("form").first();
    },
  },
  {
    name: "cliente-us",
    height: 2000,
    review: "customer-form-US",
    dir: "cadastros",
    url: "/dashboard/clients/new",
    lab: LABS.FR,
    region: async (page) => {
      await pickCountry(
        page,
        (await english(page)) ? "United" : "Estados",
        "US",
      );
      await page
        .locator("form")
        .first()
        .getByRole("textbox")
        .first()
        .fill("Example Instruments LLC");
      await page
        .locator('[data-scheme="US_EIN"] input')
        .first()
        .fill("12-3456789");
      const fields = page.getByTestId("address-fields").first();
      await fields
        .getByLabel(/^(Endereço \(linha 1\)|Address line 1)$/)
        .fill("1234 Main St");
      await fields.getByLabel(/^(Cidade|City)$/).fill("Springfield");
      await fields.getByLabel(/^(Estado|State)$/).selectOption("US-IL");
      await fields.getByLabel("ZIP Code", { exact: true }).fill("62701-1234");
      await page.getByRole("heading", { level: 1 }).first().click();
      await sleep(300);
      return page.locator("form").first();
    },
  },
];

async function shoot(page, region, { pad, keepScroll, width, height }) {
  if (!keepScroll) await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error("no region");
  if (keepScroll) {
    return page.screenshot({
      clip: {
        x: Math.max(0, rect.x - pad),
        y: Math.max(0, rect.y - pad),
        width: Math.min(width, rect.width + pad * 2),
        height: Math.min(
          height - Math.max(0, rect.y - pad),
          rect.height + pad * 2,
        ),
      },
    });
  }
  return page.screenshot({
    clip: {
      x: Math.max(0, rect.x - pad),
      y: Math.max(
        0,
        rect.y + (await page.evaluate(() => window.scrollY)) - pad,
      ),
      width: Math.min(width, rect.width + pad * 2),
      height: rect.height + pad * 2,
    },
    fullPage: true,
  });
}

async function openOnce(browser, storageState, locale, shot, width, scale) {
  const context = await newContext(browser, {
    locale,
    storageState,
    fixtures: labFixtures(shot.lab),
    width,
    height: shot.height ?? HEIGHT,
    scale,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    console.warn(`  page error: ${error.message}`),
  );
  await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-countries-${shot.name}-${width}.png`);
    await page.screenshot({ path, fullPage: true });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    await context.close();
    throw error;
  });
  await page.waitForLoadState("networkidle");
  return { context, page, region };
}

async function open(browser, storageState, locale, shot, width, scale) {
  try {
    return await openOnce(browser, storageState, locale, shot, width, scale);
  } catch {
    console.warn(`  retrying ${shot.name}`);
    return openOnce(browser, storageState, locale, shot, width, scale);
  }
}

async function capture(browser, storageState, locale, shot) {
  const { context, page, region } = await open(
    browser,
    storageState,
    locale,
    shot,
    WIDTH,
    SCALE,
  );
  const png = await shoot(page, region, {
    pad: shot.pad ?? 16,
    keepScroll: shot.keepScroll,
    width: WIDTH,
    height: shot.height ?? HEIGHT,
  });
  const suffix = locale === "en" ? ".en" : "";
  const file = join(DOCS, shot.dir, `${shot.name}${suffix}.webp`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
  await context.close();
}

async function review(browser, storageState, locale, shot) {
  for (const width of REVIEW_WIDTHS) {
    const { context, page } = await open(
      browser,
      storageState,
      locale,
      shot,
      width,
      1,
    );
    await page.waitForTimeout(400);
    const file = join(args.review, `${shot.review}-${locale}-${width}.png`);
    await mkdir(dirname(file), { recursive: true });
    await page.screenshot({ path: file, fullPage: true });
    console.log(`  ${file}`);
    await context.close();
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  const storageState = await labSession(browser);
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      if (args.review) {
        if (shot.review) await review(browser, storageState, locale, shot);
      } else {
        await capture(browser, storageState, locale, shot);
      }
    }
  }
} finally {
  await browser.close();
}
