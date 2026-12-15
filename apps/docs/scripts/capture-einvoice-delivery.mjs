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
const CLOCK = new Date("2026-12-15T15:00:00+01:00");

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
  BE: party(
    "Kalibratie Voorbeeld BV",
    "BE",
    ["Meetstraat", "4", "Gent", "9000"],
    [
      ["BE_KBO", "0403170701"],
      ["EU_VAT", "BE0403170701"],
    ],
  ),
  FR: party(
    "Métrologie Exemple SAS",
    "FR",
    ["Rue des Étalons", "18", "Lyon", "69007"],
    [
      ["FR_SIREN", "732829320"],
      ["EU_VAT", "FR44732829320"],
    ],
  ),
  DE: party(
    "Kalibrierlabor Muster GmbH",
    "DE",
    ["Messweg", "12", "Berlin", "10115"],
    [["EU_VAT", "DE811907980"]],
  ),
};
const BUYERS = {
  BE: party(
    "Pharma Voorbeeld NV",
    "BE",
    ["Industrieweg", "7", "Antwerpen", "2000"],
    [
      ["BE_KBO", "0437299999"],
      ["EU_VAT", "BE0437299999"],
    ],
  ),
  FR: party(
    "Aéro Composants SA",
    "FR",
    ["Avenue de l'Aviation", "4", "Toulouse", "31000"],
    [
      ["FR_SIREN", "404833048"],
      ["EU_VAT", "FR83404833048"],
    ],
  ),
  DE: party(
    "Landesamt für Messwesen",
    "DE",
    ["Behördenallee", "1", "Potsdam", "14467"],
    [],
    "public_body",
  ),
};
const RATES = { BE: "21", FR: "20", DE: "19" };
const UNITS = { BE: "Gent", FR: "Lyon", DE: "Berlin" };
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
    currency: "EUR",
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
    buyerReference: country === "DE" ? "04011000-12345-34" : "PO-2026-118",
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
        currency: "EUR",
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
          series: country === "DE" ? "RK" : "NC",
          voidIssued: false,
        },
        creditable: true,
        block: null,
        fullAvailable: true,
        currency: "EUR",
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
    provider: "billit",
    channel: "peppol",
    environment: "production",
    status: "DELIVERED",
    format: "peppol-bis",
    processingRule: null,
    recipientScheme: "0208",
    recipientIdentifier: "0437299999",
    fileName: "FAT-2026-0042.peppol-bis.xml",
    payloadSha256:
      "9f2b6c1e4d7a8b3c5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d",
    providerReference: "987654",
    providerStatus: "Delivered",
    providerStatusCode: "Delivered",
    responseReason: null,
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
    channel: "peppol",
    provider: "billit",
    connectionId: "c-peppol",
    environment: "production",
    format: "peppol-bis",
    processingRule: null,
    recipientScheme: "0208",
    recipientIdentifier: "0437299999",
    block: null,
    problems: [],
    ...overrides,
  };
}

const deliveryOf = (data) =>
  delivery.einvoiceDeliveryEndpoints.getDocumentDelivery.response.parse({
    data,
  });

const BE_DOC = document("BE", 141, "FAT-2026-0042", [
  event(5005, "document.einvoice_accepted", "2026-12-15T10:02:00+01:00", {
    provider: "billit",
    providerStatusCode: "AP",
  }),
  event(5004, "document.einvoice_delivered", "2026-12-14T09:14:00+01:00", {
    provider: "billit",
    providerStatusCode: "Delivered",
  }),
  event(5003, "document.einvoice_submitted", "2026-12-14T09:12:00+01:00", {
    provider: "billit",
  }),
  event(5002, "document.einvoice_queued", "2026-12-14T09:11:58+01:00", {
    provider: "billit",
  }),
]);
const FAILED_DOC = document("BE", 142, "FAT-2026-0043", [
  event(
    5012,
    "document.einvoice_failed",
    "2026-12-15T11:20:00+01:00",
    { provider: "billit", providerCode: "0208:0712345678" },
    "O cliente não recebe faturas eletrônicas por este canal com o identificador informado.",
  ),
]);
const FR_DOC = document("FR", 143, "F-2026-0318", [
  event(5022, "document.einvoice_in_review", "2026-12-15T09:40:00+01:00", {
    provider: "pennylane",
    providerStatusCode: "207",
  }),
  event(5021, "document.einvoice_delivered", "2026-12-12T16:05:00+01:00", {
    provider: "pennylane",
    providerStatusCode: "200",
  }),
]);
const DE_DOC = document("DE", 144, "RE-2026-0077", [
  event(5032, "document.einvoice_delivered", "2026-12-10T08:30:00+01:00", {
    provider: "lexware_office",
  }),
]);

