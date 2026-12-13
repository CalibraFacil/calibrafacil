// Captures the screenshots of the laboratory currency setting
// (<name>.webp for pt-BR, <name>.en.webp for English, next to the page that
// shows each one) from the real lab app.
//
// What it captures, in each language, light theme, 1440 px wide, 2x:
//
//   plataforma/moeda-select    Settings → Organization → Currency, the select open
//   plataforma/moeda-cad       the same section with CAD picked: the sample amount
//                              and the warning that Conta Azul takes reais only
//   plataforma/moeda-confirm   the "Change the currency to …?" confirmation
//   plataforma/moeda-input     a new service's price field with the lab's CA$
//   financeiro/moeda-documento a billing document in CAD (header and totals)
//   integracoes/omie-moeda     the Omie card's Activity: a CAD billing document
//                              refused (erp_currency_unsupported) next to the
//                              documents in reais that went
//
// The lab currency, the billing document and the Omie integration are answered
// with fixtures: fictitious data shaped by the contracts (packages/contracts),
// every fixture parsed with its endpoint's response schema before the browser
// starts. The refusal text is the one the API writes on the failed item
// (`erpCurrencyRefusal`, packages/shared/src/currency.ts). Everything else
// (session, permissions, the app shell, the service form) is the real dev stack.
//
// Requirements: this branch's dev stack (`pnpm dev:isolated`, which prints the
// web port) on a database with its schema and the dev lab
// (`packages/db` db:bootstrap + scripts/seed-dev-lab.ts), Mailpit on :8025 for
// the sign-in code, Chromium (CHROMIUM, default /usr/bin/chromium). Playwright
// is loaded from apps/web, sharp from apps/docs' Next.js, tsx (for the
// contract schemas) from the workspace root.
//
//   node apps/docs/scripts/capture-currency.mjs --web http://localhost:5283
//
//   --locale pt-BR|en|all   which page's shots (default all)
//   --only moeda-select,... a subset of the shots
//
// It only reads. The dev database may be shared with other sessions, so every
// request that is not a GET is aborted, except the sign-in calls
// (/api/auth/...); nothing is created, changed or deleted. Picking a currency
// and opening the confirmation happen in the page only; the confirmation is
// never accepted.
/* oxlint-disable no-await-in-loop -- one shot at a time: the dev stack and its
   database are shared, and the captures must not race each other. */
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

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-12T15:00:00-03:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Fixtures, parsed with the endpoints' response schemas.
// ---------------------------------------------------------------------------

const finance = await tsImport(
  "../../../packages/contracts/src/endpoints/finance.ts",
  import.meta.url,
);
const integrations = await tsImport(
  "../../../packages/contracts/src/endpoints/integrations.ts",
  import.meta.url,
);
const integrationFixtures = await tsImport(
  "../../../packages/contracts/src/endpoints/integrations.fixtures.ts",
  import.meta.url,
);
const sharedIntegrations = await tsImport(
  "../../../packages/shared/src/integrations.ts",
  import.meta.url,
);
const currency = await tsImport(
  "../../../packages/shared/src/currency.ts",
  import.meta.url,
);

const at = (iso) => new Date(iso).toISOString();
const ORG_ID = "org-demo";

const labCurrency = (code) =>
  finance.financeEndpoints.getLabCurrency.response.parse({
    currency: code,
    erpSupported: currency.isErpSupportedCurrency(code),
  });

