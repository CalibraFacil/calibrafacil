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
    customer: { type: "string" },
    only: { type: "string" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
const DOCS = here("../content/docs/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-14T15:00:00-05:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const finance = await tsImport(
  "../../../packages/contracts/src/endpoints/finance.ts",
  import.meta.url,
);
const customers = await tsImport(
  "../../../packages/contracts/src/endpoints/customers.ts",
  import.meta.url,
);
const tax = await tsImport(
  "../../../packages/shared/src/tax/index.ts",
  import.meta.url,
);
globalThis.React = createRequire(
  here("../../../packages/documents/package.json"),
)("react");
const documents = await tsImport(
  "../../../packages/documents/src/billing/BillingDocumentHtml.tsx",
  import.meta.url,
);

const at = (iso) => new Date(iso).toISOString();
const ORG_ID = "demo-lab";

function party(name, country, subdivision, identifiers, registrations = []) {
  return {
    version: 2,
    name,
    legalName: null,
    tradeName: null,
    kind: "company",
    country,
    address: {
      street: null,
      number: null,
      complement: null,
      locality: null,
      city: null,
      subdivision,
      postalCode: null,
      country,
    },
    identifiers: identifiers.map(([scheme, value, display]) => ({
      scheme,
      value,
      display,
      issuingCountry: country,
    })),
    taxRegistrations: registrations,
  };
}

function buildDocument({
  id,
  number,
  status,
  currency,
  customerName,
  seller,
  buyer,
  items,
  discountCents = 0,
  taxCurrencyRate = null,
  taxCurrencyRateSource = null,
  mentionOverrides = {},
}) {
  const sellerContext = {
    country: seller.country,
    subdivision: seller.address.subdivision,
    postalCode: null,
    vatNumberCountry: seller.identifiers.some((row) =>
      ["EU_VAT", "GB_VAT"].includes(row.scheme),
    )
      ? seller.country
      : null,
    registrations: seller.taxRegistrations.map((row) => ({
      ...row,
      ratePercent: null,
      appliesToCalibration: true,
    })),
  };
  const buyerContext = {
    country: buyer.country,
    subdivision: buyer.address.subdivision,
    postalCode: null,
    kind: "company",
    vatNumberCountry: buyer.identifiers.some((row) => row.scheme === "EU_VAT")
      ? buyer.country
      : null,
    treatment: "auto",
    exemptionReason: null,
    exemptions: [],
  };
  const plan = tax.resolveTaxPlan({
    seller: sellerContext,
    buyer: buyerContext,
    onDate: "2026-12-14",
  });
  const totals = tax.computeBillingTotals({
    items: items.map(([, , quantity, unit]) => ({
      amountCents: quantity * unit,
      taxes: plan.lines,
    })),
    discountCents,
  });
  const taxCurrency = tax.requiredTaxCurrency(seller.country, currency);
  const taxCurrencyTaxCents = taxCurrency
    ? tax.convertTaxTotal(totals.taxCents, taxCurrencyRate)
    : null;
  const warnings = [...plan.warnings];
  if (taxCurrency && totals.taxCents > 0 && !taxCurrencyRate) {
    warnings.push("tax_currency_rate_missing");
  }
  const draft = status === "DRAFT";
  const mentions = draft
    ? []
    : tax.documentLegalMentions({
        sellerCountry: seller.country,
        categories: totals.summary.map((row) => row.category),
        exemptionTexts: [],
        overrides: mentionOverrides,
      });
  return {
    data: {
      id,
      publicId: `9b2f4c1e-7d3a-4e8b-a5c6-${String(id).padStart(12, "0")}`,
      organizationId: ORG_ID,
      customerId: 1,
      customerName,
      unitId: 1,
      unitName: "Matriz",
      agreementId: null,
      documentNumber: number,
      status,
      issueDate: draft ? null : at("2026-12-14T00:00:00Z"),
      dueDate: at("2027-01-13T00:00:00Z"),
      currency,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: totals.taxCents,
      totalCents: totals.totalCents,
      taxTreatment: plan.treatment,
      taxJurisdiction: plan.jurisdiction,
      taxCurrency,
      taxCurrencyRate,
      taxCurrencyRateSource,
      taxCurrencyTaxCents,
      sellerCountry: seller.country,
      sellerSnapshot: draft ? null : seller,
      buyerSnapshot: draft ? null : buyer,
      legalMentions: mentions,
      taxSummary: totals.summary,
      taxWarnings: draft ? warnings : [],
      taxCodes: draft
        ? tax.taxCodeOptions({
            seller: sellerContext,
            buyer: buyerContext,
            plan,
          })
        : [],
      notes: null,
      buyerReference: null,
      purchaseOrderReference: null,
      exportStatus: "NOT_EXPORTED",
      exportedAt: null,
      createdAt: at("2026-12-14T10:02:00-05:00"),
      updatedAt: at("2026-12-14T10:05:00-05:00"),
      voidReason: null,
      items: items.map(([job, description, quantity, unit], index) => ({
        id: 500 + index,
        documentId: id,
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
        taxes: totals.items[index]?.taxes ?? [],
      })),
      installments: draft
        ? []
        : [
            {
              id: 900 + id,
              documentId: id,
              installmentNumber: 1,
              status: "OPEN",
              dueDate: at("2027-01-13T00:00:00Z"),
              amountCents: totals.totalCents,
              currency,
              paidAt: null,
              paymentMethod: null,
              paymentReference: null,
            },
          ],
      receipts: [],
      audit: [],
    },
  };
}

const QUEBEC_LAB = party(
  "Laboratoire Modèle inc.",
  "CA",
  "CA-QC",
  [["CA_GST_HST", "123456789RT0001", "123456789 RT0001"]],
  [
    {
      country: "CA",
      subdivision: "CA-QC",
      taxType: "QST",
      registrationNumber: "1234567890TQ0001",
    },
  ],
);

const CA_DRAFT = buildDocument({
  id: 71,
  number: null,
  status: "DRAFT",
  currency: "CAD",
  customerName: "Précision Mont-Royal inc.",
  seller: QUEBEC_LAB,
  buyer: party("Précision Mont-Royal inc.", "CA", "CA-QC", []),
  items: [
    ["CAL-2026-0151", "Étalonnage de balance 30 kg", 1, 52_500],
    ["CAL-2026-0152", "Étalonnage de manomètre numérique", 3, 25_000],
  ],
});

const FR_ISSUED = buildDocument({
  id: 72,
  number: "FAC-2026-0072",
  status: "ISSUED",
  currency: "EUR",
  customerName: "Kunde Messtechnik GmbH",
  seller: party("Métrologie Atlantique SARL", "FR", null, [
    ["FR_SIREN", "732829320", "732 829 320"],
    ["EU_VAT", "FR44732829320", "FR 44 732829320"],
  ]),
  buyer: party("Kunde Messtechnik GmbH", "DE", null, [
    ["EU_VAT", "DE136695976", "DE136695976"],
  ]),
  items: [
    ["CAL-2026-0201", "Étalonnage de clé dynamométrique", 2, 18_000],
    ["CAL-2026-0202", "Étalonnage de pied à coulisse", 1, 9_500],
  ],
});

const GB_DRAFT = buildDocument({
  id: 73,
  number: null,
  status: "DRAFT",
  currency: "EUR",
  customerName: "Northern Gauges Ltd",
  seller: party("Calibration Works Ltd", "GB", null, [
    ["GB_VAT", "GB980780684", "GB 980 7806 84"],
  ]),
  buyer: party("Northern Gauges Ltd", "GB", null, []),
  items: [["CAL-2026-0301", "Torque wrench calibration", 4, 12_500]],
});

const GB_ISSUED_PRINT = (() => {
  const issued = buildDocument({
    id: 74,
    number: "INV-2026-0074",
    status: "ISSUED",
    currency: "EUR",
    customerName: "Northern Gauges Ltd",
    seller: {
      ...party("Calibration Works Ltd", "GB", null, [
        ["GB_VAT", "GB980780684", "GB 980 7806 84"],
        ["GB_CRN", "09876543", "09876543"],
      ]),
      address: {
        street: "12 Mill Lane",
        number: null,
        complement: null,
        locality: null,
        city: "Leeds",
        subdivision: null,
        postalCode: "LS1 4AB",
        country: "GB",
      },
    },
    buyer: {
      ...party("Northern Gauges Ltd", "GB", null, []),
      address: {
        street: "3 Quay Street",
        number: null,
        complement: null,
        locality: null,
        city: "Hull",
        subdivision: null,
        postalCode: "HU1 1AA",
        country: "GB",
      },
    },
    items: [
      ["CAL-2026-0301", "Torque wrench calibration", 4, 12_500],
      ["CAL-2026-0302", "Pressure gauge calibration", 2, 9_000],
    ],
    taxCurrencyRate: "0.8541",
    taxCurrencyRateSource: "HMRC period rate, December 2026",
  }).data;
  return {
    status: issued.status,
    documentNumber: issued.documentNumber,
    issueDate: "2026-12-14",
    dueDate: "2027-01-13",
    currency: issued.currency,
    seller: issued.sellerSnapshot,
    buyer: issued.buyerSnapshot,
    printedIdentifiers: {
      seller: [
        { label: "VAT number", display: "GB 980 7806 84" },
        { label: "Company number", display: "09876543" },
      ],
      buyer: [],
    },
    items: issued.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalCents: item.totalCents,
      taxes: item.taxes,
    })),
    subtotalCents: issued.subtotalCents,
    discountCents: issued.discountCents,
    taxCents: issued.taxCents,
    totalCents: issued.totalCents,
    taxSummary: issued.taxSummary,
    taxCurrency: issued.taxCurrency,
    taxCurrencyRate: issued.taxCurrencyRate,
    taxCurrencyRateSource: issued.taxCurrencyRateSource,
    taxCurrencyTaxCents: issued.taxCurrencyTaxCents,
    legalMentions: issued.legalMentions,
    notes: null,
  };
})();

