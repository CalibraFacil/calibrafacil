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
const CLOCK = new Date("2026-12-14T15:00:00+01:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const finance = await tsImport(
  "../../../packages/contracts/src/endpoints/finance.ts",
  import.meta.url,
);
const tax = await tsImport(
  "../../../packages/shared/src/tax/index.ts",
  import.meta.url,
);

const at = (iso) => new Date(iso).toISOString();

function party(name, legalName, address, identifiers) {
  return {
    name,
    legalName,
    kind: "company",
    country: "DE",
    address: {
      street: address[0],
      number: address[1],
      complement: null,
      locality: null,
      city: address[2],
      subdivision: null,
      postalCode: address[3],
      country: "DE",
    },
    identifiers: identifiers.map(([scheme, value]) => ({
      scheme,
      value,
      display: value,
      issuingCountry: "DE",
    })),
    taxRegistrations: [],
  };
}

const LAB = party(
  "Kalibrierlabor Muster GmbH",
  "Kalibrierlabor Muster GmbH",
  ["Messweg", "12", "Berlin", "10115"],
  [
    ["EU_VAT", "DE811907980"],
    ["DE_STNR", "21/815/08150"],
  ],
);
const BUYER = party(
  "Präzisionswerk Nord AG",
  "Präzisionswerk Nord",
  ["Industriestraße", "7", "Hamburg", "20095"],
  [["EU_VAT", "DE136695976"]],
);
const ITEMS = [
  ["CAL-2026-0151", "Kalibrierung Messschieber 0–150 mm", 3, 4_850],
  ["CAL-2026-0152", "Kalibrierung Manometer 0–10 bar", 1, 12_900],
  ["CAL-2026-0153", "Vor-Ort-Termin", 1, 7_500],
];
const VAT_19 = [
  {
    taxType: "VAT",
    category: "standard",
    ratePercent: "19",
    jurisdiction: "DE",
    exemptionReasonCode: null,
    exemptionText: null,
  },
];

