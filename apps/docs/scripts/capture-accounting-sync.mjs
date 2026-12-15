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
const CLOCK = new Date("2026-12-15T15:00:00Z");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const finance = await tsImport(
  "../../../packages/contracts/src/endpoints/finance.ts",
  import.meta.url,
);
const credit = await tsImport(
  "../../../packages/contracts/src/endpoints/credit-notes.ts",
  import.meta.url,
);
const delivery = await tsImport(
  "../../../packages/contracts/src/endpoints/einvoice-delivery.ts",
  import.meta.url,
);
const tax = await tsImport(
  "../../../packages/shared/src/tax/index.ts",
  import.meta.url,
);

const at = (iso) => new Date(iso).toISOString();

function party(name, country, address, identifiers, kind = "company") {
  return {
    name,
    legalName: name,
    kind,
    country,
    address: {
      street: address[0],
      number: address[1],
      complement: null,
      locality: null,
      city: address[2],
      subdivision: null,
      postalCode: address[3],
      country,
    },
    identifiers: identifiers.map(([scheme, value]) => ({
      scheme,
      value,
      display: value,
      issuingCountry: country,
    })),
    taxRegistrations: [],
  };
}

const SELLERS = {
  GB: party(
    "Gauge Lab Ltd",
    "GB",
    ["Gauge Lane", "4", "Leeds", "LS1 4AP"],
    [["GB_VAT", "GB123456782"]],
  ),
  CA: party(
    "Étalonnage Québec inc.",
    "CA",
    ["Rue des Étalons", "18", "Québec", "G1K 3A9"],
    [["CA_GST_HST", "123456782RT0001"]],
  ),
};
const BUYERS = {
  GB: party(
    "Northern Engineering Ltd",
    "GB",
    ["Mill Road", "12", "York", "YO1 7HH"],
    [["GB_VAT", "GB987654321"]],
  ),
  CA: party(
    "Hydro Mesures inc.",
    "CA",
    ["Boulevard Laurier", "2600", "Québec", "G1V 4T3"],
    [],
  ),
};
const RATES = { GB: "20", CA: "5" };
const UNITS = { GB: "Leeds", CA: "Québec" };
const CURRENCIES = { GB: "GBP", CA: "CAD" };
const ITEMS = [
  ["CAL-2026-0211", "Calibration of a digital caliper 0–150 mm", 3, 4_850],
  ["CAL-2026-0212", "Calibration of a pressure gauge 0–10 bar", 1, 12_900],
];

