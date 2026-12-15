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
  IT: party(
    "Taratura Lombarda S.r.l.",
    "IT",
    ["Via della Misura", "3", "Milano", "20121"],
    [["IT_PIVA", "01234560157"]],
  ),
  PT: party(
    "Calibrações do Norte, Lda.",
    "PT",
    ["Rua das Medidas", "18", "Porto", "4000-123"],
    [["PT_NIF", "509442013"]],
  ),
  ES: party(
    "Calibraciones Levante, S.L.",
    "ES",
    ["Calle de la Precisión", "7", "Valencia", "46001"],
    [["ES_NIF", "B12345674"]],
  ),
};
const BUYERS = {
  IT: party(
    "Officine Meccaniche Rossi S.p.A.",
    "IT",
    ["Via Roma", "10", "Bergamo", "24121"],
    [["IT_PIVA", "07643520567"]],
  ),
  PT: party(
    "Metalúrgica Douro, S.A.",
    "PT",
    ["Avenida da Boavista", "1200", "Porto", "4100-130"],
    [["PT_NIF", "501442600"]],
  ),
  ES: party(
    "Industrias Turia, S.A.",
    "ES",
    ["Avenida del Puerto", "45", "Valencia", "46023"],
    [["ES_NIF", "A58818501"]],
  ),
};
const RATES = { IT: "22", PT: "23", ES: "21" };
const UNITS = { IT: "Milano", PT: "Porto", ES: "Valencia" };
const CURRENCIES = { IT: "EUR", PT: "EUR", ES: "EUR" };
const ITEMS = [
  ["CAL-2026-0211", "Taratura di un calibro digitale 0–150 mm", 3, 4_850],
  ["CAL-2026-0212", "Taratura di un manometro 0–10 bar", 1, 12_900],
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
    provider: "fatture_in_cloud",
    channel: "fatture_in_cloud",
    environment: "production",
    status: "DELIVERED",
    format: "fatture-in-cloud-json",
    processingRule: null,
    recipientScheme: null,
    recipientIdentifier: null,
    fileName: "FAT-2026-0042.fatture-in-cloud-json",
    payloadSha256:
      "9f2b6c1e4d7a8b3c5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d",
    providerReference: "9001",
    providerStatus: "sdi:sent",
    providerStatusCode: "RC",
    responseReason: null,
    providerTaxCents: null,
    legalNumber: "12/A",
    legalStatus: "delivered",
    legalStatusCode: "RC",
    legalDetail: null,
    legalStatusAt: at("2026-12-14T09:40:00+01:00"),
    attempts: 1,
    nextAttemptAt: null,
    lastErrorCode: null,
    lastErrorProviderCode: null,
    lastErrorMessage: null,
    submittedAt: at("2026-12-14T09:12:00+01:00"),
    deliveredAt: at("2026-12-14T09:40:00+01:00"),
    respondedAt: null,
    paidAt: null,
    failedAt: null,
    createdAt: at("2026-12-14T09:11:58+01:00"),
    updatedAt: at("2026-12-14T09:40:00+01:00"),
    ...overrides,
  };
}

