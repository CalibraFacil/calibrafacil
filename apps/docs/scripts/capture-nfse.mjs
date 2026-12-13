// Captures the screenshots of the NFS-e guide
// (content/docs/financeiro/nfse-<shot>.webp for pt-BR, nfse-<shot>.en.webp for
// English) from the real lab app.
//
// What it captures, in each language, light theme, 1440 px wide, 2x:
//
//   configuracoes   Settings → NFS-e: fiscal identity, certificate, environment
//   codigos         the fiscal codes of the services, one without codes
//   emitir          "Emitir NFS-e" on a billing document: the two questions
//   conferir        the review of a draft: the whole declaration
//   documento       the NFS-e section with an authorised note
//   cancelar        the cancellation dialog
//
// No certificate, no fiscal data and no call to the national system are
// involved. The NFS-e GETs (the settings, the service codes, the notes of the
// document, the issue check) and the one billing document are answered with
// fixtures: a fictitious laboratory and customer, shaped by the contracts
// (packages/contracts), and every fixture is parsed with its endpoint's
// response schema before the browser starts, so the screens show what the real
// API would send for that state. Everything else (session, permissions, the
// app shell) is the real dev stack.
//
// Requirements: the dev stack with the demo seed (`pnpm services:up`, then
// `pnpm dev:isolated`, which prints the web port), Mailpit on :8025 for the
// sign-in code, Chromium (CHROMIUM, default /usr/bin/chromium). Playwright is
// loaded from apps/web, sharp from apps/docs' Next.js, tsx (for the contract
// schemas) from the workspace root.
//
//   node apps/docs/scripts/capture-nfse.mjs --web http://localhost:5473
//
//   --locale pt-BR|en|all     which page's shots (default all)
//   --only emitir,conferir    a subset of the shots
//   --out <dir>               where to write (default content/docs/financeiro)
//
// It only reads. The dev database may be shared with other sessions, so every
// request that is not a GET is aborted, except the sign-in calls
// (/api/auth/...); nothing is created, changed or deleted.
/* oxlint-disable no-await-in-loop -- one shot at a time: the dev stack and its
   database are shared, and the captures must not race each other. */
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
  : here("../content/docs/financeiro/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
// Every timestamp of the fixtures is a little before this, in the lab's zone.
const CLOCK = new Date("2026-12-12T15:00:00-03:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Fixtures, parsed with the endpoints' response schemas.
// ---------------------------------------------------------------------------

const contracts = await tsImport(
  "../../../packages/contracts/src/endpoints/nfse.ts",
  import.meta.url,
);
const finance = await tsImport(
  "../../../packages/contracts/src/endpoints/finance.ts",
  import.meta.url,
);
const cnpj = await tsImport(
  "../../../packages/shared/src/cnpj.ts",
  import.meta.url,
);

const at = (iso) => new Date(iso).toISOString();
const ORG_ID = "org-demo";
// Fictitious CNPJs: made-up bases with their valid check digits.
const withCheckDigits = (base) => base + cnpj.computeCnpjCheckDigits(base);
const LAB_CNPJ = withCheckDigits("482917360001");
const CUSTOMER_CNPJ = withCheckDigits("305518420001");
const LAB = "Laboratório Exemplo de Calibração Ltda";
const CUSTOMER = "Usinagem Vale do Sinos Ltda";
const UNIT = { unitId: 1, unitName: "Matriz" };

const SETTINGS = {
  unit: UNIT,
  emitter: {
    source: "organization",
    cnpj: LAB_CNPJ,
    legalName: LAB,
    city: "Novo Hamburgo",
    state: "RS",
  },
  profile: {
    municipalRegistration: "48291",
    municipalityCode: "4313409",
    simplesOption: "me_epp",
    simplesTaxRegime: "all_inside_simples",
    specialTaxRegime: "none",
    signingCertificateId: 3,
    environment: "restricted_production",
    productionEnabledAt: null,
    dpsSeries: 1,
    nextDpsNumber: 42,
    approximateTaxBps: 600,
    fallbackServiceId: 11,
    updatedAt: at("2026-12-09T10:12:00-03:00"),
  },
  certificates: [
    {
      id: 3,
      name: "e-CNPJ A1 do laboratório",
      subjectCn: `${LAB.toUpperCase()}:${LAB_CNPJ}`,
      subjectCpfCnpj: LAB_CNPJ,
      validUntil: at("2027-08-14T23:59:59-03:00"),
      eligible: true,
      refusalCode: null,
      refusalMessage: null,
    },
    {
      id: 4,
      name: "e-CPF do signatário",
      subjectCn: "MARINA ALVES DUARTE:52998224725",
      subjectCpfCnpj: "52998224725",
      validUntil: at("2027-03-02T23:59:59-03:00"),
      eligible: false,
      refusalCode: "certificate_is_ecpf",
      refusalMessage:
        "Este é um e-CPF, o certificado de uma pessoa. A NFS-e do laboratório é emitida com o e-CNPJ da empresa.",
    },
  ],
  blockers: [],
};

const fiscalCode = (nationalTaxCode, lc116Item, extra = {}) => ({
  nationalTaxCode,
  lc116Item,
  municipalTaxCode: null,
  nbsCode: null,
  issRateBps: null,
  issRetention: "not_retained",
  updatedAt: at("2026-12-09T10:20:00-03:00"),
  ...extra,
});

const SERVICE_CODES = {
  unit: UNIT,
  data: [
    {
      serviceId: 11,
      serviceName: "Calibração de manômetro analógico",
      isActive: true,
      code: fiscalCode("140101", "14.01"),
    },
    {
      serviceId: 12,
      serviceName: "Calibração de paquímetro digital",
      isActive: true,
      code: fiscalCode("140101", "14.01", { nbsCode: "120012000" }),
    },
    {
      serviceId: 13,
      serviceName: "Calibração de balança analítica",
      isActive: true,
      code: fiscalCode("140101", "14.01", {
        issRetention: "retained_by_customer",
        issRateBps: 200,
      }),
    },
    {
      serviceId: 14,
      serviceName: "Ajuste e manutenção de balança",
      isActive: true,
      code: null,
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
    customerName: CUSTOMER,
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
    })),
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

const SERVICE_DESCRIPTION =
  "2 x Calibração de manômetro analógico; 3 x Calibração de paquímetro digital; Ref. documento FAT-2026-0057";

const DRAFT = {
  environment: "restricted_production",
  competenceDate: "2026-12-10",
  servicePlace: "provider",
  provider: {
    cnpj: LAB_CNPJ,
    legalName: LAB,
    municipalityCode: "4313409",
    municipalityName: "Novo Hamburgo/RS",
    municipalRegistration: "48291",
    simplesOption: "me_epp",
    simplesTaxRegime: "all_inside_simples",
    specialTaxRegime: "none",
    phone: null,
    email: null,
  },
  customer: {
    taxId: CUSTOMER_CNPJ,
    name: CUSTOMER,
    address: {
      municipalityCode: "4318705",
      municipalityName: "São Leopoldo/RS",
      cep: "93010-000",
      street: "Rua Independência",
      number: "1840",
      complement: null,
      neighbourhood: "Centro",
    },
    email: null,
  },
  service: {
    placeMunicipalityCode: "4313409",
    placeMunicipalityName: "Novo Hamburgo/RS",
    nationalTaxCode: "140101",
    municipalTaxCode: null,
    nbsCode: null,
    description: SERVICE_DESCRIPTION,
  },
  amounts: { serviceCents: 186_000, unconditionalDiscountCents: 0 },
  iss: { retention: "not_retained", rateBps: null },
  approximateTaxBps: 600,
};

function note(overrides) {
  return {
    id: 21,
    publicId: "0d4c9a7e-3b18-4c55-8f0a-6b2e91d7c340",
    billingDocumentId: DOCUMENT_ID,
    source: "issued",
    status: "DRAFT",
    environment: "restricted_production",
    accessKey: null,
    nfseNumber: null,
    dpsSeries: null,
    dpsNumber: null,
    issuedAt: null,
    competenceDate: at("2026-12-10T00:00:00Z"),
    nationalTaxCode: "140101",
    description: SERVICE_DESCRIPTION,
    serviceAmountCents: 186_000,
    netAmountCents: 186_000,
    customerTaxId: CUSTOMER_CNPJ,
    customerName: CUSTOMER,
    hasXml: false,
    hasPdf: false,
    verifiedAt: null,
    rejections: [],
    cancelReason: null,
    canceledAt: null,
    consultUrl: null,
    lines: [
      { billingDocumentItemId: 400, amountCents: 84_000 },
      { billingDocumentItemId: 401, amountCents: 102_000 },
    ],
    draft: DRAFT,
    sendAttempts: 0,
    lastError: null,
    createdAt: at("2026-12-12T14:40:00-03:00"),
    ...overrides,
  };
}

// An access key of the right shape for the fictitious laboratory: municipality
// (7), environment (1), registration type (1), CNPJ (14), note number (13),
// year and month (4), DPS series (5), random (4), check digit (1).
const ACCESS_KEY = `431340922${LAB_CNPJ}0000000000041261200001K7Q24`;

const AUTHORIZED = note({
  status: "AUTHORIZED",
  environment: "production",
  accessKey: ACCESS_KEY,
  nfseNumber: "41",
  dpsSeries: 1,
  dpsNumber: 41,
  issuedAt: at("2026-12-12T14:42:10-03:00"),
  hasXml: true,
  hasPdf: true,
  verifiedAt: at("2026-12-12T14:42:10-03:00"),
  consultUrl: `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${ACCESS_KEY}`,
  draft: null,
  sendAttempts: 1,
});

const responses = {
  settings: contracts.nfseEndpoints.getSettings.response.parse(SETTINGS),
  serviceCodes:
    contracts.nfseEndpoints.listServiceCodes.response.parse(SERVICE_CODES),
  document: finance.financeEndpoints.getDocument.response.parse(DOCUMENT),
  notes: (rows) =>
    contracts.nfseEndpoints.listDocuments.response.parse({ data: rows }),
  issueCheck: contracts.nfseEndpoints.checkIssue.response.parse({
    canIssue: true,
    environment: "restricted_production",
    noteCount: 1,
    blockers: [],
  }),
};
// Parse each list state now: a fixture the contract refuses stops here.
for (const rows of [[], [note({})], [AUTHORIZED]]) responses.notes(rows);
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

/**
 * Only GETs reach the dev stack (and the sign-in calls); the integrations
 * GETs of a shot get its fixtures.
 */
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

const SETTINGS_URL = "/dashboard/settings/nfse";
const DOCUMENT_URL = `/dashboard/finance/documents/${DOCUMENT_ID}`;
const SETTINGS_PATH = /^\/api\/finance\/nfse\/settings$/;
const SERVICE_CODES_PATH = /^\/api\/finance\/nfse\/service-codes$/;
const NOTES_PATH = /^\/api\/finance\/nfse\/documents$/;
const ISSUE_CHECK_PATH = /^\/api\/finance\/nfse\/documents\/issue-check$/;
const DOCUMENT_PATH = new RegExp(`^/api/finance/documents/${DOCUMENT_ID}$`);

const settingsFixtures = [
  [SETTINGS_PATH, responses.settings],
  [SERVICE_CODES_PATH, responses.serviceCodes],
];
const documentFixtures = (rows) => [
  [DOCUMENT_PATH, responses.document],
  // The more specific path first: the list pattern does not match it, but the
  // order keeps that true if the paths change.
  [ISSUE_CHECK_PATH, responses.issueCheck],
  [NOTES_PATH, responses.notes(rows)],
];

/** The settings page is one long form. */
const SETTINGS_HEIGHT = 2600;

/** The innermost element of the page's content that holds both locators. */
function innermost(page, first, second) {
  return page
    .locator("main *")
    .filter({ has: first })
    .filter({ has: second })
    .last();
}

/** The NFS-e section of the billing document page. */
function nfseSection(page) {
  return page.locator("section[aria-labelledby='doc-nfse']").first();
}

/** The dialog that is open. */
async function openDialog(page) {
  const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await dialog.first().waitFor();
  await page.waitForTimeout(400);
  return dialog.first();
}

const SHOTS = [
  {
    name: "configuracoes",
    url: SETTINGS_URL,
    fixtures: settingsFixtures,
    // Taller than the form, so the sticky save bar sits below it and not
    // over a field.
    height: SETTINGS_HEIGHT,
    region: async (page) => {
      const first = page.getByText(
        /^(Identificação fiscal|Tax identification)$/,
      );
      const last = page.getByText(/^(Próximo número da DPS|Next DPS number)$/);
      await first.first().waitFor();
      await last.first().waitFor();
      return innermost(page, first, last);
    },
  },
  {
    name: "codigos",
    url: SETTINGS_URL,
    fixtures: settingsFixtures,
    height: SETTINGS_HEIGHT,
    region: async (page) => {
      const title = page.getByText(
        /^(Códigos fiscais dos serviços|Tax codes of the services)$/,
      );
      const last = page.getByText("Ajuste e manutenção de balança");
      await title.first().waitFor();
      await last.first().waitFor();
      return innermost(page, title, last);
    },
  },
  {
    name: "emitir",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([]),
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Emitir NFS-e|Issue NFS-e)$/ })
        .first()
        .click();
      const dialog = await openDialog(page);
      await page
        .getByRole("radio", { name: /^(No laboratório|At the laboratory)$/ })
        .click();
      await dialog.locator("input[type='date']").fill("2026-12-10");
      await page.waitForTimeout(200);
      return dialog;
    },
    pad: 24,
  },
  {
    name: "conferir",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([note({})]),
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Conferir e enviar|Review and send)$/ })
        .first()
        .click();
      return openDialog(page);
    },
    pad: 24,
  },
  {
    name: "documento",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([AUTHORIZED]),
    region: async (page) => {
      const section = nfseSection(page);
      await section.waitFor();
      await section.getByText(ACCESS_KEY.slice(0, 4)).first().waitFor();
      return section;
    },
  },
  {
    name: "cancelar",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([AUTHORIZED]),
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Cancelar nota|Cancel note)$/ })
        .first()
        .click();
      const dialog = await openDialog(page);
      await page
        .getByRole("radio", { name: /^(Erro na emissão|Error in issuance)$/ })
        .click();
      await dialog
        .locator("textarea")
        .fill(
          (await page.evaluate(() => window.localStorage.getItem("locale"))) ===
            "en"
            ? "Service amount entered wrong on the note."
            : "Valor do serviço informado errado na nota.",
        );
      await page.waitForTimeout(200);
      return dialog;
    },
    pad: 24,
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
    // What the page showed when the region did not appear.
    const path = join(tmpdir(), `capture-nfse-${shot.name}.png`);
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
  // The page may be taller than the viewport: capture the full page and clip.
  const scrollY = await page.evaluate(() => window.scrollY);
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y + scrollY - pad),
    width: Math.min(WIDTH, rect.width + pad * 2),
    height: rect.height + pad * 2,
  };
  const png = await page.screenshot({ clip, fullPage: true });
  const suffix = locale === "en" ? ".en" : "";
  const file = `${OUT}nfse-${shot.name}${suffix}.webp`;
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
