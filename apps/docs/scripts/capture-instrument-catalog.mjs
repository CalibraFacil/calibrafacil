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
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
const DOCS = here("../content/docs/");
const WIDTH = 1440;
const HEIGHT = 1100;
const CLOCK = new Date("2026-12-14T15:00:00-03:00");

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

const LAB = {
  id: "lab-1",
  name: "Laboratório Central",
  slug: "lab-1",
  members: [{ role: "admin", userId: "user-1" }],
};

const SCALE_TYPE = {
  id: 1,
  name: "Balança Digital",
  slug: "balanca-digital",
  description: "Balanças analíticas, de precisão e semi-analíticas",
  definition: [
    {
      key: "capacity",
      label: "Capacidade Máxima",
      type: "number",
      unit: "g",
      required: true,
    },
    {
      key: "resolution",
      label: "Resolução (d)",
      type: "number",
      unit: "g",
      required: true,
    },
    {
      key: "accuracyClass",
      label: "Classe de exatidão",
      type: "select",
      options: ["I", "II", "III", "IIII"],
      required: false,
    },
    {
      key: "verificationScaleInterval",
      label: "Divisão de verificação (e)",
      type: "number",
      unit: "g",
      required: false,
    },
    {
      key: "minimumCapacity",
      label: "Carga mínima (Min)",
      type: "number",
      unit: "g",
      required: false,
    },
    {
      key: "verificationScaleIntervals",
      label: "Número de divisões (n)",
      type: "number",
      required: false,
    },
    { key: "portaria", label: "Portaria", type: "text", required: false },
  ],
};