const DELIVERY = {
  be: deliveryOf({
    sellerCountry: "BE",
    publicBuyer: false,
    channels: [channel({ block: "already_sent" })],
    transmissions: [
      transmission({
        status: "ACCEPTED",
        providerStatus: "Accepted",
        providerStatusCode: "AP",
        respondedAt: at("2026-12-15T10:02:00+01:00"),
      }),
    ],
  }),
  failed: deliveryOf({
    sellerCountry: "BE",
    publicBuyer: false,
    channels: [channel({ recipientIdentifier: "0712345678" })],
    transmissions: [
      transmission({
        id: 42,
        status: "FAILED",
        fileName: "FAT-2026-0043.peppol-bis.xml",
        recipientIdentifier: "0712345678",
        providerReference: null,
        providerStatus: null,
        providerStatusCode: null,
        submittedAt: null,
        deliveredAt: null,
        failedAt: at("2026-12-15T11:20:00+01:00"),
        lastErrorCode: "recipient_not_registered",
        lastErrorProviderCode: "0208:0712345678",
        lastErrorMessage:
          "The participant is not registered in the Peppol directory.",
      }),
    ],
  }),
  fr: deliveryOf({
    sellerCountry: "FR",
    publicBuyer: false,
    channels: [
      channel({
        provider: null,
        connectionId: null,
        environment: null,
        format: null,
        recipientScheme: null,
        recipientIdentifier: null,
        block: "not_connected",
      }),
      channel({
        channel: "fr_platform",
        provider: "pennylane",
        connectionId: "c-pa",
        format: "en16931-cii",
        processingRule: "B2B",
        recipientScheme: null,
        recipientIdentifier: null,
        block: "already_sent",
      }),
    ],
    transmissions: [
      transmission({
        id: 43,
        provider: "pennylane",
        channel: "fr_platform",
        status: "IN_REVIEW",
        format: "en16931-cii",
        processingRule: "B2B",
        recipientScheme: null,
        recipientIdentifier: null,
        fileName: "F-2026-0318.en16931-cii.xml",
        providerReference: "flw_01JF8Q3T7K2M9",
        providerStatus: "En litige",
        providerStatusCode: "207",
        responseReason: "Numéro de commande absent",
        respondedAt: at("2026-12-15T09:40:00+01:00"),
      }),
    ],
  }),
  de: deliveryOf({
    sellerCountry: "DE",
    publicBuyer: true,
    channels: [
      channel({
        provider: null,
        connectionId: null,
        environment: null,
        format: null,
        recipientScheme: null,
        recipientIdentifier: null,
        block: "not_connected",
      }),
      channel({
        channel: "lexware_office",
        provider: "lexware_office",
        connectionId: "c-lexware",
        format: "xrechnung-ubl",
        recipientScheme: null,
        recipientIdentifier: null,
        block: "already_sent",
      }),
      channel({
        channel: "datev",
        provider: "datev",
        connectionId: "c-datev",
        format: null,
        recipientScheme: null,
        recipientIdentifier: null,
        block: "export_only",
      }),
    ],
    transmissions: [
      transmission({
        id: 44,
        provider: "lexware_office",
        channel: "lexware_office",
        status: "DELIVERED",
        format: "lexware-voucher",
        recipientScheme: null,
        recipientIdentifier: null,
        fileName: "RE-2026-0077.xrechnung-ubl.xml",
        providerReference: "2b4f6a8c-1d3e-4f5a-9b7c-0e2d4f6a8b1c",
        providerStatus: "open",
        providerStatusCode: null,
      }),
    ],
  }),
};

function connection(overrides) {
  return {
    id: "c-peppol",
    unitId: 1,
    unitName: "Gent",
    provider: "billit",
    channel: "peppol",
    environment: "production",
    status: "ACTIVE",
    config: { provider: "billit", partyId: "4242" },
    secretHint: "7Q2k",
    accountName: "Kalibratie Voorbeeld BV",
    webhookUrl: null,
    lastValidatedAt: at("2026-12-14T08:55:00+01:00"),
    lastValidationError: null,
    lastPolledAt: null,
    openTransmissions: 2,
    failedTransmissions: 1,
    createdAt: at("2026-12-01T10:00:00+01:00"),
    ...overrides,
  };
}

const overview = (data) =>
  delivery.einvoiceDeliveryEndpoints.listConnections.response.parse(data);

