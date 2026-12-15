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
const CLOCK = new Date("2026-12-15T09:00:00-06:00");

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
  PL: party(
    "Laboratorium Wzorcujące Przykład Sp. z o.o.",
    "PL",
    ["ul. Przemysłowa", "15", "Kraków", "30-701"],
    [["PL_NIP", "2234567895"]],
  ),
  MX: party(
    "ESCUELA KEMPER URGATE",
    "MX",
    ["Av. Paseo de la Reforma", "222", "Ciudad de México", "42501"],
    [["MX_RFC", "EKU9003173C9"]],
  ),
};
const BUYERS = {
  PL: party(
    "Zakłady Pomiarowe Przykład S.A.",
    "PL",
    ["al. Jerozolimskie", "100", "Warszawa", "00-807"],
    [["PL_NIP", "5260250274"]],
  ),
  MX: party(
    "UNIVERSIDAD ROBOTICA ESPAÑOLA",
    "MX",
    ["Calle Norte", "10", "Monterrey", "86991"],
    [["MX_RFC", "URE180429TM6"]],
  ),
};
const SETUP = {
  PL: { rate: "23", taxType: "VAT", currency: "PLN", unit: "Kraków" },
  MX: { rate: "16", taxType: "IVA", currency: "MXN", unit: "Monterrey" },
};
const ITEMS = {
  PL: [
    ["CAL-2026-0211", "Wzorcowanie suwmiarki cyfrowej 0–150 mm", 3, 18_500],
    ["CAL-2026-0212", "Wzorcowanie manometru 0–10 bar", 1, 42_000],
  ],
  MX: [
    ["CAL-2026-0311", "Calibración de vernier digital 0–150 mm", 3, 85_000],
    ["CAL-2026-0312", "Calibración de manómetro 0–10 bar", 1, 129_000],
  ],
};