const CUSTOMER = {
  id: 10,
  name: "Mercado Central Ltda",
  tradeName: null,
  identifiers: [
    {
      id: 1,
      scheme: "BR_CNPJ",
      value: "12345678000190",
      display: "12.345.678/0001-90",
      issuingCountry: "BR",
      isPrimary: true,
      validationState: "valid",
      verification: null,
    },
  ],
  email: null,
  phone: null,
  address: null,
  compliance: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const SKY_LED = {
  key: "m:m-upx-skyled",
  kind: "model",
  modelId: "m-upx-skyled",
  brand: "UPX",
  manufacturer: null,
  model: "SKY LED",
  family: false,
  part: "instrument",
  approval: {
    name: "Portaria Inmetro 421/2026",
    number: 421,
    year: 2026,
    status: "em_vigor",
    pdfUrl: "http://sistema-sil.inmetro.gov.br/pam/PAM008838.pdf",
  },
  plate: {
    classes: ["III"],
    max: { from: 6, to: 30, unit: "kg" },
    e: { from: 2, unit: "g" },
    dEqualsE: true,
    minLoad: "20.e",
  },
  verified: true,
  match: "exact",
  brandApprox: false,
  approvalMatched: false,
};

const UPX_BRAND = {
  ...SKY_LED,
  key: "b:b-upx",
  kind: "brand",
  modelId: null,
  model: null,
  approval: null,
  plate: null,
  match: "brand_only",
};

const REVIEW = {
  syncEnabled: true,
  canDecide: true,
  lastRun: {
    startedAt: "2026-12-14T05:00:00.000Z",
    finishedAt: "2026-12-14T05:04:00.000Z",
    outcome: "ok",
    actsNew: 3,
    modelsNew: 2,
  },
  pending: [
    {
      id: "m-inove-inpscxxxxid12b40",
      brand: "Inove",
      model: "INPSC-XXXX-ID-12B 4.0",
      family: true,
      part: "instrument",
      assetTypeSlugs: ["balanca-digital"],
      approval: {
        name: "Portaria Inmetro 530/2026",
        number: 530,
        year: 2026,
        status: "em_vigor",
        pdfUrl: "http://sistema-sil.inmetro.gov.br/pam/PAM008894.pdf",
        ementa:
          "Aprovar os modelos da família INPSC-XXXX-ID-12B 4.0, de instrumentos de pesagem não automáticos, classe de exatidão III, marca INOVE",
      },
      createdAt: "2026-12-14T05:04:00.000Z",
    },
    {
      id: "m-upx-tendalxxxx",
      brand: "UPX",
      model: "Tendal X xxx",
      family: true,
      part: "instrument",
      assetTypeSlugs: ["balanca-digital"],
      approval: {
        name: "Portaria Inmetro 475/2026",
        number: 475,
        year: 2026,
        status: "em_vigor",
        pdfUrl: "http://sistema-sil.inmetro.gov.br/pam/PAM008867.pdf",
        ementa:
          "Aprovar os modelos da família Tendal X xxx, de instrumentos de pesagem não automáticos, classe de exatidão III, marca UPX",
      },
      createdAt: "2026-12-14T05:04:00.000Z",
    },
  ],
  counts: { brands: 33, models: 44, approvals: 25, pending: 2 },
};

async function mockApi(page) {
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() !== "GET") return route.abort();
    const json = (body) => route.fulfill({ json: body });
    const path = url.pathname;
    if (path.endsWith("/api/auth/lab/get-session")) return json(SESSION);
    if (path.endsWith("/api/auth/lab/organization/list")) return json([LAB]);
    if (path.endsWith("/api/auth/lab/organization/get-full-organization")) {
      return json(LAB);
    }
    if (path.endsWith("/api/notifications/unread-count"))
      return json({ count: 0 });
    if (path.endsWith("/api/notifications"))
      return json({ data: [], total: 0 });
    if (path.endsWith("/api/asset-types")) return json({ data: [SCALE_TYPE] });
    if (path.endsWith("/api/customers")) {
      return json({
        data: [CUSTOMER],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });
    }
    if (path.endsWith("/api/legal-metrology-regulations"))
      return json({ data: [] });
    if (path.endsWith("/api/instrument-catalog/search")) {
      const q = url.searchParams.get("q") ?? "";
      return json({ data: /upx|sky/i.test(q) ? [SKY_LED, UPX_BRAND] : [] });
    }
    if (path.endsWith("/api/instrument-catalog/review")) return json(REVIEW);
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

async function fillAssetHeader(page) {
  await page.locator("#assetType").fill("Balan");
  await page.getByRole("option", { name: "Balança Digital" }).click();
  await page.locator("#customer").fill("Mercado");
  await page.getByRole("option", { name: /Mercado Central/ }).click();
}

const SUGGESTIONS =
  /Sugestões da aprovação do modelo|Suggestions from the model approval/;

const SHOTS = [
  {
    name: "catalogo-busca",
    dir: "cadastros",
    url: "/dashboard/assets/new",
    region: async (page) => {
      await fillAssetHeader(page);
      await page.locator("#catalogModel").fill("upx sky");
      const row = page.getByRole("option", { name: /UPX · SKY LED/ });
      await row.waitFor();
      await page.waitForTimeout(400);
      return union(
        page.locator("label[for='catalogModel']"),
        page.getByRole("listbox"),
      );
    },
  },
  {
    name: "catalogo-sugestoes",
    dir: "cadastros",
    url: "/dashboard/assets/new",
    region: async (page) => {
      await fillAssetHeader(page);
      await page.locator("#catalogModel").fill("upx sky");
      await page.getByRole("option", { name: /UPX · SKY LED/ }).click();
      const suggestions = page.getByRole("region", { name: SUGGESTIONS });
      await suggestions.waitFor();
      await suggestions
        .getByRole("button", { name: /^(Usar|Use) .*Portaria Inmetro/ })
        .click();
      await page.waitForTimeout(400);
      return suggestions;
    },
    element: true,
  },
  {
    name: "catalogo-conferencia",
    dir: "laboratorio",
    url: "/dashboard/settings/instrument-catalog",
    region: async (page) => {
      const rows = page.getByTestId("pending-model");
      await rows.nth(1).waitFor();
      await page.waitForTimeout(400);
      return union(page.locator("h1").first(), rows.nth(1));
    },
  },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      const context = await browser.newContext({
        viewport: { width: WIDTH, height: HEIGHT },
        deviceScaleFactor: 2,
        colorScheme: "light",
        locale: locale === "en" ? "en-US" : "pt-BR",
        timezoneId: "America/Sao_Paulo",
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
      await mockApi(page);
      await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
      const region = await shot.region(page);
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
          height: box.height + pad * 2,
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
