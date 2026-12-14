/* oxlint-disable no-await-in-loop */
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
    portal: { type: "string", default: "http://localhost:5174" },
    mailpit: { type: "string", default: "http://localhost:8025" },
    only: { type: "string" },
    width: { type: "string", default: "1440" },
    out: { type: "string" },
    session: { type: "string" },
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
const WIDTH = Number(args.width);
const HEIGHT = WIDTH < 600 ? 900 : 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-12T15:00:00-03:00");
const LAB_EMAIL = "admin@laboratorio.test";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const contracts = await tsImport(
  "../../../packages/contracts/src/endpoints/service-orders.ts",
  import.meta.url,
);
const fixtures = await tsImport(
  "../../../packages/contracts/src/endpoints/service-orders.fixtures.ts",
  import.meta.url,
);
const schemas = await tsImport(
  "../../../packages/schemas/src/service-orders.ts",
  import.meta.url,
);
const documents = await tsImport(
  "../../../packages/documents/src/ServiceOrderHtml.tsx",
  import.meta.url,
);
const React = createRequire(here("../../../packages/documents/package.json"))(
  "react",
);
globalThis.React = React;
const { renderToStaticMarkup } = createRequire(
  here("../../../packages/documents/package.json"),
)("react-dom/server");

const at = (iso) => new Date(iso).toISOString();
const PUBLIC_ID = "4f1c2b7e-0d9a-4c51-9a3e-6b8d2f7c1a90";
const TOKEN = "a".repeat(64);

const LINES = [
  [301, "service", "Troca da célula de carga", 1, 32_000, false, null],
  [302, "part", "Célula de carga 220 g", 1, 18_500, false, "CEL-220"],
  [303, "part", "Capa protetora de acrílico", 1, 9_000, true, "CAP-AC"],
  [304, "service", "Limpeza interna e lubrificação", 1, 6_500, true, null],
];

const items = LINES.map(
  ([id, type, description, quantity, unitPriceCents, optional, code]) => ({
    id,
    type,
    description,
    quantity,
    unit: "un",
    unitPriceCents,
    totalPriceCents: quantity * unitPriceCents,
    taxable: true,
    warrantyCovered: false,
    materialId: code ? id : null,
    code,
    optional,
    notes: null,
  }),
);

function quote(status, approvedOptionalItemIds = []) {
  return {
    id: 91,
    status,
    totalCents: 50_500,
    version: 1,
    validUntil: at("2026-12-26T23:59:00-03:00"),
    paymentTerms: "À vista",
    deliveryEstimate: "5 dias úteis após a aprovação",
    warrantyTerms: "90 dias para o serviço",
    clientMessage: null,
    subtotalServicesCents: 32_000,
    subtotalPartsCents: 18_500,
    freightCents: 0,
    discountCents: 0,
    approvedOptionalItemIds,
    items,
  };
}

const EVALUATION = {
  id: 71,
  diagnosis: "Célula de carga danificada por sobrecarga; leitura instável.",
  detectedIssues: null,
  recommendedAction: "repair",
  requiresQuote: true,
  requiresClientApproval: true,
  calibrationRecommended: true,
  clientVisibleNotes: null,
  internalNotes: null,
  evaluatedAt: at("2026-12-11T10:00:00-03:00"),
};

function order(status, quotes) {
  return contracts.serviceOrderDetailResponseSchema.parse({
    data: fixtures.buildServiceOrderDetail({
      id: 2042,
      publicId: PUBLIC_ID,
      serviceOrderNumber: "OS-2026-0420",
      status,
      statusLabel: status,
      customerId: 48,
      customerName: "Metalúrgica Alfa Ltda",
      assetId: 812,
      assetName: "Balança analítica XS205",
      assetSerialNumber: "B812345678",
      claimedDefect: "Leitura instável, não zera",
      currency: "BRL",
      openedAt: at("2026-12-10T09:30:00-03:00"),
      updatedAt: at("2026-12-12T14:00:00-03:00"),
      assetSnapshot: {
        assetName: "Balança analítica XS205",
        assetType: "Balança",
        manufacturer: "Mettler Toledo",
        model: "XS205",
        serialNumber: "B812345678",
      },
      evaluations: [EVALUATION],
      quotes,
      events: [],
    }),
  });
}

const PUBLIC_VIEW = {
  data: schemas.PublicServiceOrderAccessViewSchema.parse({
    serviceOrderNumber: "OS-2026-0420",
    currency: "BRL",
    status: "awaiting_quote_approval",
    statusLabel: "Aguardando aprovação do orçamento",
    openedAt: at("2026-12-10T09:30:00-03:00"),
    claimedDefect: "Leitura instável, não zera",
    assetSnapshot: {
      assetName: "Balança analítica XS205",
      manufacturer: "Mettler Toledo",
      model: "XS205",
      serialNumber: "B812345678",
    },
    evaluations: [
      {
        id: 71,
        diagnosis: EVALUATION.diagnosis,
        evaluatedAt: EVALUATION.evaluatedAt,
      },
    ],
    quotes: [
      {
        id: 91,
        quoteNumber: "OS-2026-0420/ORC",
        version: 1,
        status: "sent",
        totalCents: 50_500,
        approvedOptionalItemIds: [],
        validUntil: at("2026-12-26T23:59:00-03:00"),
        clientMessage: null,
        warrantyTerms: "90 dias para o serviço",
        items: items.map((item) => ({
          id: item.id,
          type: item.type,
          optional: item.optional,
          description: item.description,
          quantity: item.quantity,
          unit: item.unit,
          unitPriceCents: item.unitPriceCents,
          totalPriceCents: item.totalPriceCents,
        })),
      },
    ],
  }),
};

