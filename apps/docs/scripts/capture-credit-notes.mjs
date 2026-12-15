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

function party(name, country, address, identifiers) {
  return {
    name,
    legalName: name,
    kind: "company",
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

const LAB = party(
  "Métrologie Exemple SAS",
  "FR",
  ["Rue des Étalons", "18", "Lyon", "69007"],
  [
    ["FR_SIREN", "732829320"],
    ["EU_VAT", "FR44732829320"],
  ],
);
const BUYER = party(
  "Aéro Composants SA",
  "FR",
  ["Avenue de l'Aviation", "4", "Toulouse", "31000"],
  [["EU_VAT", "FR83404833048"]],
);
const ITEMS = [
  ["CAL-2026-0211", "Étalonnage pied à coulisse 0–150 mm", 3, 4_850],
  ["CAL-2026-0212", "Étalonnage manomètre 0–10 bar", 1, 12_900],
  ["CAL-2026-0213", "Déplacement sur site", 1, 7_500],
];
const VAT_20 = [
  {
    taxType: "VAT",
    category: "standard",
    ratePercent: "20",
    jurisdiction: "FR",
    exemptionReasonCode: null,
    exemptionText: null,
  },
];
const MENTIONS = tax.documentLegalMentions({
  sellerCountry: "FR",
  categories: ["standard"],
  exemptionTexts: [],
  overrides: {},
});

const totals = tax.computeBillingTotals({
  items: ITEMS.map(([, , quantity, unit]) => ({
    amountCents: quantity * unit,
    taxes: VAT_20,
  })),
  discountCents: 2_500,
});

const DOCUMENT_ID = 91;
const DOCUMENT_PUBLIC_ID = "4c2d8e1a-6b3f-4a7e-9d5c-000000000091";
const DOCUMENT_NUMBER = "FIN-2026-0318";

function frenchDocument({ id, publicId, number, sellerCountry, buyer }) {
  return {
    data: {
      id,
      publicId,
      organizationId: "demo-lab",
      customerId: 1,
      customerName: buyer.name,
      unitId: 1,
      unitName: "Lyon",
      agreementId: null,
      documentNumber: number,
      status: "ISSUED",
      issueDate: at("2026-12-01T00:00:00Z"),
      dueDate: at("2026-12-31T00:00:00Z"),
      currency: "EUR",
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      taxCents: sellerCountry === "BR" ? 0 : totals.taxCents,
      totalCents:
        sellerCountry === "BR"
          ? totals.subtotalCents - totals.discountCents
          : totals.totalCents,
      taxTreatment: sellerCountry === "BR" ? "none" : "domestic",
      taxJurisdiction: sellerCountry === "BR" ? null : "FR",
      taxCurrency: null,
      taxCurrencyRate: null,
      taxCurrencyRateSource: null,
      taxCurrencyTaxCents: null,
      sellerCountry,
      sellerSnapshot: sellerCountry === "BR" ? null : LAB,
      buyerSnapshot: sellerCountry === "BR" ? null : buyer,
      legalMentions: sellerCountry === "BR" ? [] : MENTIONS,
      buyerReference: null,
      purchaseOrderReference: sellerCountry === "BR" ? null : "CMD-88231",
      taxSummary: sellerCountry === "BR" ? [] : totals.summary,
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
        taxes: sellerCountry === "BR" ? [] : (totals.items[index]?.taxes ?? []),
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
        {
          id: 5001,
          action: "document.credit_note_issue",
          changes: null,
          reason: null,
          performedBy: "user-admin",
          performedAt: at("2026-12-15T10:40:00+01:00"),
        },
        {
          id: 5000,
          action: "document.issue",
          changes: null,
          reason: null,
          performedBy: "user-admin",
          performedAt: at("2026-12-01T09:05:00+01:00"),
        },
      ],
    },
  };
}

const source = {
  subtotalCents: totals.subtotalCents,
  discountCents: totals.discountCents,
  taxCents: totals.taxCents,
  totalCents: totals.totalCents,
  items: ITEMS.map(([, description, quantity, unit], index) => ({
    id: 700 + index,
    description,
    quantity,
    unitPriceCents: unit,
    totalCents: quantity * unit,
    taxes: totals.items[index]?.taxes ?? [],
  })),
};
const firstPlan = tax.planCreditNote(source, [], {
  scope: "partial",
  lines: [{ itemId: 700, quantity: 1 }],
});
const prior = firstPlan.items.map((item) => ({
  originalItemId: item.originalItemId,
  creditedQuantity: item.creditedQuantity,
  netCents: item.totalCents,
  taxes: item.taxes,
}));
const secondPlan = tax.planCreditNote(source, prior, {
  scope: "partial",
  lines: [{ itemId: 702, amountCents: 3_000 }],
});
const balance = tax.creditBalance(source, prior);

function listItem(id, plan, status, number, reasonCode, issueDate) {
  return {
    id,
    publicId: `9e1f6a2b-3c4d-4e5f-8a9b-${String(id).padStart(12, "0")}`,
    creditNoteNumber: number,
    status,
    instrument: "credit_note",
    scope: plan.scope,
    reasonCode,
    documentId: DOCUMENT_ID,
    documentPublicId: DOCUMENT_PUBLIC_ID,
    documentNumber: DOCUMENT_NUMBER,
    customerId: 1,
    customerName: BUYER.name,
    unitId: 1,
    unitName: "Lyon",
    issueDate,
    currency: "EUR",
    subtotalCents: plan.subtotalCents,
    taxCents: plan.taxCents,
    totalCents: plan.totalCents,
    createdAt: at("2026-12-15T10:30:00+01:00"),
  };
}

const ISSUED = listItem(
  31,
  firstPlan,
  "ISSUED",
  "AV-2026-0007",
  "service_not_performed",
  at("2026-12-15T00:00:00Z"),
);
const DRAFT = listItem(
  32,
  secondPlan,
  "DRAFT",
  null,
  "commercial_concession",
  null,
);
const RULE = {
  allowed: true,
  instrument: "credit_note",
  series: "AV",
  voidIssued: false,
};

function detail(item, plan, reason, audit) {
  return {
    data: {
      ...item,
      reason,
      notes: null,
      discountCents: plan.discountCents,
      taxTreatment: "domestic",
      taxCurrency: null,
      taxCurrencyRate: null,
      taxCurrencyRateSource: null,
      taxCurrencyTaxCents: null,
      legalMentions: tax.creditNoteLegalMentions(MENTIONS),
      sellerCountry: "FR",
      rule: RULE,
      voidReason: null,
      document: {
        id: DOCUMENT_ID,
        publicId: DOCUMENT_PUBLIC_ID,
        documentNumber: DOCUMENT_NUMBER,
        issueDate: at("2026-12-01T00:00:00Z"),
        status: "ISSUED",
        totalCents: totals.totalCents,
      },
      items: plan.items.map((line, index) => ({
        id: item.id * 10 + index,
        originalItemId: line.originalItemId,
        description: line.description,
        quantity: line.quantity,
        unitPriceCents: line.unitPriceCents,
        totalCents: line.totalCents,
        creditedQuantity: line.creditedQuantity,
        taxes: line.taxes,
      })),
      taxSummary: plan.summary,
      audit,
    },
  };
}

const responses = {
  document: finance.financeEndpoints.getDocument.response.parse(
    frenchDocument({
      id: DOCUMENT_ID,
      publicId: DOCUMENT_PUBLIC_ID,
      number: DOCUMENT_NUMBER,
      sellerCountry: "FR",
      buyer: BUYER,
    }),
  ),
  documentCredit: credit.creditNoteEndpoints.getDocumentCredit.response.parse({
    data: {
      documentId: DOCUMENT_ID,
      sellerCountry: "FR",
      rule: RULE,
      creditable: true,
      block: null,
      fullAvailable: false,
      currency: "EUR",
      totalCents: totals.totalCents,
      creditedTotalCents: firstPlan.totalCents,
      pendingTotalCents: 0,
      remainingTotalCents: balance.remainingTotalCents,
      items: source.items.map((item, index) => ({
        itemId: item.id,
        description: item.description,
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
        netCents: balance.items[index]?.netCents ?? 0,
        remainingQuantity: balance.items[index]?.remainingQuantity ?? 0,
        remainingNetCents: balance.items[index]?.remainingNetCents ?? 0,
      })),
      creditNotes: [ISSUED],
    },
  }),
  brazilDocument: finance.financeEndpoints.getDocument.response.parse(
    frenchDocument({
      id: 92,
      publicId: "4c2d8e1a-6b3f-4a7e-9d5c-000000000092",
      number: "FIN-2026-0412",
      sellerCountry: "BR",
      buyer: { ...BUYER, name: "Aeronáutica Paulista Ltda." },
    }),
  ),
  brazilCredit: credit.creditNoteEndpoints.getDocumentCredit.response.parse({
    data: {
      documentId: 92,
      sellerCountry: "BR",
      rule: { allowed: false, refusal: "nfse_cancel_substitute" },
      creditable: false,
      block: "country_refuses",
      fullAvailable: false,
      currency: "EUR",
      totalCents: totals.subtotalCents - totals.discountCents,
      creditedTotalCents: 0,
      pendingTotalCents: 0,
      remainingTotalCents: totals.subtotalCents - totals.discountCents,
      items: [],
      creditNotes: [],
    },
  }),
  issued: credit.creditNoteEndpoints.getCreditNote.response.parse(
    detail(ISSUED, firstPlan, "Un pied à coulisse rendu sans étalonnage", [
      {
        id: 7002,
        action: "credit_note.issue",
        changes: null,
        reason: null,
        performedBy: "user-admin",
        performedAt: at("2026-12-15T10:40:00+01:00"),
      },
      {
        id: 7001,
        action: "credit_note.create",
        changes: null,
        reason: "Un pied à coulisse rendu sans étalonnage",
        performedBy: "user-admin",
        performedAt: at("2026-12-15T10:30:00+01:00"),
      },
    ]),
  ),
  draft: credit.creditNoteEndpoints.getCreditNote.response.parse(
    detail(DRAFT, secondPlan, "Remise sur le déplacement accordée au client", [
      {
        id: 7003,
        action: "credit_note.create",
        changes: null,
        reason: "Remise sur le déplacement accordée au client",
        performedBy: "user-admin",
        performedAt: at("2026-12-15T11:10:00+01:00"),
      },
    ]),
  ),
  list: credit.creditNoteEndpoints.listCreditNotes.response.parse({
    data: [DRAFT, ISSUED],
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
    timezoneId: "Europe/Paris",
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
const DOCUMENT_FIXTURES = [
  [exact(`/api/finance/documents/${DOCUMENT_PUBLIC_ID}`), responses.document],
  [
    exact(`/api/finance/documents/${DOCUMENT_ID}/credit`),
    responses.documentCredit,
  ],
];
const main = (page) => page.locator("main").first();

const SHOTS = [
  {
    name: "notas-de-credito-documento",
    url: `/dashboard/finance/documents/${DOCUMENT_PUBLIC_ID}`,
    fixtures: DOCUMENT_FIXTURES,
    region: async (page) => {
      await page.getByText("AV-2026-0007").first().waitFor();
      return main(page);
    },
  },
  {
    name: "notas-de-credito-emitir",
    url: `/dashboard/finance/documents/${DOCUMENT_PUBLIC_ID}`,
    fixtures: DOCUMENT_FIXTURES,
    region: async (page) => {
      const action = page
        .getByRole("button", {
          name: /^(Emitir nota de crédito|Issue credit note)$/,
        })
        .first();
      await action.waitFor();
      await action.click();
      const dialog = page.getByRole("dialog").first();
      await dialog.waitFor();
      await dialog.locator("input[type='number']").nth(1).fill("1");
      await dialog
        .getByRole("combobox", { name: /^(Motivo|Reason)$/ })
        .first()
        .click();
      await page
        .getByRole("option", {
          name: /^(Serviço não realizado|Service not performed)$/,
        })
        .click();
      await dialog
        .locator("textarea")
        .first()
        .fill("Manomètre rendu sans étalonnage");
      await page.waitForTimeout(400);
      return dialog;
    },
    keepScroll: true,
  },
  {
    name: "notas-de-credito-rascunho",
    url: `/dashboard/finance/credit-notes/${DRAFT.publicId}`,
    fixtures: [
      [exact(`/api/finance/credit-notes/${DRAFT.publicId}`), responses.draft],
    ],
    region: async (page) => {
      await page
        .getByRole("button", {
          name: /^(Emitir nota de crédito|Issue credit note)$/,
        })
        .first()
        .waitFor();
      return main(page);
    },
  },
  {
    name: "notas-de-credito-emitida",
    url: `/dashboard/finance/credit-notes/${ISSUED.publicId}`,
    fixtures: [
      [exact(`/api/finance/credit-notes/${ISSUED.publicId}`), responses.issued],
    ],
    region: async (page) => {
      await page.getByText("AV-2026-0007").first().waitFor();
      return main(page);
    },
  },
  {
    name: "notas-de-credito-lista",
    url: "/dashboard/finance/credit-notes",
    fixtures: [[exact("/api/finance/credit-notes"), responses.list]],
    region: async (page) => {
      await page.getByText("AV-2026-0007").first().waitFor();
      return main(page);
    },
  },
  {
    name: "notas-de-credito-brasil",
    url: "/dashboard/finance/documents/4c2d8e1a-6b3f-4a7e-9d5c-000000000092",
    fixtures: [
      [
        exact("/api/finance/documents/4c2d8e1a-6b3f-4a7e-9d5c-000000000092"),
        responses.brazilDocument,
      ],
      [exact("/api/finance/documents/92/credit"), responses.brazilCredit],
    ],
    region: async (page) => {
      const alert = page
        .getByText(
          /^(Nota de crédito não se aplica a este documento|A credit note does not apply to this document)$/,
        )
        .first();
      await alert.waitFor();
      return alert.locator(
        "xpath=ancestor::*[@role='alert' or @data-slot='alert'][1]",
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
    const path = join(tmpdir(), `capture-credit-notes-${shot.name}.png`);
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

async function capturePdf(browser) {
  const html = documents.renderBillingDocumentHtml({
    kind: "credit_note",
    credited: {
      documentNumber: DOCUMENT_NUMBER,
      issueDate: "2026-12-01",
      reason: "Un pied à coulisse rendu sans étalonnage",
    },
    status: "ISSUED",
    documentNumber: ISSUED.creditNoteNumber,
    issueDate: "2026-12-15",
    dueDate: null,
    currency: "EUR",
    seller: LAB,
    buyer: BUYER,
    printedIdentifiers: {
      seller: [
        { label: "SIREN", display: "732 829 320" },
        { label: "N° TVA", display: "FR44732829320" },
      ],
      buyer: [{ label: "N° TVA", display: "FR83404833048" }],
    },
    items: firstPlan.items,
    subtotalCents: firstPlan.subtotalCents,
    discountCents: firstPlan.discountCents,
    taxCents: firstPlan.taxCents,
    totalCents: firstPlan.totalCents,
    taxSummary: firstPlan.summary,
    taxCurrency: null,
    taxCurrencyRate: null,
    taxCurrencyRateSource: null,
    taxCurrencyTaxCents: null,
    legalMentions: tax.creditNoteLegalMentions(MENTIONS),
    notes: null,
    paper: "A4",
  });
  const context = await browser.newContext({
    viewport: { width: 794, height: 1123 },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
  });
  const page = await context.newPage();
  await page.setContent(html, { waitUntil: "load" });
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
  await save("notas-de-credito-pdf", png);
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
  if (!ONLY || ONLY.has("notas-de-credito-pdf")) await capturePdf(browser);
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