const DOCUMENT_ID = 64;
const DOCUMENT = {
  data: {
    id: DOCUMENT_ID,
    publicId: "9b2f4c1e-7d3a-4e8b-a5c6-0f1e2d3c4b5a",
    organizationId: ORG_ID,
    customerId: 48,
    customerName: "Précision Mont-Royal inc.",
    unitId: 1,
    unitName: "Matriz",
    agreementId: null,
    documentNumber: "FAT-2026-0064",
    status: "ISSUED",
    issueDate: at("2026-12-11T00:00:00Z"),
    dueDate: at("2027-01-10T00:00:00Z"),
    currency: "CAD",
    subtotalCents: 127_500,
    discountCents: 0,
    totalCents: 127_500,
    notes: null,
    exportStatus: "NOT_EXPORTED",
    exportedAt: null,
    createdAt: at("2026-12-11T10:02:00-03:00"),
    updatedAt: at("2026-12-11T10:05:00-03:00"),
    voidReason: null,
    items: [
      ["CAL-2026-0151", "Calibração de balança 30 kg", 1, 52_500],
      ["CAL-2026-0152", "Calibração de manômetro digital", 3, 25_000],
    ].map(([job, description, quantity, unit], index) => ({
      id: 500 + index,
      documentId: DOCUMENT_ID,
      jobId: 151 + index,
      jobDisplayId: job,
      jobCommercialSnapshotId: null,
      snapshotServiceName: description,
      snapshotPriceCents: unit,
      description,
      quantity,
      unitPriceCents: unit,
      totalCents: quantity * unit,
      sortOrder: index,
    })),
    installments: [
      {
        id: 901,
        documentId: DOCUMENT_ID,
        installmentNumber: 1,
        status: "OPEN",
        dueDate: at("2027-01-10T00:00:00Z"),
        amountCents: 127_500,
        currency: "CAD",
        paidAt: null,
        paymentMethod: null,
        paymentReference: null,
      },
    ],
    receipts: [],
    audit: [],
  },
};

// The Omie integration of a laboratory that billed in reais and now bills in
// CAD: the run sent the documents in reais and refused the one in CAD.
const INTEGRATION_ID = "5d0f6c2e-8a41-4e0b-9f3a-2c7d1b6e4a90";
const REFUSAL = currency.erpCurrencyRefusal("O Omie", "CAD");
const RUN = {
  id: "run-billing-cad",
  integrationId: INTEGRATION_ID,
  organizationId: ORG_ID,
  trigger: "manual",
  target: "billing_document",
  status: "PARTIAL",
  initiatedBy: "user-admin",
  processedCount: 3,
  successCount: 2,
  errorCount: 1,
  summary: { requestedLimit: 50, target: "billing_document" },
  errorSummary: REFUSAL,
  startedAt: at("2026-12-12T14:21:03-03:00"),
  finishedAt: at("2026-12-12T14:21:07-03:00"),
  createdAt: at("2026-12-12T14:21:02-03:00"),
  updatedAt: at("2026-12-12T14:21:07-03:00"),
};

function omieIntegration() {
  const config = sharedIntegrations.normalizeOmieConnectionConfig({
    appKeyLast4: "4821",
    connectedCompanyName: "Laboratório Exemplo de Calibração Ltda",
    connectedCompanyCnpj: "48291736000105",
    defaultCategoryCode: "1.01.02",
    defaultAccountId: "4201357",
    billingMode: "receivable",
  });
  const base = integrationFixtures.buildIntegrationSummary();
  return {
    ...base,
    id: INTEGRATION_ID,
    provider: "omie",
    name: "Omie",
    status: "ACTIVE",
    lastValidatedAt: at("2026-12-12T09:12:00-03:00"),
    lastValidationError: null,
    createdAt: at("2026-12-01T10:12:00-03:00"),
    updatedAt: at("2026-12-12T14:30:00-03:00"),
    connection: { id: "conn-omie", credentialType: "bearer", config },
    recentRuns: [RUN],
    recentEvents: [],
  };
}

const RUN_ITEMS = {
  runId: RUN.id,
  target: "billing_document",
  data: [64, 63, 62].map((documentId, index) => {
    const refused = documentId === 64;
    return {
      id: `item-${documentId}`,
      runId: RUN.id,
      integrationId: INTEGRATION_ID,
      organizationId: ORG_ID,
      target: "billing_document",
      localEntityId: `billing_document:${documentId}`,
      remoteEntityId: refused ? null : String(7712094860 + index),
      operation: "create",
      status: refused ? "FAILED" : "SUCCEEDED",
      attemptCount: 1,
      lastErrorCode: refused ? "erp_currency_unsupported" : null,
      lastErrorMessage: refused ? REFUSAL : null,
      requestFingerprint: null,
      metadata: { providerTarget: "billing_document" },
      createdAt: at("2026-12-12T14:21:04-03:00"),
      updatedAt: at(`2026-12-12T14:21:0${7 - index}-03:00`),
    };
  }),
  summary: { returnedCount: 3, statusCounts: { SUCCEEDED: 2, FAILED: 1 } },
};