function document(country, id, number, audit) {
  const taxes = [
    {
      taxType: "VAT",
      category: "standard",
      ratePercent: RATES[country],
      jurisdiction: country,
      exemptionReasonCode: null,
      exemptionText: null,
    },
  ];
  const totals = tax.computeBillingTotals({
    items: ITEMS.map(([, , quantity, unit]) => ({
      amountCents: quantity * unit,
      taxes,
    })),
    discountCents: 0,
  });
  const publicId = `5d3e9f2b-7c4a-4b8f-8e6d-${String(id).padStart(12, "0")}`;
  const data = {
    id,
    publicId,
    organizationId: "demo-lab",
    customerId: 1,
    customerName: BUYERS[country].name,
    unitId: 1,
    unitName: UNITS[country],
    agreementId: null,
    documentNumber: number,
    status: "ISSUED",
    issueDate: at("2026-12-01T00:00:00Z"),
    dueDate: at("2026-12-31T00:00:00Z"),
    currency: CURRENCIES[country],
    subtotalCents: totals.subtotalCents,
    discountCents: 0,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    taxTreatment: "domestic",
    taxJurisdiction: country,
    taxCurrency: null,
    taxCurrencyRate: null,
    taxCurrencyRateSource: null,
    taxCurrencyTaxCents: null,
    sellerCountry: country,
    sellerSnapshot: SELLERS[country],
    buyerSnapshot: BUYERS[country],
    legalMentions: [],
    buyerReference: "PO-2026-118",
    purchaseOrderReference: null,
    taxSummary: totals.summary,
    taxWarnings: [],
    taxCodes: [],
    notes: null,
    exportStatus: "NOT_EXPORTED",
    exportedAt: null,
    createdAt: at("2026-12-01T09:00:00+01:00"),
    updatedAt: at("2026-12-01T09:05:00+01:00"),
    voidReason: null,
    items: ITEMS.map(([job, description, quantity, unit], index) => ({
      id: 700 + index,
      documentId: id,
      jobId: 211 + index,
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
    installments: [
      {
        id: 990 + id,
        documentId: id,
        installmentNumber: 1,
        status: "OPEN",
        dueDate: at("2026-12-31T00:00:00Z"),
        amountCents: totals.totalCents,
        currency: CURRENCIES[country],
        paidAt: null,
        paymentMethod: null,
        paymentReference: null,
      },
    ],
    receipts: [],
    audit: [
      ...audit,
      {
        id: 5000,
        action: "document.issue",
        changes: null,
        reason: null,
        performedBy: "user-admin",
        performedAt: at("2026-12-01T09:05:00+01:00"),
      },
    ],
  };
  return {
    publicId,
    id,
    detail: finance.financeEndpoints.getDocument.response.parse({ data }),
    credit: credit.creditNoteEndpoints.getDocumentCredit.response.parse({
      data: {
        documentId: id,
        sellerCountry: country,
        rule: {
          allowed: true,
          instrument: "credit_note",
          series: "CN",
          voidIssued: false,
        },
        creditable: true,
        block: null,
        fullAvailable: true,
        currency: CURRENCIES[country],
        totalCents: totals.totalCents,
        creditedTotalCents: 0,
        pendingTotalCents: 0,
        remainingTotalCents: totals.totalCents,
        items: [],
        creditNotes: [],
      },
    }),
  };
}

function event(id, action, performedAt, changes, reason = null) {
  return {
    id,
    action,
    changes,
    reason,
    performedBy: "user-admin",
    performedAt: at(performedAt),
  };
}

function transmission(overrides) {
  return {
    id: 41,
    publicId: "1b0c5d2e-41aa-4c55-9b7e-2f6d8c0a1e41",
    provider: "xero",
    channel: "xero",
    environment: "production",
    status: "DELIVERED",
    format: "xero-json",
    processingRule: null,
    recipientScheme: null,
    recipientIdentifier: null,
    fileName: "INV-2026-0042.xero-json",
    payloadSha256:
      "9f2b6c1e4d7a8b3c5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d",
    providerReference: "7f3c2a10-5b4e-4f1a-9c8d-2e6b0a4d9c11",
    providerStatus: "AUTHORISED",
    providerStatusCode: "AUTHORISED",
    responseReason: null,
    providerTaxCents: null,
    attempts: 1,
    nextAttemptAt: null,
    lastErrorCode: null,
    lastErrorProviderCode: null,
    lastErrorMessage: null,
    submittedAt: at("2026-12-14T09:12:00+01:00"),
    deliveredAt: at("2026-12-14T09:14:00+01:00"),
    respondedAt: null,
    paidAt: null,
    failedAt: null,
    createdAt: at("2026-12-14T09:11:58+01:00"),
    updatedAt: at("2026-12-14T09:14:00+01:00"),
    ...overrides,
  };
}

function channel(overrides) {
  return {
    channel: "xero",
    provider: "xero",
    connectionId: "c-xero",
    environment: "production",
    format: "xero-json",
    processingRule: null,
    recipientScheme: null,
    recipientIdentifier: null,
    block: null,
    problems: [],
    ...overrides,
  };
}

const deliveryOf = (data) =>
  delivery.einvoiceDeliveryEndpoints.getDocumentDelivery.response.parse({
    data,
  });

const GB_DOC = document("GB", 151, "INV-2026-0042", [
  event(5007, "document.accounting_paid", "2026-12-15T10:02:00Z", {
    provider: "xero",
    providerStatusCode: "PAID",
  }),
  event(5006, "document.accounting_delivered", "2026-12-14T09:14:00Z", {
    provider: "xero",
    providerStatus: "AUTHORISED",
    providerTaxCents: 6_490,
  }),
  event(5005, "document.accounting_queued", "2026-12-14T09:13:58Z", {
    provider: "xero",
  }),
]);
const PENDING_DOC = document("GB", 152, "INV-2026-0043", []);
const CA_DOC = document("CA", 153, "FAC-2026-0108", [
  event(5008, "document.accounting_delivered", "2026-12-14T15:20:00Z", {
    provider: "quickbooks_online",
    providerStatus: "created",
    providerTaxCents: 1_623,
  }),
]);

const DELIVERY = {
  gb: deliveryOf({
    sellerCountry: "GB",
    currency: "GBP",
    taxCents: GB_DOC.detail.data.taxCents,
    publicBuyer: false,
    channels: [channel({ block: "already_sent" })],
    transmissions: [
      transmission({
        status: "PAID",
        providerStatus: "PAID",
        providerStatusCode: "PAID",
        providerTaxCents: GB_DOC.detail.data.taxCents,
        paidAt: at("2026-12-15T10:02:00Z"),
      }),
    ],
  }),
  pending: deliveryOf({
    sellerCountry: "GB",
    currency: "GBP",
    taxCents: PENDING_DOC.detail.data.taxCents,
    publicBuyer: false,
    channels: [
      channel({
        block: "mapping_missing",
        problems: ["account", "VAT:standard:20"],
      }),
    ],
    transmissions: [],
  }),
  ca: deliveryOf({
    sellerCountry: "CA",
    currency: "CAD",
    taxCents: CA_DOC.detail.data.taxCents,
    publicBuyer: false,
    channels: [
      channel({
        channel: "quickbooks_online",
        provider: "quickbooks_online",
        connectionId: "c-qbo",
        format: "quickbooks-json",
        block: "already_sent",
      }),
    ],
    transmissions: [
      transmission({
        id: 52,
        publicId: "2c1d6e3f-52bb-4d66-8a8f-3f7e9d1b2f52",
        provider: "quickbooks_online",
        channel: "quickbooks_online",
        format: "quickbooks-json",
        fileName: "FAC-2026-0108.quickbooks-json",
        providerReference: "1342",
        providerStatus: "created",
        providerStatusCode: null,
        providerTaxCents: CA_DOC.detail.data.taxCents - 1,
        submittedAt: at("2026-12-14T15:20:00Z"),
        deliveredAt: at("2026-12-14T15:20:00Z"),
        createdAt: at("2026-12-14T15:19:58Z"),
        updatedAt: at("2026-12-14T15:20:00Z"),
      }),
    ],
  }),
};

function connection(overrides) {
  return {
    id: "c-xero",
    unitId: 1,
    unitName: "Leeds",
    provider: "xero",
    channel: "xero",
    environment: "production",
    status: "ACTIVE",
    config: {
      provider: "xero",
      tenantId: "a3b5c7d9-0000-4000-8000-00000000000a",
      tenants: [
        { id: "a3b5c7d9-0000-4000-8000-00000000000a", name: "Gauge Lab Ltd" },
      ],
      accountCode: "200",
      taxTypes: {
        "VAT:standard:20": "OUTPUT2",
        "VAT:reverse_charge:0": "ECZROUTPUTSERVICES",
        "VAT:outside_scope:0": "NONE",
        "VAT:exempt:0": "EXEMPTOUTPUT",
        "VAT:zero_rated:0": "ZERORATEDOUTPUT",
      },
      invoiceStatus: "AUTHORISED",
      attachPdf: true,
      allocateCreditNotes: true,
    },
    secretHint: null,
    accountName: "Gauge Lab Ltd",
    webhookUrl: null,
    lastValidatedAt: at("2026-12-14T09:00:00Z"),
    lastValidationError: null,
    lastPolledAt: at("2026-12-15T14:50:00Z"),
    authorizationExpiresAt: at("2027-02-12T09:00:00Z"),
    openTransmissions: 3,
    failedTransmissions: 0,
    createdAt: at("2026-12-10T09:00:00Z"),
    ...overrides,
  };
}

const APPS = (xero = true, quickbooks = true) => [
  {
    provider: "quickbooks_online",
    configured: quickbooks,
    redirectUri:
      "https://api.lab.example/api/einvoice-delivery/oauth/quickbooks_online/callback",
    webhookUrl:
      "https://api.lab.example/api/einvoice-delivery/webhooks/quickbooks",
  },
  {
    provider: "xero",
    configured: xero,
    redirectUri:
      "https://api.lab.example/api/einvoice-delivery/oauth/xero/callback",
    webhookUrl: "https://api.lab.example/api/einvoice-delivery/webhooks/xero",
  },
];

const overview = (data, units, oauthApps) =>
  delivery.einvoiceDeliveryEndpoints.listConnections.response.parse({
    data,
    oauthApps,
    units,
  });

const SETTINGS = {
  gb: overview(
    [connection({})],
    [
      {
        id: 1,
        name: "Leeds",
        country: "GB",
        providers: ["quickbooks_online", "xero"],
      },
    ],
    APPS(true, false),
  ),
  ca: overview(
    [
      connection({
        id: "c-qbo",
        unitName: "Québec",
        provider: "quickbooks_online",
        channel: "quickbooks_online",
        accountName: "Étalonnage Québec inc.",
        authorizationExpiresAt: at("2027-03-24T15:00:00Z"),
        config: {
          provider: "quickbooks_online",
          realmId: "9130350000000001",
          companyCountry: "CA",
          itemId: "21",
          salesTax: "codes",
          taxCodes: {
            "GST:standard:5": "4",
            "HST:standard:13": "8",
            "GST:standard:5+QST:standard:9.975@CA-QC": "7",
            "GST:zero_rated:0": "11",
          },
          attachPdf: true,
        },
      }),
    ],
    [
      {
        id: 1,
        name: "Québec",
        country: "CA",
        providers: ["quickbooks_online", "xero"],
      },
    ],
    APPS(true, true),
  ),
};

const OPTIONS = {
  xero: delivery.einvoiceDeliveryEndpoints.getAccountingOptions.response.parse({
    data: {
      companyCountry: null,
      items: [],
      accounts: [
        { id: "200", name: "200 · Sales" },
        { id: "260", name: "260 · Other Revenue" },
      ],
      taxCodes: [
        { id: "OUTPUT2", name: "20% (VAT on Income) (20%)" },
        { id: "RROUTPUT", name: "5% (VAT on Income) (5%)" },
        { id: "ZERORATEDOUTPUT", name: "Zero Rated Income (0%)" },
        { id: "EXEMPTOUTPUT", name: "Exempt Income (0%)" },
        { id: "ECZROUTPUTSERVICES", name: "Zero Rated EC Services (0%)" },
        { id: "NONE", name: "No VAT (0%)" },
      ],
      taxKeys: [
        "VAT:standard:20",
        "VAT:standard:5",
        "VAT:reverse_charge:0",
        "VAT:outside_scope:0",
        "VAT:exempt:0",
        "VAT:zero_rated:0",
      ],
    },
  }),
  quickbooks:
    delivery.einvoiceDeliveryEndpoints.getAccountingOptions.response.parse({
      data: {
        companyCountry: "CA",
        items: [{ id: "21", name: "Calibration services" }],
        accounts: [],
        taxCodes: [
          { id: "4", name: "GST" },
          { id: "8", name: "HST ON" },
          { id: "7", name: "GST/QST QC - 9.975" },
          { id: "11", name: "Zero-rated" },
          { id: "12", name: "Exempt" },
        ],
        taxKeys: [
          "GST:standard:5",
          "HST:standard:13",
          "HST:standard:15",
          "GST:standard:5+QST:standard:9.975@CA-QC",
          "GST:zero_rated:0",
          "GST:exempt:0",
        ],
      },
    }),
};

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
    timezoneId: "Europe/London",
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

const exact = (path) => new RegExp(`^${path.replaceAll("/", "\\/")}$`);
const deliverySection = (page) =>
  page.locator("section[aria-labelledby='einvoice-delivery']").first();
const settingsSection = (page) =>
  page.locator("section#einvoice-delivery").first();

function documentFixtures(doc, data) {
  return [
    [exact(`/api/finance/documents/${doc.publicId}`), doc.detail],
    [exact(`/api/finance/documents/${doc.id}/credit`), doc.credit],
    [exact(`/api/finance/documents/${doc.id}/einvoice-delivery`), data],
  ];
}

const SETTINGS_URL = "/dashboard/settings/integrations";

const SHOTS = [
  {
    name: "contabilidade-xero-conexao",
    url: SETTINGS_URL,
    fixtures: [
      [exact("/api/einvoice-delivery/connections"), SETTINGS.gb],
      [
        exact("/api/einvoice-delivery/connections/c-xero/accounting-options"),
        OPTIONS.xero,
      ],
    ],
    region: async (page) => {
      await page.getByText("200 · Sales").first().waitFor();
      return settingsSection(page);
    },
  },
  {
    name: "contabilidade-quickbooks-conexao",
    url: SETTINGS_URL,
    fixtures: [
      [exact("/api/einvoice-delivery/connections"), SETTINGS.ca],
      [
        exact("/api/einvoice-delivery/connections/c-qbo/accounting-options"),
        OPTIONS.quickbooks,
      ],
    ],
    region: async (page) => {
      await page.getByText("Calibration services").first().waitFor();
      return settingsSection(page);
    },
  },
  {
    name: "contabilidade-documento",
    url: `/dashboard/finance/documents/${GB_DOC.publicId}`,
    fixtures: documentFixtures(GB_DOC, DELIVERY.gb),
    region: async (page) => {
      await deliverySection(page)
        .getByText("7f3c2a10-5b4e-4f1a-9c8d-2e6b0a4d9c11")
        .waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "contabilidade-mapeamento-pendente",
    url: `/dashboard/finance/documents/${PENDING_DOC.publicId}`,
    fixtures: documentFixtures(PENDING_DOC, DELIVERY.pending),
    region: async (page) => {
      await deliverySection(page).getByText("Xero").first().waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "contabilidade-imposto-diferente",
    url: `/dashboard/finance/documents/${CA_DOC.publicId}`,
    fixtures: documentFixtures(CA_DOC, DELIVERY.ca),
    region: async (page) => {
      await deliverySection(page).getByText("1342").waitFor();
      return deliverySection(page);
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
    const path = join(tmpdir(), `capture-accounting-sync-${shot.name}.png`);
    await page.screenshot({ path, fullPage: true });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  await page.waitForLoadState("networkidle");
  await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = 16;
  const png = await page.screenshot({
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
  const file = join(DOCS, "integracoes", `${name}.webp`);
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
  if (shots.length > 0) {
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
