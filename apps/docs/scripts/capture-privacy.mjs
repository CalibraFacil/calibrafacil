/* oxlint-disable no-await-in-loop */
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(here("../../web/package.json"));
const { chromium } = require("@playwright/test");
const sharp = createRequire(
  createRequire(here("../package.json")).resolve("next/package.json"),
)("sharp");

const { values: args } = parseArgs({
  options: {
    locale: { type: "string", default: "all" },
    web: { type: "string", default: "http://127.0.0.1:4392" },
    only: { type: "string" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const DOCS = here("../content/docs/");
const WIDTH = 1440;
const HEIGHT = 1100;
const CLOCK = new Date("2026-12-14T15:00:00Z");

const SESSION = {
  user: {
    id: "user-1",
    name: "Ana Gestora",
    email: "ana@lab.test",
    image: null,
    role: "user",
  },
  session: {
    id: "session-1",
    token: "session-token",
    userId: "user-1",
    activeOrganizationId: "lab-1",
    impersonatedBy: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    expiresAt: "2027-01-02T00:00:00.000Z",
  },
};

function labOf(country, timeZone) {
  return {
    id: "lab-1",
    name: "Laboratório Central",
    slug: "lab-1",
    type: "LAB",
    country,
    countryConfirmed: true,
    enabledModules: [],
    timeZone,
    members: [{ role: "admin", userId: "user-1" }],
  };
}

const UNITS = {
  activeUnitId: 1,
  activeUnitName: "Matriz",
  selectedUnitScope: "unit",
  canAccessAllUnits: true,
  viewer: {
    isGlobalManager: true,
    canManageOrganizationUnits: true,
    canManageAssignments: true,
    canManageGlobalRoles: true,
    canViewGovernance: true,
    canAccessConsolidatedView: true,
    managedUnitIds: [1],
  },
  scopeSummary: {
    isConsolidated: false,
    activeUnitId: 1,
    activeUnitName: "Matriz",
    accessibleUnitsCount: 1,
    managedUnitsCount: 1,
    effectiveRole: "admin",
    effectiveRoleLabel: "Admin",
    label: "Matriz",
    description: "",
  },
  data: [{ id: 1, name: "Matriz", slug: "matriz", role: "admin" }],
};

function classRow(
  recordClass,
  defaultYears,
  basis,
  minimum,
  regulated,
  sweepAction,
  clock,
  extra = {},
) {
  return {
    recordClass,
    regulated,
    sweepAction,
    clock,
    defaultYears,
    basis,
    confidence: "medium",
    minimum,
    overrideYears: null,
    effectiveYears: defaultYears,
    sweepEnabled: false,
    ...extra,
  };
}

function retentionFor(billingYears, quotesYears, quotesMinimum) {
  const technical = Math.max(10, billingYears);
  return [
    classRow(
      "calibration_records",
      technical,
      "accreditation",
      { years: 5, kind: "product" },
      true,
      "report",
      "record_date",
    ),
    classRow(
      "raw_data",
      technical,
      "accreditation",
      { years: 5, kind: "product" },
      true,
      "report",
      "record_date",
    ),
    classRow(
      "billing_documents",
      billingYears,
      "legal_minimum",
      { years: billingYears, kind: "legal" },
      true,
      "report",
      "end_of_year",
    ),
    classRow(
      "quotes",
      quotesYears,
      quotesMinimum ? "legal_minimum" : "lab_policy",
      quotesMinimum ? { years: quotesYears, kind: "legal" } : null,
      false,
      "anonymise",
      "record_date",
    ),
    classRow(
      "service_orders",
      technical,
      "lab_policy",
      null,
      false,
      "anonymise",
      "record_date",
    ),
    classRow(
      "customer_contacts",
      5,
      "storage_limitation",
      null,
      false,
      "anonymise",
      "last_activity",
      { sweepEnabled: true },
    ),
    classRow(
      "audit_trail",
      technical,
      "accreditation",
      { years: 5, kind: "product" },
      true,
      "report",
      "record_date",
    ),
    classRow(
      "portal_accounts",
      2,
      "storage_limitation",
      null,
      false,
      "delete",
      "last_activity",
      { overrideYears: 3, effectiveYears: 3, sweepEnabled: true },
    ),
    classRow(
      "communications",
      3,
      "storage_limitation",
      null,
      false,
      "delete",
      "record_date",
    ),
  ];
}

function sweepFor(retention) {
  const counts = {
    calibration_records: [412, 0, 0, 0],
    raw_data: [389, 0, 0, 0],
    billing_documents: [96, 0, 0, 0],
    quotes: [14, 0, 0, 0],
    service_orders: [37, 2, 0, 0],
    customer_contacts: [9, 1, 8, 0],
    audit_trail: [5210, 0, 0, 0],
    portal_accounts: [3, 0, 0, 3],
    communications: [1180, 0, 0, 0],
  };
  return {
    mode: "apply",
    startedAt: "2026-12-13T05:30:00.000Z",
    finishedAt: "2026-12-13T05:30:04.000Z",
    classes: retention.map((row) => {
      const [due, held, anonymised, deleted] = counts[row.recordClass];
      return {
        recordClass: row.recordClass,
        years: row.effectiveYears,
        dueBefore: `${2026 - row.effectiveYears}-12-13T05:30:00.000Z`,
        due,
        held,
        anonymised,
        deleted,
        action: row.sweepAction,
        applied: row.sweepEnabled,
      };
    }),
  };
}

const DE_RETENTION = retentionFor(8, 6, true);
const CA_RETENTION = retentionFor(6, 5, false);
const BR_RETENTION = retentionFor(5, 5, false);

const SETTINGS = {
  CA: {
    country: "CA",
    subdivision: "QC",
    regime: "PIPEDA",
    authority: "Office of the Privacy Commissioner of Canada",
    marketingBasis: "consent",
    impliedConsentMonths: { purchase: 24, inquiry: 6 },
    privacyOfficerRequired: true,
    privacyOfficerPublished: true,
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    officer: {
      name: "Geneviève Tremblay",
      title: "Directrice qualité",
      email: "vie.privee@labo-central.ca",
      phone: "+1 514 555 0142",
    },
    notice: {
      text: "Politique de confidentialité du Laboratoire Central\n\nQui traite vos renseignements : Laboratoire Central, 1200 rue Sherbrooke Ouest, Montréal (Québec).\n\nRenseignements que nous traitons : nom, courriel, téléphone et poste des personnes-ressources de nos clients, ainsi que les données de connexion au portail client.",
      updatedAt: "2026-12-02T14:00:00.000Z",
    },
    retention: CA_RETENTION,
    lastSweep: null,
    documentLanguages: ["pt-BR", "en", "fr-CA"],
  },
  DE: {
    country: "DE",
    subdivision: "DE-NW",
    regime: "GDPR",
    authority: "Landesdatenschutzbehörden",
    marketingBasis: "soft_opt_in",
    impliedConsentMonths: null,
    privacyOfficerRequired: false,
    privacyOfficerPublished: false,
    privacyNoticeRequired: false,
    requestResponseDays: 30,
    officer: { name: null, title: null, email: null, phone: null },
    notice: { text: null, updatedAt: null },
    retention: DE_RETENTION,
    lastSweep: sweepFor(DE_RETENTION),
    documentLanguages: ["pt-BR", "en", "de"],
  },
  BR: {
    country: "BR",
    subdivision: "BR-RS",
    regime: "LGPD",
    authority: "ANPD",
    marketingBasis: "consent",
    impliedConsentMonths: null,
    privacyOfficerRequired: true,
    privacyOfficerPublished: false,
    privacyNoticeRequired: false,
    requestResponseDays: 15,
    officer: {
      name: "Ana Gestora",
      title: "Encarregada de dados",
      email: "privacidade@lab.test",
      phone: null,
    },
    notice: { text: null, updatedAt: null },
    retention: BR_RETENTION,
    lastSweep: null,
    documentLanguages: ["pt-BR", "en"],
  },
};

const SUBPROCESSORS = [
  {
    key: "object_storage",
    service: "S3",
    purpose: "object_storage",
    provider: "Cloudflare R2",
    host: "a1b2c3.r2.cloudflarestorage.com",
    selfHosted: false,
  },
  {
    key: "email",
    service: "SMTP",
    purpose: "email",
    provider: "Amazon SES",
    host: "email-smtp.ca-central-1.amazonaws.com",
    selfHosted: false,
  },
  {
    key: "pdf_rendering",
    service: "Gotenberg",
    purpose: "pdf_rendering",
    provider: "Gotenberg",
    host: "gotenberg",
    selfHosted: true,
  },
];

const HOLDS = [
  {
    id: 3,
    subjectKind: "customer",
    subjectId: "41",
    subjectLabel: "Stahlwerk Ruhr GmbH",
    reason: "Rechtsstreit über eine Kalibrierung von 2024",
    status: "active",
    placedAt: "2026-10-04T09:12:00.000Z",
    placedBy: "Ana Gestora",
    releasedAt: null,
    releasedBy: null,
    releaseReason: null,
  },
];

const BR_SUBJECT = {
  subjectKind: "customer_contact",
  subjectId: "17",
  name: "Carlos Mendes",
  email: "carlos.mendes@metalurgica.test",
  customerName: "Metalúrgica Gaúcha",
  anonymised: false,
};

const BR_REQUESTS = [
  {
    id: "5b1e8a2c-7c1f-4f7e-9d7b-1a2b3c4d5e6f",
    kind: "erasure",
    subject: BR_SUBJECT,
    channel: "email",
    notes: "Pediu por e-mail a exclusão dos dados depois de sair da empresa.",
    status: "received",
    receivedAt: "2026-12-08T13:20:00.000Z",
    dueAt: "2026-12-23T13:20:00.000Z",
    completedAt: null,
    rejectedAt: null,
    rejectionReason: null,
    outcome: null,
  },
  {
    id: "8c2f1d3e-1a2b-4c5d-8e9f-0a1b2c3d4e5f",
    kind: "access",
    subject: {
      ...BR_SUBJECT,
      subjectKind: "portal_user",
      subjectId: "pu-9",
      name: "Beatriz Lima",
      email: "beatriz@agro.test",
      customerName: null,
    },
    channel: "portal",
    notes: null,
    status: "completed",
    receivedAt: "2026-11-20T10:00:00.000Z",
    dueAt: "2026-12-05T10:00:00.000Z",
    completedAt: "2026-11-21T16:00:00.000Z",
    rejectedAt: null,
    rejectionReason: null,
    outcome: {
      erased: [],
      kept: [],
      exported: [{ record: "contact", count: 1 }],
    },
  },
];

const BR_DETAIL = {
  ...BR_REQUESTS[0],
  plan: {
    erase: [
      { record: "customer_contact", count: 1 },
      { record: "service_order_contact_snapshot", count: 4 },
    ],
    keep: [
      { record: "service_orders", count: 4, reason: "service_order_record" },
      { record: "marketing_consent_records", count: 2, reason: "audit_trail" },
      {
        record: "issued_certificates",
        count: 23,
        reason: "issued_certificates",
      },
      {
        record: "billing_documents",
        count: 6,
        reason: "issued_billing_documents",
      },
    ],
    holds: [],
  },
};

function fixturesFor(country) {
  return (path) => {
    if (path.endsWith("/api/privacy/settings")) return SETTINGS[country];
    if (path.endsWith("/api/privacy/subprocessors")) {
      return { subprocessors: SUBPROCESSORS };
    }
    if (path.endsWith("/api/privacy/legal-holds")) {
      return { holds: country === "DE" ? HOLDS : [] };
    }
    if (path.endsWith("/api/privacy/requests")) {
      return { requests: country === "BR" ? BR_REQUESTS : [] };
    }
    if (/\/api\/privacy\/requests\/[^/]+$/.test(path)) return BR_DETAIL;
    return undefined;
  };
}

async function mockApi(page, country, timeZone) {
  const lab = labOf(country, timeZone);
  const own = fixturesFor(country);
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== "GET") return route.abort();
    const json = (body) => route.fulfill({ json: body });
    const path = url.pathname;
    if (path.endsWith("/api/auth/lab/get-session")) return json(SESSION);
    if (path.endsWith("/api/auth/lab/organization/list")) return json([lab]);
    if (path.endsWith("/api/auth/lab/organization/get-full-organization")) {
      return json(lab);
    }
    if (path.endsWith("/api/notifications/unread-count"))
      return json({ count: 0 });
    if (path.endsWith("/api/notifications"))
      return json({ data: [], total: 0 });
    if (path.endsWith("/api/units")) return json(UNITS);
    const body = own(path);
    if (body !== undefined) return json(body);
    if (process.env.DEBUG_CAPTURE) console.log(`  unmocked ${path}`);
    return route.abort();
  });
}

function union(...locators) {
  return {
    async boundingBox() {
      const boxes = await Promise.all(locators.map((l) => l.boundingBox()));
      if (boxes.some((box) => !box)) return null;
      const left = Math.min(...boxes.map((box) => box.x));
      const top = Math.min(...boxes.map((box) => box.y));
      const right = Math.max(...boxes.map((box) => box.x + box.width));
      const bottom = Math.max(...boxes.map((box) => box.y + box.height));
      return { x: left, y: top, width: right - left, height: bottom - top };
    },
  };
}

const SHOTS = [
  {
    name: "privacidade-pagina",
    dir: "laboratorio",
    country: "CA",
    timeZone: "America/Toronto",
    url: "/dashboard/settings/privacy",
    height: 2600,
    region: async (page) => {
      await page.getByText("Amazon SES").waitFor();
      await page.waitForTimeout(500);
      return union(page.locator("h1").first(), page.locator("#documentos"));
    },
  },
  {
    name: "retencao-prazos",
    dir: "laboratorio",
    country: "DE",
    timeZone: "Europe/Berlin",
    url: "/dashboard/settings/retention",
    region: async (page) => {
      await page.getByText("Stahlwerk Ruhr GmbH").first().waitFor();
      await page.waitForTimeout(500);
      return union(
        page.locator("h1").first(),
        page.locator("#retencoes-legais"),
      );
    },
  },
  {
    name: "retencao-dialogo",
    dir: "laboratorio",
    country: "DE",
    timeZone: "Europe/Berlin",
    url: "/dashboard/settings/retention",
    region: async (page) => {
      const row = page
        .locator("li")
        .filter({ hasText: /^(Contatos dos clientes|Customer contacts)/ })
        .first();
      await row.waitFor();
      await row.getByRole("button", { name: /^(Editar|Edit)$/ }).click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.waitForTimeout(500);
      return dialog;
    },
    element: true,
  },
  {
    name: "pedido-eliminacao",
    dir: "laboratorio",
    country: "BR",
    timeZone: "America/Sao_Paulo",
    url: "/dashboard/settings/privacy-requests",
    region: async (page) => {
      await page.getByText("Carlos Mendes").first().waitFor();
      await page
        .getByRole("button", { name: /^(Abrir|Open)$/ })
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await dialog
        .getByText(/Metalúrgica/)
        .first()
        .waitFor();
      await page.waitForTimeout(500);
      return dialog;
    },
    element: true,
  },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      const context = await browser.newContext({
        viewport: { width: WIDTH, height: shot.height ?? HEIGHT },
        deviceScaleFactor: 2,
        colorScheme: "light",
        locale: locale === "en" ? "en-US" : "pt-BR",
        timezoneId: shot.timeZone,
        reducedMotion: "reduce",
      });
      await context.clock.setFixedTime(CLOCK);
      await context.addInitScript((appLocale) => {
        try {
          window.localStorage.setItem("locale", appLocale);
          window.localStorage.setItem("theme", "light");
        } catch {}
      }, locale);
      const page = await context.newPage();
      await mockApi(page, shot.country, shot.timeZone);
      if (process.env.DEBUG_CAPTURE) {
        page.on("console", (message) => {
          if (message.type() === "error")
            console.log(`  console ${message.text().slice(0, 400)}`);
        });
        page.on("pageerror", (error) =>
          console.log(`  pageerror ${error.message.slice(0, 400)}`),
        );
      }
      await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
      const region = await shot.region(page).catch(async (error) => {
        await page.screenshot({ path: `/tmp/capture-fail-${shot.name}.png` });
        throw error;
      });
      const suffix = locale === "en" ? ".en" : "";
      const file = `${DOCS}${shot.dir}/${shot.name}${suffix}.webp`;
      await mkdir(dirname(file), { recursive: true });
      if (shot.element) {
        const png = await region.screenshot({ type: "png" });
        await sharp(png).webp({ lossless: true }).toFile(file);
        console.log(`  ${file}`);
        await context.close();
        continue;
      }
      const box = await region.boundingBox();
      if (!box) throw new Error(`${shot.name}: nothing to crop`);
      const pad = 24;
      const x = Math.max(0, box.x - pad);
      const y = Math.max(0, box.y - pad);
      const png = await page.screenshot({
        type: "png",
        fullPage: true,
        clip: {
          x,
          y,
          width: Math.min(WIDTH - x, box.width + pad * 2),
          height: box.height + pad + 8,
        },
      });
      await sharp(png).webp({ lossless: true }).toFile(file);
      console.log(`  ${file}`);
      await context.close();
    }
  }
} finally {
  await browser.close();
}