function germanDocument({ id, number, status }) {
  const totals = tax.computeBillingTotals({
    items: ITEMS.map(([, , quantity, unit]) => ({
      amountCents: quantity * unit,
      taxes: VAT_19,
    })),
    discountCents: 1_000,
  });
  const draft = status === "DRAFT";
  return {
    data: {
      id,
      publicId: `4c2d8e1a-6b3f-4a7e-9d5c-${String(id).padStart(12, "0")}`,
      organizationId: "demo-lab",
      customerId: 1,
      customerName: BUYER.name,
      unitId: 1,
      unitName: "Berlin",
      agreementId: null,
      documentNumber: number,
      status,
      issueDate: draft ? null : at("2026-12-14T00:00:00Z"),
      dueDate: at("2027-01-13T00:00:00Z"),
      currency: "EUR",
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: totals.taxCents,
      totalCents: totals.totalCents,
      taxTreatment: "domestic",
      taxJurisdiction: "DE",
      taxCurrency: null,
      taxCurrencyRate: null,
      taxCurrencyRateSource: null,
      taxCurrencyTaxCents: null,
      sellerCountry: "DE",
      sellerSnapshot: draft ? null : LAB,
      buyerSnapshot: draft ? null : BUYER,
      legalMentions: [],
      buyerReference: draft ? null : "4500012345",
      purchaseOrderReference: draft ? null : "PO-7781",
      taxSummary: totals.summary,
      taxWarnings: [],
      taxCodes: draft
        ? [
            {
              id: tax.taxCodeId(VAT_19),
              lines: VAT_19,
            },
          ]
        : [],
      notes: null,
      exportStatus: "NOT_EXPORTED",
      exportedAt: null,
      createdAt: at("2026-12-14T10:02:00+01:00"),
      updatedAt: at("2026-12-14T10:05:00+01:00"),
      voidReason: null,
      items: ITEMS.map(([job, description, quantity, unit], index) => ({
        id: 600 + index,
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
              currency: "EUR",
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

const OPTIONS = {
  data: {
    sellerCountry: "DE",
    formats: [
      {
        format: "xrechnung-ubl",
        problems: [{ code: "bank_account_missing", line: null }],
      },
      {
        format: "xrechnung-cii",
        problems: [{ code: "bank_account_missing", line: null }],
      },
      { format: "factur-x", problems: [] },
      {
        format: "peppol-bis",
        problems: [{ code: "bank_account_missing", line: null }],
      },
    ],
  },
};

const SETTINGS = {
  data: {
    country: "DE",
    registrations: [],
    mentions: [
      {
        key: "reverse_charge",
        defaultText:
          tax.defaultLegalMention("reverse_charge", "DE")?.text ?? "",
        text: null,
      },
      {
        key: "outside_scope",
        defaultText: tax.defaultLegalMention("outside_scope", "DE")?.text ?? "",
        text: null,
      },
    ],
    einvoice: {
      formats: ["xrechnung-ubl", "xrechnung-cii", "factur-x", "peppol-bis"],
      paymentIban: "DE89370400440532013000",
      paymentBic: "COBADEFFXXX",
      paymentAccountName: "Kalibrierlabor Muster GmbH",
      einvoiceEndpoint: null,
    },
  },
};

const responses = {
  issued: finance.financeEndpoints.getDocument.response.parse(
    germanDocument({ id: 81, number: "RE-2026-0142", status: "ISSUED" }),
  ),
  draft: finance.financeEndpoints.getDocument.response.parse(
    germanDocument({ id: 82, number: null, status: "DRAFT" }),
  ),
  options:
    finance.financeEndpoints.getDocumentEInvoiceOptions.response.parse(OPTIONS),
  settings: finance.financeEndpoints.getTaxSettings.response.parse(SETTINGS),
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
    locale: locale === "en" ? "en-GB" : "pt-BR",
    timezoneId: "Europe/Berlin",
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

const documentPath = (id) => new RegExp(`^/api/finance/documents/${id}$`);
const OPTIONS_PATH = /^\/api\/finance\/documents\/81\/einvoice$/;
const TAX_SETTINGS_PATH = /^\/api\/finance\/tax-settings$/;
const main = (page) => page.locator("main").first();

const SHOTS = [
  {
    name: "fatura-eletronica-baixar",
    url: "/dashboard/finance/documents/81",
    fixtures: [
      [documentPath(81), responses.issued],
      [OPTIONS_PATH, responses.options],
    ],
    region: async (page) => {
      const action = page
        .getByRole("button", {
          name: /^(Baixar fatura eletrônica|Download e-invoice)$/,
        })
        .first();
      await action.waitFor();
      await action.click();
      const list = page.locator("[data-testid='einvoice-formats']");
      await list.waitFor();
      await page.waitForTimeout(400);
      return page.getByRole("dialog").first();
    },
    keepScroll: true,
  },
  {
    name: "fatura-eletronica-documento",
    url: "/dashboard/finance/documents/81",
    fixtures: [[documentPath(81), responses.issued]],
    region: async (page) => {
      await page.getByText("PO-7781").first().waitFor();
      return main(page);
    },
  },
  {
    name: "fatura-eletronica-rascunho",
    url: "/dashboard/finance/documents/82",
    fixtures: [[documentPath(82), responses.draft]],
    region: async (page) => {
      const form = page.locator("form[aria-labelledby='draft-adjustments']");
      await form.waitFor();
      return form;
    },
  },
  {
    name: "fatura-eletronica-configuracoes",
    url: "/dashboard/settings/taxes",
    fixtures: [[TAX_SETTINGS_PATH, responses.settings]],
    region: async (page) => {
      const section = page.locator("#fatura-eletronica");
      await section.waitFor();
      return section;
    },
  },
  {
    name: "fatura-eletronica-cliente",
    url: `/dashboard/clients/${args.customer}/info`,
    fixtures: [],
    region: async (page) => {
      const reference = page.locator("#customer-buyer-reference");
      await reference.waitFor();
      return reference.locator(
        "xpath=ancestor::*[@data-slot='form-section' or self::fieldset][1]",
      );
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
    const path = join(tmpdir(), `capture-einvoice-${shot.name}.png`);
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

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  const shots = SHOTS.filter((shot) => !ONLY || ONLY.has(shot.name));
  if (!args.customer) throw new Error("--customer <public id> is required");
  const storageState = await labSession(browser);
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of shots)
      await capture(browser, storageState, locale, shot);
  }
} finally {
  await browser.close();
}
