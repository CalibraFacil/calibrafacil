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

const SCALE_TYPE = {
  id: 1,
  name: "Balança Digital",
  slug: "balanca-digital",
  description: "Balanças",
  definition: [
    {
      key: "capacity",
      label: "Capacidade Máxima",
      type: "number",
      unit: "kg",
      required: true,
    },
    {
      key: "resolution",
      label: "Resolução (d)",
      type: "number",
      unit: "g",
      required: true,
    },
  ],
};

const CUSTOMER = {
  id: 10,
  publicId: "6a2a5d8a-3f1e-4c2a-9f0e-1b2c3d4e5f60",
  name: "Mercado Central",
  tradeName: null,
  taxId: null,
  email: null,
  phone: null,
  address: null,
  authOrganizationId: null,
  compliance: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const AUTHORIZATIONS = {
  DE: [
    {
      id: 1,
      unitId: null,
      kind: "DE_INSTANDSETZER",
      authority: "Landesbetrieb Mess- und Eichwesen NRW",
      number: "NRW-IS-0417",
      region: null,
      instrumentCategories: ["Nichtselbsttätige Waagen bis 3000 kg"],
      capabilities: ["repair", "seal"],
      validFrom: "2024-03-01",
      validUntil: null,
      sealIdentifiers: [],
      markSupply: {},
      notes: null,
      updatedAt: "2026-11-02T10:00:00.000Z",
    },
  ],
  US: [
    {
      id: 2,
      unitId: null,
      kind: "US_RSA",
      authority: "CDFA Division of Measurement Standards",
      number: "RSA-20931",
      region: "US-CA",
      instrumentCategories: ["Scales up to 10,000 lb", "Vehicle scales"],
      capabilities: ["repair", "seal"],
      validFrom: "2026-01-10",
      validUntil: "2027-01-09",
      sealIdentifiers: [],
      markSupply: {},
      notes: null,
      updatedAt: "2026-01-10T10:00:00.000Z",
    },
  ],
};

const ES_ASSET = {
  id: 501,
  publicId: "0b9c4d0e-7a35-4f0e-9a4e-3c2f8f1d5e11",
  customerId: 10,
  assetTypeId: 1,
  name: "Balanza de mostrador",
  manufacturer: "Mettler Toledo",
  model: "Ariva-S",
  serialNumber: "B947112233",
  tag: "BAL-0142",
  status: "ACTIVE",
  baseMeasurementUnit: "kg",
  specifications: { capacity: 15, resolution: 5 },
  lastCalibrationDate: "2025-01-10",
  nextCalibrationDate: null,
  comments: null,
  metrologyRegime: "LEGAL",
  createdAt: "2025-01-02T00:00:00.000Z",
  updatedAt: "2026-01-02T00:00:00.000Z",
  customerPublicId: "6a2a5d8a-3f1e-4c2a-9f0e-1b2c3d4e5f60",
  customerName: "Mercado Central",
  customerTaxId: null,
  assetTypeName: "Balança Digital",
  assetTypeSlug: "balanca-digital",
  assetTypeDefinition: SCALE_TYPE.definition,
  modelId: null,
  installedAt: "2023-05-04",
  regulatedInterval: {
    kind: "fixed_months",
    valueMonths: 24,
    anchor: "last_verification",
    regulationReference: "Orden ICT/155/2020",
    operationalizedByDelegate: false,
    presetId: "ES.nawi",
    sourceUrl: "https://boe.es/eli/es/o/2020/02/07/ict155/con",
  },
  nextLegalVerificationDate: "2027-01-10",
};

const ES_APPROVALS = [
  {
    id: 7,
    kind: "EU_TYPE_EXAMINATION",
    number: "T11573",
    issuer: "NMi Certin",
    url: "https://mi-cert.nl/",
    notes: null,
    createdAt: "2025-01-02T00:00:00.000Z",
  },
];

function fixturesFor(country) {
  return (path) => {
    if (path.endsWith("/api/legal-metrology/authorizations")) {
      return { authorizations: AUTHORIZATIONS[country] ?? [] };
    }
    if (/\/api\/assets\/[^/]+\/audit-log$/.test(path)) return { data: [] };
    if (path.endsWith("/api/jobs") || path.endsWith("/api/service-orders")) {
      return {
        data: [],
        pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
      };
    }
    if (/\/api\/assets\/[^/]+\/model-approvals$/.test(path)) {
      return { approvals: country === "ES" ? ES_APPROVALS : [] };
    }
    if (/\/api\/assets\/[^/]+$/.test(path) && !path.endsWith("/new")) {
      return ES_ASSET;
    }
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
    if (path.endsWith("/api/asset-types")) return json({ data: [SCALE_TYPE] });
    if (path.endsWith("/api/units")) return json(UNITS);
    if (path.endsWith("/api/customers")) {
      return json({
        data: [CUSTOMER],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
    }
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
    name: "metrologia-legal-autorizacoes",
    dir: "laboratorio",
    country: "DE",
    timeZone: "Europe/Berlin",
    url: "/dashboard/settings/legal-metrology",
    region: async (page) => {
      const rules = page.locator("#periodicidade");
      await page.getByText("NRW-IS-0417").waitFor();
      await rules.waitFor();
      await page.waitForTimeout(400);
      return union(page.locator("h1").first(), rules);
    },
  },
  {
    name: "metrologia-legal-dialogo",
    dir: "laboratorio",
    country: "US",
    timeZone: "America/Los_Angeles",
    url: "/dashboard/settings/legal-metrology",
    region: async (page) => {
      await page.getByText("RSA-20931").waitFor();
      await page
        .getByRole("button", { name: /^(Editar|Edit)$/ })
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.waitForTimeout(500);
      return dialog;
    },
    element: true,
  },
  {
    name: "metrologia-legal-regra-sugerida",
    dir: "cadastros",
    country: "MX",
    timeZone: "America/Mexico_City",
    url: "/dashboard/assets/new",
    region: async (page) => {
      await page.locator("#assetType").fill("Balan");
      await page.getByRole("option", { name: "Balança Digital" }).click();
      await page.locator("#customer").fill("Mercado");
      await page.getByRole("option", { name: /Mercado Central/ }).click();
      await page
        .locator("[aria-labelledby='metrologyRegime-label']")
        .getByText(/^(Metrologia legal|Legal metrology)$/)
        .click();
      await page
        .getByRole("button", { name: /^(Usar esta regra|Use this rule)$/ })
        .click();
      const box = page
        .locator("div.rounded-xl.border")
        .filter({ has: page.locator("#regulatedWindows") });
      await box.waitFor();
      await page.waitForTimeout(500);
      return box;
    },
    element: true,
  },
  {
    name: "metrologia-legal-instrumento",
    dir: "cadastros",
    country: "ES",
    timeZone: "Europe/Madrid",
    url: `/dashboard/assets/${ES_ASSET.publicId}`,
    region: async (page) => {
      await page.getByText("T11573").waitFor();
      const rows = page.locator("[data-slot='property-rows']").first();
      await page.waitForTimeout(500);
      return rows;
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
        viewport: { width: WIDTH, height: HEIGHT },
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