const responses = {
  brl: labCurrency("BRL"),
  cad: labCurrency("CAD"),
  document: finance.financeEndpoints.getDocument.response.parse(DOCUMENT),
  integrations: integrations.integrationEndpoints.list.response.parse({
    data: [omieIntegration()],
  }),
  runItems:
    integrations.integrationEndpoints.listRunItems.response.parse(RUN_ITEMS),
};
console.log("fixtures match the contracts");

// ---------------------------------------------------------------------------
// The browser
// ---------------------------------------------------------------------------

/** The newest Mailpit message to `to` received after `since`. */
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

/** Only GETs reach the dev stack (and the sign-in calls); a shot's GETs get its fixtures. */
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

async function newContext(
  browser,
  { locale, storageState, fixtures, height = HEIGHT },
) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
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

/** Signs in to the lab app with the e-mailed code; returns the storage state. */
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

// ---------------------------------------------------------------------------
// The shots
// ---------------------------------------------------------------------------

const CURRENCY_PATH = /^\/api\/finance\/currency$/;
const DOCUMENT_PATH = new RegExp(`^/api/finance/documents/${DOCUMENT_ID}$`);
const INTEGRATIONS_PATH = /^\/api\/integrations$/;
const RUN_ITEMS_PATH = /^\/api\/integrations\/[^/]+\/runs\/[^/]+\/items$/;
const CURRENCY_LABEL = /^(Moeda do laboratório|Laboratory currency)$/;

/** The region that holds every one of `locators` (page coordinates). */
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

/** The currency section of Settings → Organization, scrolled into view. */
async function currencySection(page) {
  const section = page.locator("#moeda");
  await section.waitFor();
  await section.scrollIntoViewIfNeeded();
  await page
    .getByRole("combobox", { name: CURRENCY_LABEL })
    .filter({ hasText: /\(BRL\)/ })
    .waitFor();
  return section;
}

/** Opens the select and picks CAD (in the page only: nothing is saved). */
async function pickCad(page) {
  await page.getByRole("combobox", { name: CURRENCY_LABEL }).click();
  await page.getByRole("option", { name: /\(CAD\)/ }).click();
  await page.waitForTimeout(300);
}

const SETTINGS = "/dashboard/settings/organization";