function channel(overrides) {
  return {
    channel: "fatture_in_cloud",
    provider: "fatture_in_cloud",
    connectionId: "c-fic",
    environment: "production",
    format: "fatture-in-cloud-json",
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

const IT_DOC = document("IT", 161, "FAT-2026-0042", [
  event(5007, "document.legal_invoice_delivered", "2026-12-14T09:40:00+01:00", {
    provider: "fatture_in_cloud",
    legalNumber: "12/A",
    providerStatusCode: "RC",
  }),
  event(5006, "document.legal_invoice_submitted", "2026-12-14T09:12:00+01:00", {
    provider: "fatture_in_cloud",
    legalNumber: "12/A",
    legalStatus: "pending",
  }),
  event(5005, "document.legal_invoice_queued", "2026-12-14T09:11:58+01:00", {
    provider: "fatture_in_cloud",
  }),
]);
const PT_DOC = document("PT", 162, "FAT-2026-0108", [
  event(5008, "document.legal_invoice_delivered", "2026-12-14T15:20:00Z", {
    provider: "moloni",
    legalNumber: "FT A2026/145",
  }),
]);
const PENDING_DOC = document("PT", 163, "FAT-2026-0109", []);
const ES_DOC = document("ES", 164, "FAC-2026-0031", [
  event(5009, "document.legal_invoice_delivered", "2026-12-15T11:02:00+01:00", {
    provider: "holded",
    legalNumber: "F260031",
  }),
]);

const DELIVERY = {
  it: deliveryOf({
    sellerCountry: "IT",
    currency: "EUR",
    taxCents: IT_DOC.detail.data.taxCents,
    publicBuyer: false,
    channels: [channel({ block: "already_sent" })],
    transmissions: [
      transmission({ providerTaxCents: IT_DOC.detail.data.taxCents }),
    ],
  }),
  pt: deliveryOf({
    sellerCountry: "PT",
    currency: "EUR",
    taxCents: PT_DOC.detail.data.taxCents,
    publicBuyer: false,
    channels: [
      channel({
        channel: "moloni",
        provider: "moloni",
        connectionId: "c-moloni",
        format: "moloni-json",
        block: "already_sent",
      }),
    ],
    transmissions: [
      transmission({
        id: 52,
        publicId: "2c1d6e3f-52bb-4d66-8a8f-3f7e9d1b2f52",
        provider: "moloni",
        channel: "moloni",
        format: "moloni-json",
        fileName: "FAT-2026-0108.moloni-json",
        providerReference: "9100",
        providerStatus: "closed",
        providerStatusCode: "1",
        providerTaxCents: PT_DOC.detail.data.taxCents,
        legalNumber: "FT A2026/145",
        legalStatus: "issued",
        legalStatusCode: null,
        legalDetail: "ATCUD JFQ4X7ZK-145",
        legalStatusAt: at("2026-12-14T15:20:00Z"),
        submittedAt: at("2026-12-14T15:20:00Z"),
        deliveredAt: at("2026-12-14T15:20:00Z"),
        createdAt: at("2026-12-14T15:19:58Z"),
        updatedAt: at("2026-12-14T15:20:00Z"),
      }),
    ],
  }),
  pending: deliveryOf({
    sellerCountry: "PT",
    currency: "EUR",
    taxCents: PENDING_DOC.detail.data.taxCents,
    publicBuyer: false,
    channels: [
      channel({
        channel: "moloni",
        provider: "moloni",
        connectionId: "c-moloni",
        format: "moloni-json",
        block: "mapping_missing",
        problems: ["series", "product", "VAT:standard:23"],
      }),
    ],
    transmissions: [],
  }),
  es: deliveryOf({
    sellerCountry: "ES",
    currency: "EUR",
    taxCents: ES_DOC.detail.data.taxCents,
    publicBuyer: false,
    channels: [
      channel({
        channel: "holded",
        provider: "holded",
        connectionId: "c-holded",
        format: "holded-json",
        block: "already_sent",
      }),
    ],
    transmissions: [
      transmission({
        id: 63,
        publicId: "3d2e7f40-63cc-4e77-9b90-4a8fae2c3a63",
        provider: "holded",
        channel: "holded",
        format: "holded-json",
        fileName: "FAC-2026-0031.holded-json",
        providerReference: "65f0aa21c4e8a1b2c3d4e5f6",
        providerStatus: "approved",
        providerStatusCode: "pending",
        providerTaxCents: ES_DOC.detail.data.taxCents,
        legalNumber: "F260031",
        legalStatus: "issued",
        legalStatusCode: null,
        legalDetail: "verifactu",
        legalStatusAt: at("2026-12-15T11:02:00+01:00"),
        submittedAt: at("2026-12-15T11:02:00+01:00"),
        deliveredAt: at("2026-12-15T11:02:00+01:00"),
        createdAt: at("2026-12-15T11:01:58+01:00"),
        updatedAt: at("2026-12-15T11:02:00+01:00"),
      }),
    ],
  }),
};

function connection(overrides) {
  return {
    id: "c-fic",
    unitId: 1,
    unitName: "Milano",
    provider: "fatture_in_cloud",
    channel: "fatture_in_cloud",
    environment: "production",
    status: "ACTIVE",
    config: {
      provider: "fatture_in_cloud",
      companyId: "108061",
      companies: [{ id: "108061", name: "Taratura Lombarda S.r.l." }],
      vatTypes: {
        "VAT:standard:22": "0",
        "VAT:reverse_charge:0": "21",
        "VAT:outside_scope:0": "6",
        "VAT:exempt:0": "12",
      },
      paymentMethod: "MP05",
      sendToSdi: true,
      splitPayment: true,
      stampDuty: true,
      subscriptionId: "SUB230",
    },
    secretHint: null,
    accountName: "Taratura Lombarda S.r.l.",
    webhookUrl: null,
    lastValidatedAt: at("2026-12-14T09:00:00Z"),
    lastValidationError: null,
    lastPolledAt: at("2026-12-15T14:50:00Z"),
    authorizationExpiresAt: at("2027-12-14T09:00:00Z"),
    openTransmissions: 2,
    failedTransmissions: 0,
    createdAt: at("2026-12-10T09:00:00Z"),
    ...overrides,
  };
}

const APP_STATES = [
  ["quickbooks_online", "quickbooks"],
  ["xero", "xero"],
  ["fatture_in_cloud", "fatture-in-cloud"],
  ["moloni", null],
].map(([provider, hook]) => ({
  provider,
  configured: true,
  redirectUri: `https://api.lab.example/api/einvoice-delivery/oauth/${provider}/callback`,
  webhookUrl: hook
    ? `https://api.lab.example/api/einvoice-delivery/webhooks/${hook}`
    : null,
}));

const overview = (data, units) =>
  delivery.einvoiceDeliveryEndpoints.listConnections.response.parse({
    data,
    oauthApps: APP_STATES,
    units,
  });

const unit = (name, country, providers) => [
  { id: 1, name, country, providers },
];

const SETTINGS = {
  it: overview(
    [connection({})],
    unit("Milano", "IT", ["billit", "storecove", "fatture_in_cloud"]),
  ),
  pt: overview(
    [
      connection({
        id: "c-moloni",
        unitName: "Porto",
        provider: "moloni",
        channel: "moloni",
        accountName: "Calibrações do Norte, Lda.",
        authorizationExpiresAt: at("2026-12-29T14:00:00Z"),
        config: {
          provider: "moloni",
          companyId: "5",
          companies: [{ id: "5", name: "Calibrações do Norte, Lda." }],
          invoiceSetId: "11",
          creditNoteSetId: "12",
          productReference: "CALIB",
          productId: "77",
          maturityDateId: "3",
          paymentMethodId: "4",
          taxes: { "VAT:standard:23": "1" },
          exemptions: {
            "VAT:reverse_charge:0": "M40",
            "VAT:outside_scope:0": "M99",
          },
          closeDocuments: true,
        },
      }),
    ],
    unit("Porto", "PT", ["billit", "storecove", "moloni"]),
  ),
  es: overview(
    [
      connection({
        id: "c-holded",
        unitName: "Valencia",
        provider: "holded",
        channel: "holded",
        accountName: null,
        secretHint: "9f3a",
        webhookUrl:
          "https://api.lab.example/api/einvoice-delivery/webhooks/6c1e8f2a-0000-4000-8000-000000000001",
        authorizationExpiresAt: null,
        config: {
          provider: "holded",
          invoiceSeriesId: "series-f",
          creditNoteSeriesId: "series-r",
          taxes: {
            "VAT:standard:21": "s_iva_21",
            "VAT:reverse_charge:0": "s_iva_0_intra",
            "VAT:outside_scope:0": "s_iva_0_extra",
          },
          approveDocuments: true,
          webhookId: "wh1",
        },
      }),
    ],
    unit("Valencia", "ES", ["billit", "storecove", "holded"]),
  ),
};

const legalOptions = (data) =>
  delivery.einvoiceDeliveryEndpoints.getLegalInvoiceOptions.response.parse({
    data: {
      companies: [],
      taxCodes: [],
      exemptions: [],
      invoiceSeries: [],
      creditNoteSeries: [],
      maturityDates: [],
      paymentMethods: [],
      ...data,
    },
  });

const OPTIONS = {
  it: legalOptions({
    companies: [{ id: "108061", name: "Taratura Lombarda S.r.l." }],
    taxKeys: [
      "VAT:standard:22",
      "VAT:reverse_charge:0",
      "VAT:outside_scope:0",
      "VAT:exempt:0",
    ],
    taxCodes: [
      { id: "0", name: "22% · Ordinaria", ratePercent: "22", nature: null },
      { id: "21", name: "0% · N6.9 · Inversione contabile", ratePercent: "0", nature: "N6.9" },
      { id: "6", name: "0% · N2.1 · Non soggetta", ratePercent: "0", nature: "N2.1" },
      { id: "12", name: "0% · N4 · Esente", ratePercent: "0", nature: "N4" },
    ],
  }),
  pt: legalOptions({
    companies: [{ id: "5", name: "Calibrações do Norte, Lda." }],
    taxKeys: ["VAT:standard:23", "VAT:reverse_charge:0", "VAT:outside_scope:0"],
    taxCodes: [
      { id: "1", name: "IVA · 23% · PT", ratePercent: "23", nature: null },
      { id: "2", name: "IVA · 13% · PT", ratePercent: "13", nature: null },
      { id: "3", name: "IVA · 6% · PT", ratePercent: "6", nature: null },
    ],
    exemptions: [
      { id: "M40", name: "M40 · Autoliquidação" },
      { id: "M99", name: "M99 · Não sujeito ou não tributado" },
    ],
    invoiceSeries: [{ id: "11", name: "A2026" }],
    creditNoteSeries: [{ id: "12", name: "NC2026" }],
    maturityDates: [{ id: "3", name: "30 dias" }],
    paymentMethods: [{ id: "4", name: "Transferência bancária" }],
  }),
  es: legalOptions({
    taxKeys: ["VAT:standard:21", "VAT:reverse_charge:0", "VAT:outside_scope:0"],
    taxCodes: [
      { id: "s_iva_21", name: "IVA 21% · 21%", ratePercent: "21", nature: null },
      { id: "s_iva_0_intra", name: "IVA 0% intracomunitario · 0%", ratePercent: "0", nature: null },
      { id: "s_iva_0_extra", name: "IVA 0% exportación · 0%", ratePercent: "0", nature: null },
    ],
    invoiceSeries: [{ id: "series-f", name: "Facturas · F[YY]%%%%" }],
    creditNoteSeries: [{ id: "series-r", name: "Rectificativas · R[YY]%%%%" }],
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
    timezoneId: "Europe/Rome",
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
const settingsSection = (page, provider) =>
  page
    .locator("section#einvoice-delivery > div > section")
    .filter({ has: page.getByRole("heading", { name: provider, exact: true }) })
    .first();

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
    name: "fatura-legal-italia-conexao",
    url: SETTINGS_URL,
    fixtures: [
      [exact("/api/einvoice-delivery/connections"), SETTINGS.it],
      [
        exact("/api/einvoice-delivery/connections/c-fic/legal-invoice-options"),
        OPTIONS.it,
      ],
    ],
    region: async (page) => {
      await page.getByText("N6.9").first().waitFor();
      return settingsSection(page, "Fatture in Cloud");
    },
  },
  {
    name: "fatura-legal-portugal-conexao",
    url: SETTINGS_URL,
    fixtures: [
      [exact("/api/einvoice-delivery/connections"), SETTINGS.pt],
      [
        exact(
          "/api/einvoice-delivery/connections/c-moloni/legal-invoice-options",
        ),
        OPTIONS.pt,
      ],
    ],
    region: async (page) => {
      await page.getByText("M40").first().waitFor();
      return settingsSection(page, "Moloni");
    },
  },
  {
    name: "fatura-legal-espanha-conexao",
    url: SETTINGS_URL,
    fixtures: [
      [exact("/api/einvoice-delivery/connections"), SETTINGS.es],
      [
        exact(
          "/api/einvoice-delivery/connections/c-holded/legal-invoice-options",
        ),
        OPTIONS.es,
      ],
    ],
    region: async (page) => {
      await page.getByText("IVA 21%").first().waitFor();
      return settingsSection(page, "Holded");
    },
  },
  {
    name: "fatura-legal-italia-documento",
    url: `/dashboard/finance/documents/${IT_DOC.publicId}`,
    fixtures: documentFixtures(IT_DOC, DELIVERY.it),
    region: async (page) => {
      await deliverySection(page).getByText("12/A").waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "fatura-legal-portugal-documento",
    url: `/dashboard/finance/documents/${PT_DOC.publicId}`,
    fixtures: documentFixtures(PT_DOC, DELIVERY.pt),
    region: async (page) => {
      await deliverySection(page).getByText("FT A2026/145").waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "fatura-legal-espanha-documento",
    url: `/dashboard/finance/documents/${ES_DOC.publicId}`,
    fixtures: documentFixtures(ES_DOC, DELIVERY.es),
    region: async (page) => {
      await deliverySection(page).getByText("F260031").waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "fatura-legal-mapeamento-pendente",
    url: `/dashboard/finance/documents/${PENDING_DOC.publicId}`,
    fixtures: documentFixtures(PENDING_DOC, DELIVERY.pending),
    region: async (page) => {
      await deliverySection(page).getByText("Moloni").first().waitFor();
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
    const path = join(tmpdir(), `capture-legal-invoice-${shot.name}.png`);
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