const TAX_SETTINGS = {
  data: {
    country: "CA",
    registrations: [
      {
        id: 1,
        country: "CA",
        subdivision: "CA-QC",
        taxType: "QST",
        registrationNumber: "1234567890TQ0001",
        ratePercent: null,
        appliesToCalibration: true,
      },
      {
        id: 2,
        country: "CA",
        subdivision: "CA-BC",
        taxType: "PST",
        registrationNumber: "PST-1234-5678",
        ratePercent: "7",
        appliesToCalibration: false,
      },
    ],
    mentions: [
      {
        key: "zero_rated_export",
        defaultText:
          tax.defaultLegalMention("zero_rated_export", "CA")?.text ?? "",
        text: null,
      },
    ],
    einvoice: {
      formats: [],
      paymentIban: null,
      paymentBic: null,
      paymentAccountName: null,
      einvoiceEndpoint: null,
    },
  },
};

const EXEMPTIONS = {
  data: [
    {
      id: 1,
      customerId: 1,
      jurisdiction: "CA-ON",
      certificateNumber: "ON-RST-4471",
      reason: null,
      validFrom: "2026-01-01",
      validUntil: "2027-12-31",
      fileName: "exemption-ontario.pdf",
      fileSizeBytes: 182_000,
      createdAt: at("2026-12-10T10:00:00-05:00"),
    },
    {
      id: 2,
      customerId: 1,
      jurisdiction: "CA-BC",
      certificateNumber: "BC-PST-0912",
      reason: null,
      validFrom: null,
      validUntil: "2026-06-30",
      fileName: null,
      fileSizeBytes: null,
      createdAt: at("2026-06-01T10:00:00-05:00"),
    },
  ],
};