const EMPTY_LIST = {
  data: [],
  pagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
};
const ORDER_PATH = new RegExp(
  `^/api/service-orders/by-public-id/${PUBLIC_ID}$`,
);
const PUBLIC_PATH = new RegExp(`^/api/public/service-order-access/${TOKEN}$`);
const CATALOG_PATHS = [
  [/^\/api\/services$/, EMPTY_LIST],
  [/^\/api\/materials$/, EMPTY_LIST],
  [/^\/api\/service-orders\/2042\/communications$/, { data: [] }],
];

console.log("fixtures match the contracts");

function pdfHtml(status, approvedOptionalItemIds) {
  const data = {
    serviceOrderNumber: "OS-2026-0420",
    currency: "BRL",
    openedAt: at("2026-12-10T09:30:00-03:00"),
    timeZone: "America/Sao_Paulo",
    lab: { name: "Laboratório Exemplo de Calibração" },
    customer: { name: "Metalúrgica Alfa Ltda", taxId: "12.345.678/0001-90" },
    asset: { name: "Balança analítica XS205", serialNumber: "B812345678" },
    intake: {
      claimedDefect: "Leitura instável, não zera",
      intakeCondition: "Bom estado",
    },
    quote: {
      quoteNumber: "OS-2026-0420/ORC",
      version: 1,
      status,
      approvedOptionalItemIds,
      validUntil: at("2026-12-26T23:59:00-03:00"),
      paymentTerms: "À vista",
      deliveryEstimate: "5 dias úteis após a aprovação",
      warrantyTerms: "90 dias para o serviço",
      diagnosis: EVALUATION.diagnosis,
      items,
      subtotalServicesCents: 32_000,
      subtotalPartsCents: 18_500,
      discountCents: 0,
      freightCents: 0,
      totalCents: 50_500,
    },
  };
  return `<!doctype html>${renderToStaticMarkup(
    React.createElement(documents.ServiceOrderQuoteHtml, { data }),
  )}`;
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

async function guard(context, routes = []) {
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/")) {
      const fixture = routes.find(([pattern]) => pattern.test(url.pathname));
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

async function newContext(browser, { locale, storageState, routes }) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  await guard(context, routes);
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
  await page
    .waitForURL(/\/dashboard/, { timeout: 30_000 })
    .catch(async (error) => {
      const path = join(tmpdir(), "capture-quote-optionals-sign-in.png");
      await page.screenshot({ path });
      console.error(`  sign-in failed; the page is in ${path}`);
      throw error;
    });
  const state = await context.storageState();
  await context.close();
  return state;
}

async function cachedLabSession(browser) {
  if (args.session) {
    const saved = await readFile(args.session, "utf8").catch(() => null);
    if (saved) return JSON.parse(saved);
  }
  const state = await labSession(browser);
  if (args.session) await writeFile(args.session, JSON.stringify(state));
  return state;
}

const QUOTE_TAB = /^(Orçamento|Quote)/;

async function openQuoteTab(page) {
  const tab = page.getByRole("tab", { name: QUOTE_TAB }).first();
  await tab.waitFor();
  await tab.click();
  await page.waitForTimeout(300);
}

async function fillLine(
  page,
  position,
  { type, description, price, optional },
) {
  if (type) {
    await page
      .getByLabel(new RegExp(`^(Tipo do item|Type of item) ${position}$`))
      .selectOption(type);
  }
  await page
    .getByLabel(
      new RegExp(`^(Descrição do item|Description of item) ${position}$`),
    )
    .fill(description);
  await page
    .getByLabel(
      new RegExp(`^(Valor unitário do item|Unit price of item) ${position}$`),
    )
    .fill(price);
  if (optional) {
    const row = page.getByRole("row").nth(position);
    await row.getByRole("checkbox").click();
  }
}

const SHOTS = [
  {
    name: "orcamento-opcionais-editor",
    app: "web",
    url: `/dashboard/service-orders/${PUBLIC_ID}`,
    routes: [[ORDER_PATH, order("under_evaluation", [])], ...CATALOG_PATHS],
    region: async (page) => {
      await openQuoteTab(page);
      const table = page.getByRole("table").first();
      await table.waitFor();
      await fillLine(page, 1, {
        description: "Troca da célula de carga",
        price: "320,00",
      });
      await fillLine(page, 2, {
        description: "Célula de carga 220 g",
        price: "185,00",
      });
      const add = page.getByRole("button", {
        name: /^(Adicionar item|Add item)$/,
      });
      await add.click();
      await fillLine(page, 3, {
        type: "part",
        description: "Capa protetora de acrílico",
        price: "90,00",
        optional: true,
      });
      await add.click();
      await fillLine(page, 4, {
        description: "Limpeza interna e lubrificação",
        price: "65,00",
        optional: true,
      });
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      return page.locator("#quote-optional-hint").locator("xpath=..");
    },
  },
  {
    name: "orcamento-opcionais-aprovacao-manual",
    app: "web",
    url: `/dashboard/service-orders/${PUBLIC_ID}`,
    routes: [
      [ORDER_PATH, order("awaiting_quote_approval", [quote("sent")])],
      ...CATALOG_PATHS,
    ],
    dialog: true,
    region: async (page) => {
      await openQuoteTab(page);
      await page
        .getByRole("button", {
          name: /^(Registrar aprovação do cliente|Record the customer's approval)$/,
        })
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await dialog
        .getByLabel(/^(Quem aprovou|Approved by)$/)
        .fill("Ana Souza (compras)");
      await dialog
        .getByLabel(/^(Evidência|Evidence)$/)
        .fill("Aprovado por telefone às 14h, com a capa protetora.");
      await dialog.getByRole("checkbox").first().click();
      await page.waitForTimeout(300);
      return dialog;
    },
  },
  {
    name: "orcamento-opcionais-versoes",
    app: "web",
    url: `/dashboard/service-orders/${PUBLIC_ID}`,
    routes: [
      [ORDER_PATH, order("quote_approved", [quote("approved", [303])])],
      ...CATALOG_PATHS,
    ],
    region: async (page) => {
      await openQuoteTab(page);
      const list = page.getByRole("list", {
        name: /^(Versões do orçamento|Quote versions)$/,
      });
      await list.waitFor();
      return list;
    },
  },
  {
    name: "orcamento-opcionais-cliente",
    app: "portal",
    url: `/service-order-access/${TOKEN}`,
    routes: [[PUBLIC_PATH, PUBLIC_VIEW]],
    region: async (page) => {
      const status = page.getByRole("status").filter({ hasText: /total/i });
      await status.waitFor();
      await page.getByRole("checkbox", { name: /Capa protetora/ }).click();
      await page.waitForTimeout(300);
      return page.locator("fieldset").first().locator("xpath=..");
    },
  },
  {
    name: "orcamento-opcionais-pdf-enviado",
    app: "pdf",
    html: () => pdfHtml("sent", []),
    locales: ["pt-BR"],
  },
  {
    name: "orcamento-opcionais-pdf-aprovado",
    app: "pdf",
    html: () => pdfHtml("approved", [303]),
    locales: ["pt-BR"],
  },
];

async function save(png, shot, locale) {
  const suffix = locale === "en" ? ".en" : "";
  const file = args.out
    ? join(args.out, `${shot.name}${suffix}-${WIDTH}.png`)
    : join(DOCS, "operacao", `${shot.name}${suffix}.webp`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    args.out
      ? png
      : await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
}

async function capturePdf(browser, shot, locale) {
  const context = await browser.newContext({
    viewport: { width: Math.min(WIDTH, 820), height: 1160 },
    deviceScaleFactor: SCALE,
  });
  await guard(context);
  const page = await context.newPage();
  await page.setContent(shot.html(), { waitUntil: "load" });
  const png = await page.locator("main").first().screenshot();
  await save(png, shot, locale);
  await context.close();
}

async function capture(browser, storageState, locale, shot) {
  if (shot.app === "pdf") return capturePdf(browser, shot, locale);
  const context = await newContext(browser, {
    locale,
    storageState: shot.app === "web" ? storageState : undefined,
    routes: shot.routes,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    console.error(`  pageerror ${error.message}`),
  );
  const origin = shot.app === "web" ? args.web : args.portal;
  await page.goto(`${origin}${shot.url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-quote-optionals-${shot.name}.png`);
    await page.screenshot({ path, fullPage: true });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  if (!shot.dialog) await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = WIDTH < 600 ? 8 : 16;
  const scrollY = shot.dialog ? 0 : await page.evaluate(() => window.scrollY);
  const png = await page.screenshot({
    clip: {
      x: Math.max(0, rect.x - pad),
      y: Math.max(0, rect.y + scrollY - pad),
      width: Math.min(WIDTH, rect.width + pad * 2),
      height: rect.height + pad * 2,
    },
    fullPage: !shot.dialog,
  });
  await save(png, shot, locale);
  await context.close();
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  const wanted = SHOTS.filter((shot) => !ONLY || ONLY.has(shot.name));
  const storageState = wanted.some((shot) => shot.app === "web")
    ? await cachedLabSession(browser)
    : undefined;
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of wanted) {
      if (shot.locales && !shot.locales.includes(locale)) continue;
      await capture(browser, storageState, locale, shot);
    }
  }
} finally {
  await browser.close();
}
