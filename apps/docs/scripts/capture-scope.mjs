/* oxlint-disable no-await-in-loop */
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
    email: { type: "string", default: "admin@laboratorio.test" },
    copy: { type: "string" },
    only: { type: "string" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const LAB_DIR = here("../content/docs/laboratorio/");
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-12T15:00:00-03:00");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const scopeContract = await tsImport(
  "../../../packages/contracts/src/endpoints/accredited-scope.ts",
  import.meta.url,
);
const jobsContract = await tsImport(
  "../../../packages/contracts/src/jobs.ts",
  import.meta.url,
);
const accreditationsContract = await tsImport(
  "../../../packages/contracts/src/endpoints/accreditations.ts",
  import.meta.url,
);

const ACCREDITATIONS =
  accreditationsContract.laboratoryAccreditationListSchema.parse({
    accreditations: [
      {
        id: 1,
        bodyCode: "cgcre",
        bodyName: null,
        number: "0123",
        scopeLabel: null,
        unitId: null,
        grantedAt: null,
        validFrom: "2025-03-01",
        validUntil: "2029-02-27",
        active: true,
        position: 0,
        scopeUrl: null,
        markImageUrl: null,
        combinedMarkImageUrl: null,
        combinedMarkAuthorized: false,
        markOnLabels: false,
        status: "active",
        scopeLineCount: 0,
      },
    ],
  });

const SCALE_TYPE = { id: 3, name: "Balança" };
const THERMOMETER_TYPE = { id: 7, name: "Termômetro digital" };
const BALANCE_METHOD = {
  rootId: 12,
  name: "Calibração de balanças",
  version: 3,
};

function scopeResponse(unit) {
  const stamp = "2026-11-02T13:00:00.000Z";
  return scopeContract.accreditedScopeResponseSchema.parse({
    unit,
    assetTypes: [SCALE_TYPE, THERMOMETER_TYPE],
    methods: [
      BALANCE_METHOD,
      { rootId: 15, name: "Calibração de termômetros", version: 1 },
    ],
    lines: [
      {
        id: 41,
        unitId: unit.unitId,
        quantityKind: "mass",
        rangeMin: 0,
        rangeMax: 200,
        rangeUnit: "kg",
        cmcType: "linear",
        cmcA: 0.5,
        cmcB: 0.00002,
        cmcUnit: "g",
        coverageFactor: 2,
        description: "Balanças classe III",
        validFrom: null,
        validUntil: null,
        assetTypeId: SCALE_TYPE.id,
        methodRootIds: [BALANCE_METHOD.rootId],
        createdAt: stamp,
        updatedAt: stamp,
      },
      {
        id: 42,
        unitId: unit.unitId,
        quantityKind: "temperature",
        rangeMin: -30,
        rangeMax: 150,
        rangeUnit: "°C",
        cmcType: "fixed",
        cmcA: 0.12,
        cmcB: null,
        cmcUnit: "°C",
        coverageFactor: 2,
        description: null,
        validFrom: null,
        validUntil: null,
        assetTypeId: null,
        methodRootIds: null,
        createdAt: stamp,
        updatedAt: stamp,
      },
    ],
  });
}

const PARTLY_OUTSIDE = jobsContract.jobScopeAssessmentSchema.parse({
  verdict: "partly_outside",
  status: "U_BELOW_CMC",
  findings: [
    {
      kind: "u_below_cmc",
      pointValue: 1000,
      pointUnit: "g",
      reportedU: "0.004",
      cmcValue: "0.52",
      cmcUnit: "g",
      scopeLineId: 41,
      message: "",
      tableKey: "pontos",
      rowIndex: 2,
    },
  ],
  pointsTotal: 5,
  pointsEvaluated: 5,
});
console.log("fixtures match the contracts");

async function waitForMail(to, since) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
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

const ACCREDITATION_LIST = /^\/api\/organization\/accreditations$/;
const SCOPE = /^\/api\/accredited-scope$/;
const JOB = /^\/api\/jobs\/[^/]+$/;