const responses = {
  caDraft: finance.financeEndpoints.getDocument.response.parse(CA_DRAFT),
  frIssued: finance.financeEndpoints.getDocument.response.parse(FR_ISSUED),
  gbDraft: finance.financeEndpoints.getDocument.response.parse(GB_DRAFT),
  settings:
    finance.financeEndpoints.getTaxSettings.response.parse(TAX_SETTINGS),
  exemptions:
    customers.customerEndpoints.listTaxExemptions.response.parse(EXEMPTIONS),
};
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
    timezoneId: "America/Toronto",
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

const documentPath = (id) => new RegExp(`^/api/finance/documents/${id}$`);
const TAX_SETTINGS_PATH = /^\/api\/finance\/tax-settings$/;
const EXEMPTIONS_PATH = /^\/api\/customers\/[^/]+\/tax-exemptions$/;
const main = (page) => page.locator("main").first();

const SHOTS = [
  {
    name: "impostos-documento-rascunho",
    url: `/dashboard/finance/documents/71`,
    fixtures: [[documentPath(71), responses.caDraft]],
    region: async (page) => {
      await page
        .getByText(/QST 9,975%|QST 9\.975%/)
        .first()
        .waitFor();
      return main(page);
    },
  },
  {
    name: "impostos-codigo-item",
    url: `/dashboard/finance/documents/71`,
    fixtures: [[documentPath(71), responses.caDraft]],
    region: async (page) => {
      const trigger = page
        .getByRole("combobox", { name: /^(Imposto do item|Item tax)$/ })
        .first();
      await trigger.waitFor();
      await trigger.scrollIntoViewIfNeeded();
      await trigger.click();
      const list = page.getByRole("listbox").first();
      await list.waitFor();
      await page.waitForTimeout(300);
      const table = page.locator("#doc-items").locator("xpath=..");
      return union(table, list);
    },
    keepScroll: true,
  },
  {
    name: "impostos-cambio",
    url: `/dashboard/finance/documents/73`,
    fixtures: [[documentPath(73), responses.gbDraft]],
    region: async (page) => {
      const warnings = page.locator("[data-testid='tax-warnings']");
      await warnings.waitFor();
      const form = page.locator("form[aria-labelledby='draft-adjustments']");
      await form.waitFor();
      return union(warnings, form);
    },
  },
  {
    name: "impostos-documento-emitido",
    url: `/dashboard/finance/documents/72`,
    fixtures: [[documentPath(72), responses.frIssued]],
    region: async (page) => {
      await page
        .getByText(/Autoliquidation \/ Reverse charge/)
        .first()
        .waitFor();
      return main(page);
    },
  },
  {
    name: "impostos-configuracoes",
    url: "/dashboard/settings/taxes",
    fixtures: [[TAX_SETTINGS_PATH, responses.settings]],
    region: async (page) => {
      await page.locator("[data-testid='tax-registrations']").waitFor();
      return main(page);
    },
  },
  {
    name: "impostos-cliente",
    url: `/dashboard/clients/${args.customer}/info`,
    fixtures: [[EXEMPTIONS_PATH, responses.exemptions]],
    region: async (page) => {
      const kind = page.locator("#customer-party-kind");
      await kind.waitFor();
      return kind.locator(
        "xpath=ancestor::*[@data-slot='form-section' or self::fieldset][1]",
      );
    },
  },
  {
    name: "impostos-isencoes",
    url: `/dashboard/clients/${args.customer}/info`,
    fixtures: [[EXEMPTIONS_PATH, responses.exemptions]],
    region: async (page) => {
      const list = page.locator("[data-testid='tax-exemptions']");
      await list.waitFor();
      return list.locator("xpath=ancestor::section[1]");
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
  await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-tax-${shot.name}.png`);
    await page.screenshot({ path });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  await page.waitForLoadState("networkidle");
  if (!shot.keepScroll) await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = 16;
  const png = shot.keepScroll
    ? await page.screenshot({
        clip: {
          x: Math.max(0, rect.x - pad),
          y: Math.max(0, rect.y - pad),
          width: Math.min(WIDTH, rect.width + pad * 2),
          height: Math.min(
            HEIGHT - Math.max(0, rect.y - pad),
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
  await save(`${shot.name}${locale === "en" ? ".en" : ""}`, png);
  await context.close();
}

async function save(name, png) {
  const file = join(DOCS, "financeiro", `${name}.webp`);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
}

async function capturePdf(browser) {
  const context = await browser.newContext({
    viewport: { width: 794, height: 1123 },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
  });
  const page = await context.newPage();
  await page.setContent(documents.renderBillingDocumentHtml(GB_ISSUED_PRINT), {
    waitUntil: "load",
  });
  await page.addStyleTag({ content: "body { padding: 40px 48px; }" });
  const height = await page.evaluate(() =>
    Math.max(
      ...[...document.body.children].map(
        (element) => element.getBoundingClientRect().bottom,
      ),
    ),
  );
  const png = await page.screenshot({
    clip: {
      x: 0,
      y: 0,
      width: 794,
      height: Math.min(Math.ceil(height) + 40, 1123),
    },
  });
  await save("impostos-pdf", png);
  await context.close();
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  if (!ONLY || ONLY.has("impostos-pdf")) await capturePdf(browser);
  const shots = SHOTS.filter((shot) => !ONLY || ONLY.has(shot.name));
  if (shots.length > 0) {
    if (!args.customer) throw new Error("--customer <public id> is required");
    const storageState = await labSession(browser);
    for (const locale of LOCALES) {
      console.log(locale);
      for (const shot of shots)
        await capture(browser, storageState, locale, shot);
    }
  }
} finally {
  await browser.close();
}
