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
    order: { type: "string", default: "7d1c3f0e-5a2b-4c8e-9f11-2b6d8e4a1187" },
    orderId: { type: "string", default: "1" },
    only: { type: "string" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
const DOCS = here("../content/docs/laboratorio/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-15T10:00:00-03:00");
const ORDER_ID = Number(args.orderId);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const contracts = await tsImport(
  "../../../packages/contracts/src/endpoints/marks.ts",
  import.meta.url,
);
const registry = await tsImport(
  "../../../packages/shared/src/country/marks.ts",
  import.meta.url,
);

const repair = (n) =>
  registry.composeMarkNumber("BR_REPAIR_8_DV", "", String(n).padStart(8, "0"));
const seal = (n) =>
  registry.composeMarkNumber("BR_SEAL_A7_DV", "B", String(n).padStart(7, "0"));

const AUTHORIZATION = {
  id: 1,
  kind: "BR_PERMISSIONARIA",
  number: "60001234",
  authority: "Ipem-PR",
  validUntil: "2027-03-11",
  markSupply: {},
};

const LOT_ID = "3f9a1c7e-2d4b-4e8a-9c61-5b7d0e2f4a11";
const FIRST_REPAIR = 4218381;
const STATUSES = [
  ...Array(12).fill("applied"),
  "removed",
  "applied",
  "spoiled",
  ...Array(5).fill("applied"),
  ...Array(10).fill("with_technician"),
  ...Array(10).fill("with_technician"),
  "lost",
  ...Array(39).fill("available"),
].slice(0, 70);
const HOLDERS = { 0: "Carla Nunes", 1: "Diego Prado" };

const lotMarks = STATUSES.map((status, index) => {
  const number = repair(FIRST_REPAIR + index);
  const holder =
    status === "with_technician" ? HOLDERS[index < 30 ? 0 : 1] : null;
  return {
    id: 100 + index,
    number: number.canonical,
    displayNumber: number.display,
    status,
    holderUserId: holder ? `user-${index < 30 ? "carla" : "diego"}` : null,
    holderName: holder,
    heldSince: holder ? "2026-12-08" : null,
    closedReason:
      status === "spoiled" ? "damaged" : status === "lost" ? null : null,
    closedOn: status === "spoiled" || status === "lost" ? "2026-12-10" : null,
    sentToAuthorityOn: null,
    appliedJob:
      status === "applied"
        ? {
            kind: "service_order",
            publicId: args.order,
            label: `OS-2026-${1100 + index}`,
          }
        : null,
  };
});

const lotSummary = {
  id: 7,
  publicId: LOT_ID,
  authorizationId: 1,
  markType: "BR_REPAIR_MARK",
  tracking: "serial",
  numberScheme: "BR_REPAIR_8_DV",
  firstNumber: repair(FIRST_REPAIR).canonical,
  lastNumber: repair(FIRST_REPAIR + 69).canonical,
  firstDisplay: repair(FIRST_REPAIR).display,
  lastDisplay: repair(FIRST_REPAIR + 69).display,
  quantity: 70,
  remaining: null,
  available: 39,
  withTechnicians: 20,
  supplyModel: "authority_fee_slip",
  receivedOn: "2026-12-04",
};

const lotDetail = {
  ...lotSummary,
  authorityRequestRef: "PSIE 2026/18842",
  authorityRequestDate: "2026-11-24",
  authorityRequestQuantity: null,
  feeSlipNumber: "29652000123-7",
  feeAmountCents: 18_430,
  feePaidOn: "2026-11-26",
  handoverMethod: "picked_up",
  handoverOn: "2026-12-04",
  handoverBy: "Ana Administradora",
  handoverTrackingCode: null,
  supplierName: null,
  supplierTaxId: null,
  invoiceNumber: null,
  invoiceDate: null,
  invoiceFiledWithAuthorityOn: null,
  packLotCode: null,
  validFrom: null,
  validUntil: null,
  returnDueOn: null,
  receivedByName: "Ana Administradora",
  notes: null,
  attachments: [],
  marks: lotMarks,
  events: [
    {
      id: 3,
      command: "distribute",
      fromStatus: "available",
      toStatus: "with_technician",
      actorName: "Ana Administradora",
      occurredAt: "2026-12-08T12:10:00.000Z",
      note: null,
      marks: {
        first: repair(FIRST_REPAIR + 20).display,
        last: repair(FIRST_REPAIR + 29).display,
        count: 10,
      },
    },
    {
      id: 2,
      command: "spoil",
      fromStatus: "with_technician",
      toStatus: "spoiled",
      actorName: "Carla Nunes",
      occurredAt: "2026-12-10T14:30:00.000Z",
      note: "Rasgou ao destacar",
      marks: {
        first: repair(FIRST_REPAIR + 14).display,
        last: repair(FIRST_REPAIR + 14).display,
        count: 1,
      },
    },
    {
      id: 1,
      command: "receive",
      fromStatus: null,
      toStatus: "available",
      actorName: "Ana Administradora",
      occurredAt: "2026-12-04T13:00:00.000Z",
      note: null,
      marks: null,
    },
  ],
};

const overview = {
  authorizations: [AUTHORIZATION],
  stock: [
    {
      authorizationId: 1,
      markType: "BR_REPAIR_MARK",
      supplyModel: "authority_fee_slip",
      available: 77,
      withTechnicians: 20,
      openLots: 2,
      usedLast90Days: 124,
      forecast: { kind: "weeks", weeks: 10 },
    },
    {
      authorizationId: 1,
      markType: "BR_SEALING_SEAL",
      supplyModel: "approved_supplier",
      available: 108,
      withTechnicians: 30,
      openLots: 2,
      usedLast90Days: 336,
      forecast: { kind: "weeks", weeks: 5 },
    },
    {
      authorizationId: 1,
      markType: "BR_SEALING_LABEL",
      supplyModel: "approved_supplier",
      available: 82,
      withTechnicians: 0,
      openLots: 1,
      usedLast90Days: 48,
      forecast: { kind: "weeks", weeks: 22 },
    },
  ],
  holders: [
    {
      userId: "user-carla",
      name: "Carla Nunes",
      active: true,
      counts: [
        { markType: "BR_REPAIR_MARK", count: 10 },
        { markType: "BR_SEALING_SEAL", count: 14 },
      ],
      nextRepairMark: repair(FIRST_REPAIR + 20).display,
    },
    {
      userId: "user-diego",
      name: "Diego Prado",
      active: true,
      counts: [
        { markType: "BR_REPAIR_MARK", count: 10 },
        { markType: "BR_SEALING_SEAL", count: 16 },
      ],
      nextRepairMark: repair(FIRST_REPAIR + 30).display,
    },
  ],
  pending: {
    overdueReports: 1,
    dueSoonReports: 3,
    firstOverdue: {
      id: 41,
      publicId: "a41",
      jobLabel: "OS-2026-1066",
      customerName: "Posto Avenida",
      dueOn: "2026-12-08",
    },
    pendingNotices: 1,
    firstNotice: {
      id: 9,
      publicId: "n9",
      jobLabel: "OS-2026-1187",
      customerName: "Supermercado Bom Preço",
    },
    spoiledNotSent: [
      { id: 114, displayNumber: repair(FIRST_REPAIR + 14).display },
    ],
    heldByFormerMembers: 0,
    authorizationsExpiredWithMarks: 0,
    returnsDueSoon: 0,
  },
  pendingReportCount: 13,
};

const notices = [
  {
    id: 9,
    publicId: "n9",
    kind: "seal_not_intact",
    status: "pending",
    entryId: 501,
    channel: null,
    communicatedOn: null,
    communicatedByName: null,
    dismissReason: null,
    createdAt: "2026-12-05T12:20:00.000Z",
    job: { kind: "service_order", publicId: args.order, label: "OS-2026-1187" },
    customerName: "Supermercado Bom Preço",
    assetLabel: "Balança de bancada 15 kg · 10244871",
    markType: "BR_OTHER_SHOP_SEAL",
    numberText: "60007781 PR",
    foundCondition: "broken",
    photoAttachmentIds: [],
  },
];

const accountabilityItems = [
  ["a41", "OS-2026-1066", "Posto Avenida", "2026-11-18", "2026-12-08", true],
  [
    "a42",
    "OS-2026-1101",
    "Mercado São Jorge",
    "2026-11-21",
    "2026-12-15",
    false,
  ],
  ["a43", "OS-2026-1109", "Açougue Central", "2026-11-25", "2026-12-15", false],
  [
    "a44",
    "OS-2026-1187",
    "Supermercado Bom Preço",
    "2026-12-08",
    "2027-01-15",
    false,
  ],
].map(
  ([publicId, label, customerName, serviceDate, dueOn, overdue], index) => ({
    id: 41 + index,
    publicId,
    status: "pending",
    serviceDate,
    dueOn,
    overdue,
    job: { kind: "service_order", publicId: args.order, label },
    customerName,
    assetLabel: "Balança de bancada 15 kg · 10244871",
    reportedAt: null,
    reportedByName: null,
    authorityRef: null,
    unavailableNotedAt: null,
  }),
);
accountabilityItems.push({
  ...accountabilityItems[1],
  id: 40,
  publicId: "a40",
  status: "reported",
  overdue: false,
  job: { kind: "service_order", publicId: args.order, label: "OS-2026-1032" },
  customerName: "Padaria Estrela",
  reportedAt: "2026-12-12T15:00:00.000Z",
  reportedByName: "Ana Administradora",
});

const accountabilityDetail = {
  ...accountabilityItems[0],
  authorizationKind: "BR_PERMISSIONARIA",
  servicePerformed: true,
  noSealRemovedDeclared: false,
  waiveReason: null,
  unavailableNote: null,
  fields: [
    ["owner", "Posto Avenida Ltda."],
    ["owner_id", "12.345.678/0001-95"],
    ["address", "Av. Sete de Setembro, 2100, Curitiba, PR, 80230-010"],
    ["service_date", "2026-11-18"],
    ["make", "Toledo"],
    ["model", "Prix 3 Plus"],
    ["serial_number", "10244101"],
    ["authority_instrument_number", "12094417"],
    ["max_capacity", "15 kg"],
    ["repair_mark", repair(FIRST_REPAIR + 3).display],
    ["technician", "Carla Nunes"],
    ["service_order", "OS-2026-1066"],
    ["service_description", "Troca da célula de carga e ajuste"],
  ].map(([key, value]) => ({ key, value, authorityWord: null })),
  seals: [
    {
      action: "removed",
      markType: "BR_AUTHORITY_SEAL",
      number: "4417722",
      missingReason: null,
      sealingPoint: "Parte inferior do gabinete",
    },
    {
      action: "applied",
      markType: "BR_SEALING_SEAL",
      number: seal(731263).canonical,
      missingReason: null,
      sealingPoint: "Parte inferior do gabinete",
    },
  ],
  events: [
    {
      id: 1,
      command: "open",
      fromStatus: null,
      toStatus: "pending",
      actorName: "Carla Nunes",
      occurredAt: "2026-11-18T19:40:00.000Z",
      note: null,
      marks: null,
    },
  ],
};

const jobPack = contracts.markEndpoints.listForJob.response.parse({
  data: {
    applicable: true,
    notApplicableReason: null,
    allowedActions: ["removed", "applied"],
    job: {
      kind: "service_order",
      id: ORDER_ID,
      publicId: args.order,
      label: "OS-2026-1187",
    },
    authorization: AUTHORIZATION,
    markTypes: registry.MARKS_BY_AUTHORIZATION_KIND.BR_PERMISSIONARIA.types,
    assetId: 1,
    modelKey: "text:toledo|prix 3 plus",
    modelLabel: "Toledo Prix 3 Plus",
    sealingPoints: [
      {
        id: 1,
        code: null,
        label: "Parte inferior do gabinete",
        position: 0,
        source: "laboratory",
      },
      {
        id: 2,
        code: null,
        label: "Parte posterior do gabinete",
        position: 1,
        source: "laboratory",
      },
    ],
    catalogPoints: [],
    catalogPlan: null,
    pointSuggestions: [],
    entries: [
      {
        id: 501,
        clientEntryId: "web-501",
        action: "removed",
        origin: "other",
        markType: "BR_OTHER_SHOP_SEAL",
        markId: null,
        markStatus: null,
        numberText: "60007781 PR",
        displayNumber: "60007781 PR",
        numberMissingReason: null,
        sealingPointId: 2,
        sealingPointText: "Parte posterior do gabinete",
        foundCondition: "broken",
        irregularitySuspected: false,
        controlStubOn: null,
        pendingSupply: false,
        performedByUserId: "user-carla",
        performedByName: "Carla Nunes",
        performedAt: "2026-12-05T12:20:00.000Z",
        photoAttachmentId: null,
        source: "cloud",
        revertedAt: null,
      },
    ],
    heldMarks: [
      ...[20, 21, 22].map((offset) => ({
        id: 100 + offset,
        markType: "BR_REPAIR_MARK",
        number: repair(FIRST_REPAIR + offset).canonical,
        displayNumber: repair(FIRST_REPAIR + offset).display,
      })),
      ...[731263, 731264, 731265].map((n, index) => ({
        id: 900 + index,
        markType: "BR_SEALING_SEAL",
        number: seal(n).canonical,
        displayNumber: seal(n).display,
      })),
    ],
    noSealRemovedDeclared: false,
    servicePerformed: true,
    accountability: null,
    notices: [
      {
        id: 9,
        publicId: "n9",
        kind: "seal_not_intact",
        status: "pending",
        entryId: 501,
      },
    ],
    deliveryWarnings: ["repair_mark_missing"],
  },
});
console.log("job pack matches the contract");

const exact = (path) => new RegExp(`^${path.replaceAll("/", "\\/")}$`);
for (const [name, data] of [
  ["getOverview", overview],
  ["listNotices", notices],
  ["getLot", lotDetail],
  ["listAccountability", accountabilityItems],
  ["getAccountability", accountabilityDetail],
]) {
  contracts.markEndpoints[name].response.parse({ data });
}

const COMMON = [
  [exact("/api/marks/overview"), { data: overview }],
  [exact("/api/marks/notices"), { data: notices }],
];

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
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

const main = (page) => page.locator("main").first();

const SHOTS = [
  {
    name: "marcas-pendencias",
    url: "/dashboard/marks",
    fixtures: COMMON,
    region: async (page) => {
      await page.getByText("OS-2026-1066").first().waitFor();
      return main(page);
    },
  },
  {
    name: "marcas-cartela",
    url: `/dashboard/marks/lots/${LOT_ID}`,
    fixtures: [
      ...COMMON,
      [exact(`/api/marks/lots/${LOT_ID}`), { data: lotDetail }],
    ],
    region: async (page) => {
      const cells = page.getByRole("group").locator("button");
      await cells.nth(41).waitFor();
      await cells.nth(41).click();
      await cells.nth(50).click({ modifiers: ["Shift"] });
      await page.waitForTimeout(300);
      return main(page);
    },
  },
  {
    name: "marcas-receber",
    url: "/dashboard/marks/receive",
    fixtures: COMMON,
    region: async (page) => {
      const inputs = main(page).locator("input.font-mono");
      await inputs.first().waitFor();
      await inputs.nth(0).fill(repair(4218451).display);
      await inputs.nth(1).fill(repair(4218520).display);
      await page.waitForTimeout(300);
      return main(page);
    },
  },
  {
    name: "marcas-ordem-de-servico",
    url: `/dashboard/service-orders/${args.order}`,
    fixtures: [...COMMON, [exact("/api/marks/job"), { data: jobPack.data }]],
    region: async (page) => {
      const heading = page
        .getByRole("heading", {
          name: /^(Marcas de reparo e de selagem|Repair and sealing marks)$/,
        })
        .first();
      await heading.waitFor();
      return heading.locator("xpath=ancestor::section[1]");
    },
  },
  {
    name: "marcas-ordem-de-servico-sem-marcas",
    url: `/dashboard/service-orders/${args.order}`,
    fixtures: [
      ...COMMON,
      [
        exact("/api/marks/job"),
        {
          data: {
            ...jobPack.data,
            applicable: false,
            notApplicableReason: "category_not_covered",
            allowedActions: [],
            entries: [],
          },
        },
      ],
    ],
    region: async (page) => {
      const heading = page
        .getByRole("heading", {
          name: /^(Marcas de reparo e de selagem|Repair and sealing marks)$/,
        })
        .first();
      await heading.waitFor();
      return heading.locator("xpath=ancestor::section[1]");
    },
  },
  {
    name: "marcas-entrega",
    url: `/dashboard/service-orders/${args.order}`,
    fixtures: [
      ...COMMON,
      [exact("/api/marks/job"), { data: jobPack.data }],
      [
        exact("/api/marks/delivery-warnings"),
        {
          data: {
            warnings: ["repair_mark_missing", "removed_marks_undeclared"],
            dueOn: "2027-01-15",
          },
        },
      ],
    ],
    region: async (page) => {
      const deliver = page
        .getByRole("button", { name: /^(Registrar entrega|Record delivery)$/ })
        .first();
      await deliver.waitFor();
      await deliver.click();
      const dialog = page.getByRole("dialog").first();
      await dialog.waitFor();
      await page.waitForTimeout(300);
      return dialog;
    },
    keepScroll: true,
  },
  {
    name: "marcas-prestacao-de-contas",
    url: "/dashboard/marks/accountability",
    fixtures: [
      ...COMMON,
      [exact("/api/marks/accountability"), { data: accountabilityItems }],
      [exact("/api/marks/accountability/a41"), { data: accountabilityDetail }],
    ],
    region: async (page) => {
      await page.getByText("Posto Avenida Ltda.").first().waitFor();
      return main(page);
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
    const path = join(tmpdir(), `capture-marks-${shot.name}.png`);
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
  const file = join(DOCS, `${name}.webp`);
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