const SHOTS = [
  {
    name: "moeda-select",
    dir: "plataforma",
    url: SETTINGS,
    fixtures: [[CURRENCY_PATH, responses.brl]],
    region: async (page) => {
      const section = await currencySection(page);
      await page.getByRole("combobox", { name: CURRENCY_LABEL }).click();
      const list = page.getByRole("listbox").first();
      await list.waitFor();
      await page.waitForTimeout(300);
      return union(section, list);
    },
    // The popup stays open: no scrolling after it opened. The list shows
    // about six currencies and scrolls to the rest, as in the app.
    keepScroll: true,
  },
  {
    name: "moeda-cad",
    dir: "plataforma",
    url: SETTINGS,
    fixtures: [[CURRENCY_PATH, responses.brl]],
    region: async (page) => {
      const section = await currencySection(page);
      await pickCad(page);
      await section.getByText(/CA\$/).first().waitFor();
      return section;
    },
  },
  {
    name: "moeda-confirm",
    dir: "plataforma",
    url: SETTINGS,
    fixtures: [[CURRENCY_PATH, responses.brl]],
    region: async (page) => {
      await currencySection(page);
      await pickCad(page);
      await page
        .getByRole("button", { name: /^(Salvar moeda|Save currency)$/ })
        .click();
      const dialog = page.getByRole("alertdialog").first();
      await dialog.waitFor();
      await page.waitForTimeout(400);
      return dialog;
    },
    pad: 24,
    keepScroll: true,
  },
  {
    name: "moeda-input",
    dir: "plataforma",
    url: "/dashboard/services/new",
    fixtures: [[CURRENCY_PATH, responses.cad]],
    region: async (page) => {
      const price = page.locator("#price");
      await price.waitFor();
      // The addon follows the lab currency once it loads.
      await page.getByText("CA$", { exact: true }).first().waitFor();
      await price.fill(
        (await page.evaluate(() => localStorage.getItem("locale"))) === "en"
          ? "1250.00"
          : "1250,00",
      );
      await page.locator("h1").first().click();
      return price.locator(
        "xpath=ancestor::fieldset[@data-slot='form-section'][1]",
      );
    },
  },
  {
    name: "moeda-documento",
    dir: "financeiro",
    url: `/dashboard/finance/documents/${DOCUMENT_ID}`,
    fixtures: [
      [DOCUMENT_PATH, responses.document],
      [CURRENCY_PATH, responses.cad],
    ],
    region: async (page) => {
      await page.locator("h1", { hasText: "FAT-2026-0064" }).first().waitFor();
      await page.getByText(/CA\$/).first().waitFor();
      // The header and the whole totals strip (Total, Received, Open).
      const tile = (label) =>
        page
          .locator("main")
          .getByText(label)
          .first()
          .locator("xpath=ancestor::*[contains(@class,'rounded')][1]");
      return union(
        page.locator("h1", { hasText: "FAT-2026-0064" }).first(),
        tile(/^(Recebido|Received)$/),
        tile(/^(Em aberto|Open)$/),
      );
    },
  },
  {
    name: "omie-moeda",
    dir: "integracoes",
    url: "/dashboard/settings/integrations",
    fixtures: [
      [INTEGRATIONS_PATH, responses.integrations],
      [RUN_ITEMS_PATH, responses.runItems],
      [CURRENCY_PATH, responses.cad],
    ],
    region: async (page) => {
      const card = page
        .locator("section.rounded-xl.border", {
          hasText: "Laboratório Exemplo de Calibração Ltda",
        })
        .first();
      await card.waitFor();
      await page.getByRole("tab", { name: /^(Atividade|Activity)$/ }).click();
      await page.waitForTimeout(400);
      await card
        .getByRole("button", { name: /^(Itens|Items)$/ })
        .first()
        .click();
      await card.getByText("erp_currency_unsupported").first().waitFor();
      return card;
    },
  },
];

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, {
    locale,
    storageState,
    fixtures: shot.fixtures,
    height: shot.height,
  });
  const page = await context.newPage();
  await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-currency-${shot.name}.png`);
    await page.screenshot({ path });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  await page.waitForLoadState("networkidle");
  if (!shot.keepScroll) await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = shot.pad ?? 16;
  // An open popup or a dialog closes when a full-page screenshot resizes the
  // viewport, and a dialog is fixed to it: those shots clip the viewport as it
  // is. The others may be taller than the viewport: capture the full page.
  const png = shot.keepScroll
    ? await page.screenshot({
        clip: {
          x: Math.max(0, rect.x - pad),
          y: Math.max(0, rect.y - pad),
          width: Math.min(WIDTH, rect.width + pad * 2),
          height: Math.min(
            (shot.height ?? HEIGHT) - Math.max(0, rect.y - pad),
            rect.height + pad * 2,
          ),
        },
      })
    : await page.screenshot({
        clip: {
          x: Math.max(0, rect.x - pad),
          y: Math.max(
            0,
            rect.y + (await page.evaluate(() => window.scrollY)) - pad,
          ),
          width: Math.min(WIDTH, rect.width + pad * 2),
          height: rect.height + pad * 2,
        },
        fullPage: true,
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