async function guard(context) {
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/")) {
      if (ACCREDITATION_LIST.test(url.pathname)) {
        return route.fulfill({ json: ACCREDITATIONS });
      }
      if (SCOPE.test(url.pathname)) {
        const response = await route.fetch();
        const real = await response.json();
        return route.fulfill({ response, json: scopeResponse(real.unit) });
      }
      if (JOB.test(url.pathname)) {
        const response = await route.fetch();
        const job = await response.json();
        return route.fulfill({
          response,
          json: { ...job, scopeAssessment: PARTLY_OUTSIDE },
        });
      }
    }
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    if (url.pathname.includes("/api/auth/")) return route.continue();
    console.warn(`  aborted ${request.method()} ${request.url()}`);
    return route.abort();
  });
}

async function newContext(browser, { locale, storageState }) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  context.setDefaultTimeout(180_000);
  context.setDefaultNavigationTimeout(180_000);
  await guard(context);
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
  await page.locator("#email").fill(args.email);
  await page.locator("#email").press("Enter");
  const mail = await waitForMail(args.email, since);
  const code = mail.Text.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error("no 6-digit code in the sign-in e-mail");
  const otp = page.locator("input[autocomplete='one-time-code']").first();
  await otp.waitFor();
  await otp.click();
  await page.keyboard.type(code);
  await page
    .waitForURL(/\/dashboard/, { timeout: 300_000, waitUntil: "commit" })
    .catch(async (error) => {
      await page.screenshot({
        path: join(tmpdir(), "capture-scope-login.png"),
      });
      throw error;
    });
  const state = await context.storageState();
  await context.close();
  return state;
}

async function reviewJobId(browser, storageState) {
  const context = await newContext(browser, {
    locale: "pt-BR",
    storageState,
  });
  const page = await context.newPage();
  await page.goto(`${args.web}/dashboard`, { waitUntil: "networkidle" });
  const response = await page.request.get(
    `${args.web}/api/jobs?status=REVIEW&limit=5`,
  );
  const body = await response.json();
  await context.close();
  const job = body.data?.[0];
  if (!job) throw new Error("no calibration in review to open");
  return job.jobId ?? String(job.id);
}

const SHOTS = [
  {
    name: "scope-settings",
    url: () => "/dashboard/settings/accredited-scope",
    region: async (page) => {
      await page.locator("#linhas-de-escopo").waitFor();
      await page.waitForTimeout(500);
      return page.locator("main");
    },
  },
  {
    name: "scope-line-dialog",
    url: () => "/dashboard/settings/accredited-scope",
    region: async (page) => {
      await page.locator("#linhas-de-escopo").waitFor();
      await page
        .getByRole("button", { name: /^(Editar|Edit)$/ })
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.waitForTimeout(500);
      return dialog;
    },
  },
  {
    name: "scope-approval-partly",
    url: (jobId) => `/dashboard/jobs/${jobId}`,
    region: async (page) => {
      await page
        .getByRole("button", { name: /Aprovar|Approve/ })
        .first()
        .click();
      const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
      await dialog.first().waitFor();
      await page.locator("[data-scope-verdict]").waitFor();
      await page.waitForTimeout(500);
      return dialog.first();
    },
  },
];

async function capture(browser, storageState, locale, shot, jobId) {
  const context = await newContext(browser, { locale, storageState });
  const page = await context.newPage();
  await page.goto(`${args.web}${shot.url(jobId)}`, {
    waitUntil: "networkidle",
  });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-scope-${shot.name}.png`);
    await page.screenshot({ path });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = 16;
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y - pad),
    width: Math.min(WIDTH, rect.width + pad * 2),
    height: Math.min(HEIGHT, rect.height + pad * 2),
  };
  const png = await page.screenshot({ clip });
  const suffix = locale === "en" ? ".en" : "";
  const webp = await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer();
  const file = `${LAB_DIR}${shot.name}${suffix}.webp`;
  await writeFile(file, webp);
  if (args.copy) {
    await writeFile(join(args.copy, `${shot.name}${suffix}.webp`), webp);
  }
  console.log(`  ${file}`);
  await context.close();
}

const browser = await chromium.launch();
try {
  const storageState = await labSession(browser);
  const jobId = await reviewJobId(browser, storageState);
  for (const locale of LOCALES) {
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      await capture(browser, storageState, locale, shot, jobId);
    }
  }
} finally {
  await browser.close();
}