function document(country, id, number, audit, receipts = []) {
  const setup = SETUP[country];
  const taxes = [
    {
      taxType: setup.taxType,
      category: "standard",
      ratePercent: setup.rate,
      jurisdiction: country,
      exemptionReasonCode: null,
      exemptionText: null,
    },
  ];
  const items = ITEMS[country];
  const totals = tax.computeBillingTotals({
    items: items.map(([, , quantity, unit]) => ({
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
    unitName: setup.unit,
    agreementId: null,
    documentNumber: number,
    status: "ISSUED",
    issueDate: at("2026-12-14T00:00:00Z"),
    dueDate: at("2027-01-13T00:00:00Z"),
    currency: setup.currency,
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
    buyerReference: null,
    purchaseOrderReference: null,
    taxSummary: totals.summary,
    taxWarnings: [],
    taxCodes: [],
    notes: null,
    exportStatus: "NOT_EXPORTED",
    exportedAt: null,
    createdAt: at("2026-12-14T09:00:00-06:00"),
    updatedAt: at("2026-12-14T09:05:00-06:00"),
    voidReason: null,
    items: items.map(([job, description, quantity, unit], index) => ({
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
        status: receipts.length > 0 ? "PARTIALLY_PAID" : "OPEN",
        dueDate: at("2027-01-13T00:00:00Z"),
        amountCents: totals.totalCents,
        currency: setup.currency,
        paidAt: null,
        paymentMethod: null,
        paymentReference: null,
      },
    ],
    receipts,
    audit: [
      ...audit,
      {
        id: 5000,
        action: "document.issue",
        changes: null,
        reason: null,
        performedBy: "user-admin",
        performedAt: at("2026-12-14T09:05:00-06:00"),
      },
    ],
  };
  return {
    id,
    publicId,
    totals,
    detail: finance.financeEndpoints.getDocument.response.parse({ data }),
    credit: credit.creditNoteEndpoints.getDocumentCredit.response.parse({
      data: {
        documentId: id,
        documentNumber: number,
        sellerCountry: country,
        rule: {
          allowed: true,
          instrument: "credit_statement",
          series: country === "PL" ? "KOR" : "NC",
          voidIssued: true,
        },
        creditable: true,
        block: null,
        fullAvailable: true,
        currency: setup.currency,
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

const KSEF_NUMBER = "2234567895-20261214-0100001AF629-AF";
const UUID = "E710E588-269D-421E-81C3-2B77F58C31AA";

function transmission(overrides) {
  return {
    id: 61,
    publicId: "2c1d6e3f-52bb-4d66-9c8f-3a7e9d1b2f61",
    subject: "invoice",
    paymentReceiptId: null,
    provider: "ksef",
    channel: "ksef",
    environment: "production",
    status: "CLEARED",
    format: "ksef-fa3",
    processingRule: null,
    recipientScheme: null,
    recipientIdentifier: null,
    fileName: "FV-2026-0042.xml",
    payloadSha256:
      "3b7f1c9e2d4a6b8c0e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d5e7f9a1b3c5d",
    providerReference:
      "20261214-SO-2C3E6C8000-B675CF5D68-07/20261214-EE-319D7EE000-B67F415CDC-2C",
    providerStatus: "Sukces",
    providerStatusCode: "200",
    responseReason: null,
    attempts: 1,
    nextAttemptAt: null,
    lastErrorCode: null,
    lastErrorProviderCode: null,
    lastErrorMessage: null,
    submittedAt: at("2026-12-14T09:12:00+01:00"),
    deliveredAt: null,
    respondedAt: null,
    paidAt: null,
    failedAt: null,
    sendOptions: null,
    clearanceNumber: KSEF_NUMBER,
    clearanceAt: at("2026-12-14T09:12:09+01:00"),
    verificationUrl:
      "https://qr.ksef.mf.gov.pl/invoice/2234567895/14-12-2026/UtQp9Gpc51y-u3xApZjIjgkpZ01js-J8KflSPW8WzIE",
    hasReceipt: true,
    cancelReason: null,
    cancelReplacement: null,
    cancelRequestedAt: null,
    cancelledAt: null,
    providerTaxCents: null,
    legalNumber: null,
    legalStatus: null,
    legalStatusCode: null,
    legalDetail: null,
    legalStatusAt: null,
    createdAt: at("2026-12-14T09:11:58+01:00"),
    updatedAt: at("2026-12-14T09:13:00+01:00"),
    ...overrides,
  };
}
function channel(overrides) {
  return {
    channel: "ksef",
    provider: "ksef",
    connectionId: "c-ksef",
    environment: "production",
    format: "ksef-fa3",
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
    data: {
      cfdiDefaults: null,
      payments: [],
      currency: data.sellerCountry === "PL" ? "PLN" : "MXN",
      taxCents: 0,
      ...data,
    },
  });

const PL_DOC = document("PL", 241, "FV-2026-0042", [
  event(6003, "document.einvoice_cleared", "2026-12-14T09:13:00+01:00", {
    provider: "ksef",
    clearanceNumber: KSEF_NUMBER,
  }),
  event(6002, "document.einvoice_submitted", "2026-12-14T09:12:00+01:00", {
    provider: "ksef",
  }),
  event(6001, "document.einvoice_queued", "2026-12-14T09:11:58+01:00", {
    provider: "ksef",
  }),
]);
const MX_RECEIPTS = [];
const MX_DOC = document(
  "MX",
  242,
  "FAC-2026-0187",
  [
    event(6013, "document.einvoice_cleared", "2026-12-14T10:14:30-06:00", {
      provider: "sw_sapien",
      clearanceNumber: UUID,
    }),
    event(6012, "document.einvoice_queued", "2026-12-14T10:14:28-06:00", {
      provider: "sw_sapien",
    }),
  ],
  MX_RECEIPTS,
);
const CFDI_OPTIONS = {
  kind: "cfdi",
  receiverTaxRegime: "601",
  use: "G03",
  paymentMethod: "PPD",
  paymentForm: "99",
};
const cfdiTransmission = (overrides) =>
  transmission({
    id: 62,
    provider: "sw_sapien",
    channel: "cfdi",
    format: "cfdi-4.0",
    fileName: "FAC-2026-0187.xml",
    providerReference: UUID,
    providerStatus: "Vigente · Cancelable con aceptación",
    providerStatusCode: "S - Comprobante obtenido satisfactoriamente.",
    sendOptions: CFDI_OPTIONS,
    clearanceNumber: UUID,
    clearanceAt: at("2026-12-14T10:14:30-06:00"),
    verificationUrl: `https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=${UUID}&re=EKU9003173C9&rr=URE180429TM6&tt=4454.40&fe=IJKLMNOP`,
    submittedAt: at("2026-12-14T10:14:29-06:00"),
    createdAt: at("2026-12-14T10:14:28-06:00"),
    updatedAt: at("2026-12-14T10:14:30-06:00"),
    ...overrides,
  });
const DELIVERY = {
  pl: deliveryOf({
    sellerCountry: "PL",
    publicBuyer: false,
    channels: [channel({ block: "already_sent" })],
    transmissions: [transmission({})],
  }),
  mx: deliveryOf({
    sellerCountry: "MX",
    publicBuyer: false,
    channels: [
      channel({
        channel: "cfdi",
        provider: "sw_sapien",
        connectionId: "c-cfdi",
        format: "cfdi-4.0",
        block: "already_sent",
      }),
    ],
    transmissions: [cfdiTransmission({})],
    payments: [
      {
        receiptId: 901,
        receivedAt: at("2026-12-20T12:00:00-06:00"),
        amountCents: 232_000,
        installmentNumber: 1,
        method: "BANK_TRANSFER",
        transmissions: [
          cfdiTransmission({
            id: 63,
            subject: "payment",
            paymentReceiptId: 901,
            format: "cfdi-4.0-pagos-2.0",
            fileName: "FAC-2026-0187-P1.xml",
            clearanceNumber: "A29C3936-89A6-4BFD-AC82-B41DA2C51AA4",
          }),
        ],
      },
      {
        receiptId: 902,
        receivedAt: at("2027-01-10T12:00:00-06:00"),
        amountCents: 213_440,
        installmentNumber: 1,
        method: "BANK_TRANSFER",
        transmissions: [],
      },
    ],
  }),
  mxSend: deliveryOf({
    sellerCountry: "MX",
    publicBuyer: false,
    channels: [
      channel({
        channel: "cfdi",
        provider: "sw_sapien",
        connectionId: "c-cfdi",
        format: "cfdi-4.0",
      }),
    ],
    transmissions: [],
    cfdiDefaults: {
      kind: "cfdi",
      receiverTaxRegime: "601",
      use: "G03",
      paymentMethod: "PPD",
      paymentForm: "99",
    },
  }),
};
function connection(overrides) {
  return {
    id: "c-ksef",
    unitId: 1,
    unitName: "Kraków",
    provider: "ksef",
    channel: "ksef",
    environment: "production",
    status: "ACTIVE",
    config: { provider: "ksef", nip: "2234567895", taxpayerSize: "standard" },
    secretHint: "9c4e",
    accountName: "NIP 2234567895",
    webhookUrl: null,
    lastValidatedAt: at("2026-12-14T08:55:00+01:00"),
    lastValidationError: null,
    lastPolledAt: null,
    authorizationExpiresAt: null,
    csd: null,
    openTransmissions: 0,
    failedTransmissions: 0,
    createdAt: at("2026-12-01T10:00:00+01:00"),
    ...overrides,
  };
}
const overview = (data) =>
  delivery.einvoiceDeliveryEndpoints.listConnections.response.parse(data);
const SETTINGS = {
  pl: overview({
    data: [connection({})],
    units: [
      {
        id: 1,
        name: "Kraków",
        country: "PL",
        providers: ["billit", "storecove", "ksef"],
      },
    ],
    oauthApps: [],
  }),
  mx: overview({
    data: [
      connection({
        id: "c-cfdi",
        unitName: "Monterrey",
        provider: "sw_sapien",
        channel: "cfdi",
        config: {
          provider: "sw_sapien",
          authMode: "token",
          rfc: "EKU9003173C9",
          issuerName: "ESCUELA KEMPER URGATE",
          taxRegime: "601",
          expeditionPostalCode: "42501",
          productCode: "81141504",
          unitCode: "E48",
          series: "CF",
          timeZone: "America/Monterrey",
        },
        secretHint: "T0k3",
        accountName: "EKU9003173C9 · 9284",
        csd: {
          certificateNumber: "30001000000500003416",
          validFrom: at("2023-05-18T11:43:51Z"),
          validUntil: at("2027-05-18T11:43:51Z"),
        },
        openTransmissions: 0,
        failedTransmissions: 0,
      }),
    ],
    units: [
      { id: 1, name: "Monterrey", country: "MX", providers: ["sw_sapien"] },
    ],
    oauthApps: [],
  }),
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
    timezoneId: "Europe/Brussels",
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
const main = (page) => page.locator("main").first();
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
    name: "fatura-nacional-ksef-conexao",
    url: SETTINGS_URL,
    fixtures: [[exact("/api/einvoice-delivery/connections"), SETTINGS.pl]],
    region: async (page) => {
      await page.getByText("NIP 2234567895").first().waitFor();
      return settingsSection(page);
    },
  },
  {
    name: "fatura-nacional-cfdi-conexao",
    url: SETTINGS_URL,
    fixtures: [[exact("/api/einvoice-delivery/connections"), SETTINGS.mx]],
    region: async (page) => {
      await page.getByText("30001000000500003416").first().waitFor();
      return settingsSection(page);
    },
  },
  {
    name: "fatura-nacional-ksef-documento",
    url: `/dashboard/finance/documents/${PL_DOC.publicId}`,
    fixtures: documentFixtures(PL_DOC, DELIVERY.pl),
    region: async (page) => {
      await deliverySection(page).getByText(KSEF_NUMBER).first().waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "fatura-nacional-cfdi-documento",
    url: `/dashboard/finance/documents/${MX_DOC.publicId}`,
    fixtures: documentFixtures(MX_DOC, DELIVERY.mx),
    region: async (page) => {
      await deliverySection(page).getByText(UUID).first().waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "fatura-nacional-cfdi-timbrar",
    url: `/dashboard/finance/documents/${MX_DOC.publicId}`,
    fixtures: documentFixtures(MX_DOC, DELIVERY.mxSend),
    region: async (page) => {
      const button = deliverySection(page).getByRole("button", {
        name: /Timbrar o CFDI|Stamp the CFDI/,
      });
      await button.click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      return dialog;
    },
  },
  {
    name: "fatura-nacional-cfdi-cancelar",
    url: `/dashboard/finance/documents/${MX_DOC.publicId}`,
    fixtures: documentFixtures(MX_DOC, DELIVERY.mx),
    region: async (page) => {
      await deliverySection(page)
        .getByRole("button", {
          name: /Pedir cancelamento|Request cancellation/,
        })
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      return dialog;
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
    const path = join(tmpdir(), `capture-clearance-${shot.name}.png`);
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