const SETTINGS = {
  be: overview({
    data: [connection({})],
    units: [
      {
        id: 1,
        name: "Gent",
        country: "BE",
        providers: ["billit", "storecove"],
      },
    ],
  }),
  fr: overview({
    data: [
      connection({
        id: "c-pa",
        unitName: "Lyon",
        provider: "pennylane",
        channel: "fr_platform",
        config: { provider: "pennylane" },
        secretHint: "x9Fa",
        accountName: null,
        openTransmissions: 3,
        failedTransmissions: 0,
      }),
    ],
    units: [
      {
        id: 1,
        name: "Lyon",
        country: "FR",
        providers: ["billit", "storecove", "pennylane", "afnor_pa"],
      },
    ],
  }),
  de: overview({
    data: [
      connection({
        id: "c-lexware",
        unitName: "Berlin",
        provider: "lexware_office",
        channel: "lexware_office",
        config: {
          provider: "lexware_office",
          categories: {
            domestic: "8f8664a0-fd86-11e1-a21f-0800200c9a66",
            reverseCharge: "9075a4e3-66de-4795-a016-3889feca0d20",
            export: "ef5b1a6e-f690-4004-9a19-91276348894f",
            exempt: null,
          },
          attachEInvoice: true,
        },
        secretHint: "a7Lw",
        accountName: "Kalibrierlabor Muster GmbH",
        openTransmissions: 1,
        failedTransmissions: 0,
      }),
      connection({
        id: "c-datev",
        unitName: "Berlin",
        provider: "datev",
        channel: "datev",
        config: {
          provider: "datev",
          consultantNumber: "29098",
          clientNumber: "55003",
          fiscalYearStartMonth: 1,
          accountLength: 4,
          chart: "SKR03",
          debtorAccount: "10000",
          revenueAccounts: {
            domestic: "8400",
            reducedRate: "8300",
            reverseCharge: "8337",
            export: "8338",
            exempt: "8100",
          },
          includeEInvoices: true,
        },
        secretHint: null,
        accountName: null,
        lastValidatedAt: at("2026-12-01T10:00:00+01:00"),
        openTransmissions: 0,
        failedTransmissions: 0,
      }),
    ],
    units: [
      {
        id: 1,
        name: "Berlin",
        country: "DE",
        providers: ["billit", "storecove", "lexware_office", "datev"],
      },
    ],
  }),
};
const LEXWARE_CATEGORIES =
  delivery.einvoiceDeliveryEndpoints.listLexwareCategories.response.parse({
    data: [
      {
        id: "8f8664a0-fd86-11e1-a21f-0800200c9a66",
        name: "Dienstleistungen",
        groupName: "Einnahmen",
      },
      {
        id: "9075a4e3-66de-4795-a016-3889feca0d20",
        name: "Innergemeinschaftliche Dienstleistung",
        groupName: "Einnahmen",
      },
      {
        id: "ef5b1a6e-f690-4004-9a19-91276348894f",
        name: "Dienstleistungen an Drittländer",
        groupName: "Einnahmen",
      },
    ],
  });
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
    name: "fatura-eletronica-peppol-conexao",
    url: SETTINGS_URL,
    fixtures: [[exact("/api/einvoice-delivery/connections"), SETTINGS.be]],
    region: async (page) => {
      await page.getByText("Kalibratie Voorbeeld BV").first().waitFor();
      return settingsSection(page);
    },
  },
  {
    name: "fatura-eletronica-franca-conexao",
    url: SETTINGS_URL,
    fixtures: [[exact("/api/einvoice-delivery/connections"), SETTINGS.fr]],
    region: async (page) => {
      await page.getByText("Pennylane").first().waitFor();
      return settingsSection(page);
    },
  },
  {
    name: "fatura-eletronica-alemanha-conexao",
    url: SETTINGS_URL,
    fixtures: [
      [exact("/api/einvoice-delivery/connections"), SETTINGS.de],
      [
        exact(
          "/api/einvoice-delivery/connections/c-lexware/lexware-categories",
        ),
        LEXWARE_CATEGORIES,
      ],
    ],
    region: async (page) => {
      await page
        .getByText("29098")
        .first()
        .waitFor()
        .catch(() => undefined);
      await page.getByText("Dienstleistungen").first().waitFor();
      return settingsSection(page);
    },
  },
  {
    name: "fatura-eletronica-documento",
    url: `/dashboard/finance/documents/${BE_DOC.publicId}`,
    fixtures: documentFixtures(BE_DOC, DELIVERY.be),
    region: async (page) => {
      await deliverySection(page).getByText("987654").waitFor();
      return main(page);
    },
  },
  {
    name: "fatura-eletronica-falha",
    url: `/dashboard/finance/documents/${FAILED_DOC.publicId}`,
    fixtures: documentFixtures(FAILED_DOC, DELIVERY.failed),
    region: async (page) => {
      await deliverySection(page).getByText("0208:0712345678 ·").waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "fatura-eletronica-franca-documento",
    url: `/dashboard/finance/documents/${FR_DOC.publicId}`,
    fixtures: documentFixtures(FR_DOC, DELIVERY.fr),
    region: async (page) => {
      await deliverySection(page).getByText("flw_01JF8Q3T7K2M9").waitFor();
      return deliverySection(page);
    },
  },
  {
    name: "fatura-eletronica-xrechnung",
    url: `/dashboard/finance/documents/${DE_DOC.publicId}`,
    fixtures: documentFixtures(DE_DOC, DELIVERY.de),
    region: async (page) => {
      await deliverySection(page).getByText("XRechnung").first().waitFor();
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
    const path = join(tmpdir(), `capture-einvoice-delivery-${shot.name}.png`);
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
