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
const finance = await tsImport(
  "../../../packages/contracts/src/endpoints/finance.ts",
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
const INTEGRATION_ID = "5d0f6c2e-8a41-4e0b-9f3a-2c7d1b6e4a90";
const ORG_ID = "org-demo";
const CNPJ_BASE = "482917360001";
const COMPANY_CNPJ = CNPJ_BASE + cnpj.computeCnpjCheckDigits(CNPJ_BASE);
const COMPANY = "Laboratório Exemplo de Calibração Ltda";

function schedule(target, mode, frequency, next, last) {
  return {
    target,
    mode,
    frequency,
    status: mode,
    nextScheduledRunAt: next,
    lastScheduledRunAt: last,
  };
}

function targetSummary(target, coverage, scheduleSummary, lastRun) {
  return {
    target,
    lastRunAt: lastRun?.at ?? null,
    lastSuccessfulRunAt: lastRun?.ok ? lastRun.at : null,
    lastStatus: lastRun?.status ?? null,
    lastTrigger: lastRun?.trigger ?? null,
    processedCount: lastRun?.processed ?? 0,
    successCount: lastRun?.success ?? 0,
    errorCount: lastRun?.errors ?? 0,
    blocked: false,
    warnings: [],
    coverage: {
      target,
      localCount: coverage[0],
      linkedCount: coverage[1],
      unlinkedCount: coverage[0] - coverage[1],
    },
    schedule: scheduleSummary,
    lastRunDurationMs: lastRun ? 4200 : null,
    consecutiveFailures: 0,
    lastBlockedAt: null,
    hasActiveRun: false,
  };
}

const REFUSAL = {
  code: "rejected",
  httpStatus: 500,
  providerCode: "SOAP-ENV:Client-102",
  providerMessage: "O preenchimento da tag [cCodCateg] é obrigatório.",
};

const RUNS = [
  {
    id: "run-billing-1",
    integrationId: INTEGRATION_ID,
    organizationId: ORG_ID,
    trigger: "manual",
    target: "billing_document",
    status: "PARTIAL",
    initiatedBy: "user-admin",
    processedCount: 5,
    successCount: 4,
    errorCount: 1,
    summary: { requestedLimit: 50, target: "billing_document" },
    failure: REFUSAL,
    startedAt: at("2026-12-12T14:21:03-03:00"),
    finishedAt: at("2026-12-12T14:21:09-03:00"),
    createdAt: at("2026-12-12T14:21:02-03:00"),
    updatedAt: at("2026-12-12T14:21:09-03:00"),
  },
  {
    id: "run-customer-1",
    integrationId: INTEGRATION_ID,
    organizationId: ORG_ID,
    trigger: "scheduled",
    target: "customer",
    status: "COMPLETED",
    initiatedBy: null,
    processedCount: 3,
    successCount: 3,
    errorCount: 0,
    summary: { requestedLimit: 50, target: "customer" },
    failure: null,
    startedAt: at("2026-12-12T06:00:04-03:00"),
    finishedAt: at("2026-12-12T06:00:07-03:00"),
    createdAt: at("2026-12-12T06:00:03-03:00"),
    updatedAt: at("2026-12-12T06:00:07-03:00"),
  },
  {
    id: "run-catalog-1",
    integrationId: INTEGRATION_ID,
    organizationId: ORG_ID,
    trigger: "scheduled",
    target: "catalog_item",
    status: "COMPLETED",
    initiatedBy: null,
    processedCount: 12,
    successCount: 12,
    errorCount: 0,
    summary: { requestedLimit: 50, target: "catalog_item" },
    failure: null,
    startedAt: at("2026-12-08T06:00:05-03:00"),
    finishedAt: at("2026-12-08T06:00:11-03:00"),
    createdAt: at("2026-12-08T06:00:04-03:00"),
    updatedAt: at("2026-12-08T06:00:11-03:00"),
  },
];

const EVENTS = [
  {
    event: "integration.omie.payment_poll.completed",
    level: "info",
    content: {
      key: "poll_completed",
      provider: "omie",
      poll: "paymentStatusPolling",
      processedCount: 6,
      updatedCount: 2,
      warningCount: 0,
    },
    runId: null,
    at: "2026-12-12T14:30:00-03:00",
  },
  {
    event: "sync.completed",
    level: "warning",
    content: {
      key: "sync_completed",
      target: "billing_document",
      processedCount: 5,
      successCount: 4,
      errorCount: 1,
    },
    runId: "run-billing-1",
    at: "2026-12-12T14:21:09-03:00",
  },
  {
    event: "sync.record_failed",
    level: "error",
    content: {
      key: "sync_record_failed",
      target: "billing_document",
      recordId: "billing_document:61",
      failure: REFUSAL,
    },
    runId: "run-billing-1",
    at: "2026-12-12T14:21:08-03:00",
  },
  {
    event: "integration.omie.customer_auto_synced",
    level: "info",
    content: { key: "customer_sent_before_billing", provider: "omie" },
    runId: null,
    at: "2026-12-12T14:21:04-03:00",
  },
  {
    event: "integration.omie.connected",
    level: "info",
    content: {
      key: "provider_connected",
      provider: "omie",
      companyName: COMPANY,
    },
    runId: null,
    at: "2026-12-01T10:12:00-03:00",
  },
].map((event, index) => ({
  id: 9000 - index,
  integrationId: INTEGRATION_ID,
  organizationId: ORG_ID,
  runId: event.runId,
  level: event.level,
  event: event.event,
  content: event.content,
  createdAt: at(event.at),
}));

function omieIntegration({ billingMode }) {
  const lastValidatedAt = at("2026-12-12T09:12:00-03:00");
  const config = shared.normalizeOmieConnectionConfig({
    appKeyLast4: "4821",
    connectedCompanyName: COMPANY,
    connectedCompanyCnpj: COMPANY_CNPJ,
    defaultCategoryCode: "1.01.02",
    defaultAccountId: "4201357",
    billingMode,
    serviceOrderStage: "50",
    defaultMunicipalServiceCode: "1401",
    defaultLc116Code: "14.01",
    polling: { receivablesLastPolledOn: at("2026-12-12T14:30:00-03:00") },
    schedules: {
      customer: {
        mode: "scheduled",
        frequency: "daily",
        nextScheduledRunAt: at("2026-12-13T06:00:00-03:00"),
        lastScheduledRunAt: at("2026-12-12T06:00:00-03:00"),
      },
      catalog_item: {
        mode: "scheduled",
        frequency: "weekly",
        nextScheduledRunAt: at("2026-12-15T06:00:00-03:00"),
        lastScheduledRunAt: at("2026-12-08T06:00:00-03:00"),
      },
      billing_document: { mode: "manual_only", frequency: "daily" },
    },
  });
  const base = contractFixtures.buildIntegrationSummary();
  return {
    ...base,
    id: INTEGRATION_ID,
    provider: "omie",
    name: "Omie",
    status: "ACTIVE",
    lastValidatedAt,
    lastValidationFailure: null,
    createdAt: at("2026-12-01T10:12:00-03:00"),
    updatedAt: at("2026-12-12T14:30:00-03:00"),
    connection: { id: "conn-omie", credentialType: "bearer", config },
    recentRuns: RUNS,
    recentEvents: EVENTS,
    overview: {
      readiness: {
        setupStatus: "READY",
        readinessStatus: "READY",
        capabilities: shared.getProviderCapabilities("omie"),
        validationRequired: false,
        canSync: true,
        lastValidatedAt,
        dependencyWarnings: [],
      },
      targets: [
        targetSummary(
          "customer",
          [42, 42],
          schedule(
            "customer",
            "scheduled",
            "daily",
            config.schedules.customer.nextScheduledRunAt,
            config.schedules.customer.lastScheduledRunAt,
          ),
          {
            at: RUNS[1].finishedAt,
            ok: true,
            status: "COMPLETED",
            trigger: "scheduled",
            processed: 3,
            success: 3,
          },
        ),
        targetSummary(
          "catalog_item",
          [12, 12],
          schedule(
            "catalog_item",
            "scheduled",
            "weekly",
            config.schedules.catalog_item.nextScheduledRunAt,
            config.schedules.catalog_item.lastScheduledRunAt,
          ),
          {
            at: RUNS[2].finishedAt,
            ok: true,
            status: "COMPLETED",
            trigger: "scheduled",
            processed: 12,
            success: 12,
          },
        ),
        targetSummary(
          "billing_document",
          [57, 56],
          schedule("billing_document", "manual_only", "daily", null, null),
          {
            at: RUNS[0].finishedAt,
            ok: false,
            status: "PARTIAL",
            trigger: "manual",
            processed: 5,
            success: 4,
            errors: 1,
          },
        ),
      ],
      remoteDocuments: base.overview.remoteDocuments,
      syncSummary: {
        lastRunAt: RUNS[0].finishedAt,
        lastSuccessfulRunAt: RUNS[1].finishedAt,
        lastErrorAt: RUNS[0].finishedAt,
        hasRecentFailures: true,
      },
    },
  };
}

const CATEGORIES = {
  domain: "categories",
  items: [
    ["1.01.01", "Venda de produtos"],
    ["1.01.02", "Serviços de calibração"],
    ["1.01.03", "Serviços de manutenção"],
    ["1.01.96", "Outras receitas operacionais"],
  ].map(([code, name]) => ({
    id: code,
    name,
    code,
    active: true,
    metadata: { provider: "omie" },
  })),
  nextCursor: null,
};

const ACCOUNTS = {
  domain: "accounts",
  items: [
    ["4201357", "Conta movimento", "001", "CC"],
    ["4201358", "Conta cobrança", "341", "CC"],
    ["4201360", "Caixinha", null, "CX"],
  ].map(([id, name, code, type]) => ({
    id,
    name,
    code,
    active: true,
    metadata: { provider: "omie", type },
  })),
  nextCursor: null,
};

const RUN_ITEMS = {
  runId: "run-billing-1",
  target: "billing_document",
  data: [61, 60, 59, 58, 57].map((documentId) => {
    const index = documentId - 57;
    const failed = documentId === 61;
    return {
      id: `item-${documentId}`,
      runId: "run-billing-1",
      integrationId: INTEGRATION_ID,
      organizationId: ORG_ID,
      target: "billing_document",
      localEntityId: `billing_document:${documentId}`,
      remoteEntityId: failed ? null : String(7712094850 + index),
      operation: "create",
      status: failed ? "FAILED" : "SUCCEEDED",
      attemptCount: 1,
      lastFailure: failed ? REFUSAL : null,
      requestFingerprint: null,
      metadata: { providerTarget: "billing_document" },
      createdAt: at("2026-12-12T14:21:04-03:00"),
      updatedAt: at(`2026-12-12T14:21:0${4 + index}-03:00`),
    };
  }),
  summary: { returnedCount: 5, statusCounts: { SUCCEEDED: 4, FAILED: 1 } },
};

const DRIFT = {
  data: [
    {
      linkId: "link-omie-812",
      integrationId: INTEGRATION_ID,
      providerLabel: "Omie",
      target: "receivable_installment",
      targetLabel: "Parcela",
      localEntityId: "receivable_installment:812",
      remoteEntityId: "7712094851",
      remoteDisplayId: "cf-bd-58-2",
      driftStatus: "REMOTE_MISSING",
      driftCheckedAt: at("2026-12-12T14:30:00-03:00"),
      driftReason: "Conta a receber não encontrada no Omie",
      lastSyncedAt: at("2026-12-10T14:30:00-03:00"),
    },
  ],
};

const DOCUMENT_ID = 57;
const DOCUMENT = {
  data: {
    id: DOCUMENT_ID,
    publicId: "c7a1e2b4-5f60-4d8e-9a3b-1e2f3a4b5c6d",
    organizationId: ORG_ID,
    customerId: 31,
    customerName: "Usinagem Vale do Sinos Ltda",
    unitId: 1,
    unitName: "Matriz",
    agreementId: null,
    documentNumber: "FAT-2026-0057",
    status: "ISSUED",
    issueDate: at("2026-12-10T00:00:00Z"),
    dueDate: at("2027-01-09T00:00:00Z"),
    currency: "BRL",
    subtotalCents: 186_000,
    discountCents: 0,
    totalCents: 186_000,
    notes: null,
    exportStatus: "NOT_EXPORTED",
    exportedAt: null,
    createdAt: at("2026-12-10T11:02:00-03:00"),
    updatedAt: at("2026-12-10T11:05:00-03:00"),
    voidReason: null,
    items: [
      ["CAL-2026-0141", "Calibração de manômetro analógico", 2, 42_000],
      ["CAL-2026-0142", "Calibração de paquímetro digital", 3, 34_000],
    ].map(([job, description, quantity, unit], index) => ({
      id: 400 + index,
      documentId: DOCUMENT_ID,
      jobId: 141 + index,
      jobDisplayId: job,
      jobCommercialSnapshotId: null,
      snapshotServiceName: description,
      snapshotPriceCents: unit,
      description,
      quantity,
      unitPriceCents: unit,
      totalCents: quantity * unit,
      sortOrder: index,
      taxes: [],
    })),
    taxCents: 0,
    taxTreatment: "none",
    taxJurisdiction: null,
    taxCurrency: null,
    taxCurrencyRate: null,
    taxCurrencyRateSource: null,
    taxCurrencyTaxCents: null,
    sellerCountry: "BR",
    sellerSnapshot: null,
    buyerSnapshot: null,
    legalMentions: [],
    buyerReference: null,
    purchaseOrderReference: null,
    taxSummary: [],
    taxWarnings: [],
    taxCodes: [],
    installments: [1, 2].map((number) => ({
      id: 810 + number,
      documentId: DOCUMENT_ID,
      installmentNumber: number,
      status: "OPEN",
      dueDate: at(`2027-0${number}-09T00:00:00Z`),
      amountCents: 93_000,
      currency: "BRL",
      paidAt: null,
      paymentMethod: null,
      paymentReference: null,
    })),
    receipts: [],
    audit: [],
  },
};

const responses = {
  list: (state) =>
    contracts.integrationEndpoints.list.response.parse({
      data: state === "none" ? [] : [omieIntegration({ billingMode: state })],
      units: [],
    }),
  categories:
    contracts.integrationEndpoints.listOmieCatalog.response.parse(CATEGORIES),
  accounts:
    contracts.integrationEndpoints.listOmieCatalog.response.parse(ACCOUNTS),
  runItems:
    contracts.integrationEndpoints.listRunItems.response.parse(RUN_ITEMS),
  drift: contracts.integrationEndpoints.listDrift.response.parse(DRIFT),
  document: finance.financeEndpoints.getDocument.response.parse(DOCUMENT),
};
for (const state of ["none", "receivable", "service_order"]) {
  responses.list(state);
}
console.log("fixtures match the contracts");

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

const INTEGRATIONS = "/dashboard/settings/integrations";
const LIST = /^\/api\/integrations$/;
const CATALOG = (name) =>
  new RegExp(`^/api/integrations/[^/]+/omie/catalog/${name}$`);
const RUN_ITEMS_PATH = /^\/api\/integrations\/[^/]+\/runs\/[^/]+\/items$/;
const DRIFT_PATH = /^\/api\/integrations\/drift$/;
const DOCUMENT_PATH = new RegExp(`^/api/finance/documents/${DOCUMENT_ID}$`);

const CONTA_AZUL_APP_PATH = /^\/api\/integrations\/conta-azul\/app$/;
const CONTA_AZUL_REDIRECT_URI =
  "https://lims.seulaboratorio.com.br/api/integrations/conta-azul/oauth/callback";
const contaAzulApp = (registered) =>
  contracts.integrationEndpoints.getContaAzulApp.response.parse({
    source: registered ? "organization" : null,
    clientId: registered ? "4mh1k2v0demo9client" : null,
    clientSecretLast4: registered ? "q7Zk" : null,
    redirectUri: CONTA_AZUL_REDIRECT_URI,
    updatedAt: registered ? at("2026-12-10T09:30:00-03:00") : null,
  });

const connectedFixtures = (billingMode) => [
  [LIST, responses.list(billingMode)],
  [CATALOG("categories"), responses.categories],
  [CATALOG("accounts"), responses.accounts],
  [RUN_ITEMS_PATH, responses.runItems],
  [DRIFT_PATH, responses.drift],
];

function omieCard(page, text) {
  return page.locator("section.rounded-xl.border", { hasText: text }).first();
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

async function openTab(page, name) {
  await page.getByRole("tab", { name }).click();
  await page.waitForTimeout(400);
}

const contaAzulCard = (page) =>
  page.locator("section.rounded-xl.border", { hasText: "Conta Azul" }).first();

const SHOTS = [
  {
    name: "conta-azul-cadastrar",
    file: "conta-azul-cadastrar-aplicativo",
    locales: ["pt-BR"],
    url: INTEGRATIONS,
    fixtures: [
      [LIST, responses.list("none")],
      [CONTA_AZUL_APP_PATH, contaAzulApp(false)],
    ],
    region: async (page) => {
      const card = contaAzulCard(page);
      await card.getByText(/Antes de conectar/).waitFor();
      return card;
    },
  },
  {
    name: "conta-azul-cadastrado",
    file: "conta-azul-aplicativo-cadastrado",
    locales: ["pt-BR"],
    url: INTEGRATIONS,
    fixtures: [
      [LIST, responses.list("none")],
      [CONTA_AZUL_APP_PATH, contaAzulApp(true)],
    ],
    region: async (page) => {
      const card = contaAzulCard(page);
      await card.getByText(/Secret terminado em/).waitFor();
      return card;
    },
  },
  {
    name: "not-connected",
    url: INTEGRATIONS,
    fixtures: [[LIST, responses.list("none")]],
    region: async (page) => {
      const card = omieCard(page, /Conectar Omie|Connect Omie/);
      await card.waitFor();
      return card;
    },
  },
  {
    name: "connect",
    url: INTEGRATIONS,
    fixtures: [[LIST, responses.list("none")]],
    region: async (page) => {
      const card = omieCard(page, /Conectar Omie|Connect Omie/);
      await card.waitFor();
      await card.getByLabel("App key").fill("2950471836521");
      await card
        .getByLabel("App secret")
        .fill("f3a9c1d27b8e4065a1c9d3e7b2f40a6c");
      await page.locator("h1").first().click();
      return card;
    },
  },
  {
    name: "connected",
    url: INTEGRATIONS,
    fixtures: connectedFixtures("receivable"),
    region: async (page) => {
      const card = omieCard(page, COMPANY);
      await card.waitFor();
      return card;
    },
  },
  {
    name: "defaults",
    url: INTEGRATIONS,
    fixtures: connectedFixtures("receivable"),
    region: async (page) => {
      const card = omieCard(page, COMPANY);
      await openTab(page, /^(Padrões|Defaults)$/);
      await card.getByText("Serviços de calibração").first().waitFor();
      return card;
    },
  },
  {
    name: "defaults-os",
    url: INTEGRATIONS,
    fixtures: connectedFixtures("service_order"),
    region: async (page) => {
      const card = omieCard(page, COMPANY);
      await openTab(page, /^(Padrões|Defaults)$/);
      await card.getByText("Serviços de calibração").first().waitFor();
      return card;
    },
  },
  {
    name: "sync",
    url: INTEGRATIONS,
    fixtures: connectedFixtures("receivable"),
    region: async (page) => {
      const card = omieCard(page, COMPANY);
      await openTab(page, /^(Sincronização|Sync)$/);
      return card;
    },
  },
  {
    name: "activity",
    url: INTEGRATIONS,
    fixtures: connectedFixtures("receivable"),
    region: async (page) => {
      const card = omieCard(page, COMPANY);
      await openTab(page, /^(Atividade|Activity)$/);
      await card
        .getByRole("button", { name: /^(Itens|Items)$/ })
        .first()
        .click();
      await card.getByText("SOAP-ENV:Client-102").first().waitFor();
      return card;
    },
  },
  {
    name: "drift",
    url: `${INTEGRATIONS}/drift`,
    fixtures: [[DRIFT_PATH, responses.drift]],
    region: async (page) => {
      const row = page.locator("[data-testid='drift-row']").first();
      await row.waitFor();
      return union(page.locator("main h1").first(), row);
    },
  },
  {
    name: "send-to-erp",
    url: `/dashboard/finance/documents/${DOCUMENT_ID}`,
    fixtures: [[DOCUMENT_PATH, responses.document]],
    region: async (page) => {
      const button = page
        .getByRole("button", { name: /^(Enviar ao ERP|Send to ERP)$/ })
        .first();
      await button.waitFor();
      return union(
        page.locator("h1", { hasText: "FAT-2026-0057" }).first(),
        button,
        page
          .locator("main")
          .getByText(/^(Recebido|Received)$/)
          .first()
          .locator("xpath=ancestor::*[contains(@class,'rounded')][1]"),
      );
    },
  },
  {
    name: "send-to-erp-confirm",
    url: `/dashboard/finance/documents/${DOCUMENT_ID}`,
    fixtures: [[DOCUMENT_PATH, responses.document]],
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Enviar ao ERP|Send to ERP)$/ })
        .first()
        .click();
      const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
      await dialog.first().waitFor();
      await page.waitForTimeout(400);
      return dialog.first();
    },
    pad: 24,
  },
];

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, {
    locale,
    storageState,
    fixtures: shot.fixtures,
  });
  const page = await context.newPage();
  await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-omie-${shot.name}.png`);
    await page.screenshot({ path });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  await page.waitForLoadState("networkidle");
  await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = shot.pad ?? 16;
  const scrollY = await page.evaluate(() => window.scrollY);
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y + scrollY - pad),
    width: Math.min(WIDTH, rect.width + pad * 2),
    height: rect.height + pad * 2,
  };
  const png = await page.screenshot({ clip, fullPage: true });
  const suffix = locale === "en" ? ".en" : "";
  const file = `${OUT}${shot.file ?? `omie-${shot.name}`}${suffix}.webp`;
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
      if (shot.locales && !shot.locales.includes(locale)) continue;
      await capture(browser, storageState, locale, shot);
    }
  }
} finally {
  await browser.close();
}
