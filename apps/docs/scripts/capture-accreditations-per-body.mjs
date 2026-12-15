/* oxlint-disable no-await-in-loop */
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
    only: { type: "string" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
for (const locale of LOCALES) {
  if (locale !== "pt-BR" && locale !== "en") {
    throw new Error(`--locale must be pt-BR, en or all, not ${locale}`);
  }
}
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const LAB_DIR = here("../content/docs/laboratorio/");
const CERT_DIR = here("../content/docs/certificados/");
const GOLDEN = here("../../../packages/jobs-core/src/certificate/__golden__/");

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-14T15:00:00-03:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const accreditationContract = await tsImport(
  "../../../packages/contracts/src/endpoints/accreditations.ts",
  import.meta.url,
);
const profileContract = await tsImport(
  "../../../packages/contracts/src/endpoints/organization-profile.ts",
  import.meta.url,
);
const scopeContract = await tsImport(
  "../../../packages/contracts/src/endpoints/accredited-scope.ts",
  import.meta.url,
);

function placeholderMark(caption, tone) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160"><rect x="4" y="4" width="232" height="152" rx="14" fill="#ffffff" stroke="${tone}" stroke-width="6" stroke-dasharray="14 8"/><text x="120" y="76" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="${tone}">${caption[0]}</text><text x="120" y="106" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" fill="${tone}">${caption[1]}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

const BODY_MARK = placeholderMark(["SÍMBOLO DO", "ORGANISMO"], "#1f4e79");
const COMBINED_MARK = placeholderMark(["SELO", "COMBINADO"], "#5b5b5b");

function accreditation(overrides) {
  return accreditationContract.laboratoryAccreditationSchema.parse({
    bodyName: null,
    scopeLabel: null,
    unitId: null,
    grantedAt: null,
    validFrom: null,
    validUntil: null,
    active: true,
    position: 0,
    scopeUrl: null,
    markImageUrl: null,
    combinedMarkImageUrl: null,
    combinedMarkAuthorized: false,
    markOnLabels: false,
    status: "active",
    scopeLineCount: 0,
    ...overrides,
  });
}

const LABS = {
  MX: {
    country: "MX",
    currency: "MXN",
    timeZone: "America/Mexico_City",
    paperSize: null,
    accreditations: [
      accreditation({
        id: 11,
        bodyCode: "ema",
        number: "M-245",
        scopeLabel: "Masa",
        grantedAt: "2019-03-14",
        validFrom: "2023-03-14",
        validUntil: "2027-03-13",
        scopeLineCount: 4,
      }),
      accreditation({
        id: 12,
        bodyCode: "ema",
        number: "T-171",
        scopeLabel: "Temperatura",
        grantedAt: "2021-08-02",
        position: 1,
        scopeLineCount: 2,
      }),
      accreditation({
        id: 13,
        bodyCode: "ema",
        number: "P-186",
        scopeLabel: "Presión",
        grantedAt: "2018-05-30",
        validUntil: "2026-05-29",
        position: 2,
        status: "expired",
      }),
    ],
  },
  FR: {
    country: "FR",
    currency: "EUR",
    timeZone: "Europe/Paris",
    paperSize: null,
    accreditations: [
      accreditation({
        id: 21,
        bodyCode: "cofrac",
        number: "2-5904",
        grantedAt: "2016-01-01",
        validFrom: "2024-01-01",
        validUntil: "2028-12-31",
        scopeUrl: "https://tools.cofrac.fr/annexes/sect2/2-5904.pdf",
        markImageUrl: BODY_MARK,
        combinedMarkImageUrl: COMBINED_MARK,
        combinedMarkAuthorized: true,
        markOnLabels: true,
        scopeLineCount: 6,
      }),
    ],
  },
  AT: {
    country: "AT",
    currency: "EUR",
    timeZone: "Europe/Vienna",
    paperSize: null,
    accreditations: [
      accreditation({
        id: 31,
        bodyCode: "aa",
        number: "0612",
        markImageUrl: BODY_MARK,
        scopeLineCount: 3,
      }),
    ],
  },
  US: {
    country: "US",
    currency: "USD",
    timeZone: "America/New_York",
    paperSize: null,
    accreditations: [
      accreditation({ id: 41, bodyCode: "a2la", number: "7486.01" }),
    ],
  },
};

for (const lab of Object.values(LABS)) {
  accreditationContract.laboratoryAccreditationListSchema.parse({
    accreditations: lab.accreditations,
  });
}
console.log("fixtures match the contracts");

const AUTH_ORGANIZATION =
  /^\/api\/auth\/lab\/organization\/(get-full-organization|list)$/;
const PROFILE = /^\/api\/organization\/profile$/;
const ACCREDITATIONS = /^\/api\/organization\/accreditations$/;
const SCOPE = /^\/api\/accredited-scope$/;
const CURRENCY = /^\/api\/finance\/currency$/;

function scopeLabel(entry) {
  return `EMA ${entry.number}${entry.scopeLabel ? ` · ${entry.scopeLabel}` : ""}`;
}

function labFixtures(lab) {
  return [
    [
      AUTH_ORGANIZATION,
      (body) => {
        const patch = (entry) =>
          entry && typeof entry === "object"
            ? {
                ...entry,
                country: lab.country,
                countryConfirmed: true,
                timeZone: lab.timeZone,
              }
            : entry;
        return Array.isArray(body) ? body.map(patch) : patch(body);
      },
    ],
    [
      PROFILE,
      (body) =>
        profileContract.organizationProfileEndpoints.get.response.parse({
          ...body,
          country: lab.country,
          countryConfirmed: true,
          currency: lab.currency,
          timeZone: lab.timeZone,
          paperSize: lab.paperSize,
        }),
    ],
    [
      CURRENCY,
      () => ({ currency: lab.currency, erpSupported: false }),
      { fetch: false },
    ],
    [
      ACCREDITATIONS,
      () => ({ accreditations: lab.accreditations }),
      { fetch: false },
    ],
    [
      SCOPE,
      (body) =>
        scopeContract.accreditedScopeEndpoints.list.response.parse({
          ...body,
          accreditations: lab.accreditations
            .filter((entry) => entry.status !== "expired")
            .map((entry) => ({ id: entry.id, label: scopeLabel(entry) })),
        }),
    ],
  ];
}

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
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/")) {
      const fixture = fixtures.find(([pattern]) => pattern.test(url.pathname));
      if (fixture) {
        if (fixture[2]?.fetch === false) {
          return route.fulfill({ json: fixture[1](null) });
        }
        const response = await route.fetch();
        const body = response.ok() ? await response.json() : null;
        return route.fulfill({ response, json: fixture[1](body) });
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

async function newContext(
  browser,
  { locale, storageState, fixtures, height = HEIGHT },
) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Mexico_City",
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

const SETTINGS = "/dashboard/settings/organization";

async function openAccreditationDialog(page) {
  const list = page.getByTestId("accreditation-list");
  await list.waitFor();
  await list
    .getByRole("button", { name: /^(Editar|Edit)$/ })
    .first()
    .click();
  const dialog = page.getByRole("dialog").first();
  await dialog.waitFor();
  await sleep(500);
  return dialog;
}

const APP_SHOTS = [
  {
    name: "accreditations-list",
    dir: LAB_DIR,
    url: SETTINGS,
    lab: LABS.MX,
    region: async (page) => {
      await page.getByTestId("accreditation-list").waitFor();
      const section = page.locator("#acreditacao").first();
      await section.scrollIntoViewIfNeeded();
      await sleep(400);
      return section;
    },
  },
  {
    name: "accreditation-dialog",
    dir: LAB_DIR,
    url: SETTINGS,
    lab: LABS.FR,
    height: 1800,
    keepScroll: true,
    pad: 0,
    region: openAccreditationDialog,
  },
  {
    name: "accreditation-labels-forbidden",
    dir: LAB_DIR,
    url: SETTINGS,
    lab: LABS.AT,
    height: 1800,
    keepScroll: true,
    pad: 12,
    region: async (page) => {
      const dialog = await openAccreditationDialog(page);
      const block = dialog
        .locator("label[for='accreditation-on-labels']")
        .locator("xpath=..");
      await block.scrollIntoViewIfNeeded();
      await sleep(300);
      return block;
    },
  },
  {
    name: "paper-size",
    dir: LAB_DIR,
    url: SETTINGS,
    lab: LABS.US,
    region: async (page) => {
      const section = page.locator("#pais-e-regiao").first();
      await section.waitFor();
      await page.locator("#papel select").first().waitFor();
      await section.scrollIntoViewIfNeeded();
      await sleep(400);
      return section;
    },
  },
  {
    name: "scope-line-accreditation",
    dir: LAB_DIR,
    url: "/dashboard/settings/accredited-scope",
    lab: LABS.MX,
    height: 1600,
    keepScroll: true,
    pad: 0,
    region: async (page) => {
      await page
        .getByRole("button", {
          name: /^(Adicionar linha|Nova linha|Add row|New line)$/,
        })
        .first()
        .click();
      const dialog = page.getByRole("dialog").first();
      await dialog
        .getByText(/^(Acreditação|Accreditation)$/)
        .first()
        .waitFor();
      await sleep(500);
      return dialog;
    },
  },
];

const CERTIFICATE_SHOTS = [
  {
    name: "accreditation-header-ema",
    golden: "intl@1.4.0/ema-two-accreditations-letter.html",
  },
  {
    name: "accreditation-header-cofrac",
    golden: "intl@1.4.0/cofrac-marks-fr-CA.html",
  },
  { name: "accreditation-header-ukas", golden: "intl@1.4.0/ukas-mark-en.html" },
];

const GOLDEN_BODY_MARK = "data:image/png;base64,Qk9EWU1BUks=";
const GOLDEN_COMBINED_MARK = "data:image/png;base64,Q09NQklORUQ=";

async function shoot(page, region, { pad, keepScroll, height }) {
  if (!keepScroll) await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error("no region");
  if (keepScroll) {
    return page.screenshot({
      clip: {
        x: Math.max(0, rect.x - pad),
        y: Math.max(0, rect.y - pad),
        width: Math.min(WIDTH, rect.width + pad * 2),
        height: Math.min(
          height - Math.max(0, rect.y - pad),
          rect.height + pad * 2,
        ),
      },
    });
  }
  return page.screenshot({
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
}

async function save(dir, name, png) {
  await mkdir(dir, { recursive: true });
  const file = join(dir, `${name}.webp`);
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
}

async function captureApp(browser, storageState, locale, shot) {
  const height = shot.height ?? HEIGHT;
  const context = await newContext(browser, {
    locale,
    storageState,
    fixtures: labFixtures(shot.lab),
    height,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    console.warn(`  page error: ${error.message}`),
  );
  try {
    await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
    const region = await shot.region(page);
    await page.waitForLoadState("networkidle");
    const png = await shoot(page, region, {
      pad: shot.pad ?? 16,
      keepScroll: shot.keepScroll,
      height,
    });
    await save(shot.dir, `${shot.name}${locale === "en" ? ".en" : ""}`, png);
  } catch (error) {
    const path = join(tmpdir(), `capture-accreditations-${shot.name}.png`);
    await page.screenshot({ path, fullPage: true });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  } finally {
    await context.close();
  }
}

async function captureCertificate(browser, shot) {
  const html = (await readFile(join(GOLDEN, shot.golden), "utf8"))
    .replaceAll(GOLDEN_BODY_MARK, BODY_MARK)
    .replaceAll(GOLDEN_COMBINED_MARK, COMBINED_MARK);
  const context = await browser.newContext({
    viewport: { width: 860, height: 1200 },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
  });
  await context.route("**/*", (route) =>
    route.request().url().startsWith("data:")
      ? route.continue()
      : route.abort(),
  );
  const page = await context.newPage();
  await page.setContent(html, { waitUntil: "load" });
  await page.emulateMedia({ media: "print" });
  await page.addStyleTag({
    content: "body { padding: 15mm; background: #ffffff; }",
  });
  const masthead = page.locator("header.masthead").first();
  const title = page.locator(".title-block").first();
  const box = await masthead.boundingBox();
  const end = await title.boundingBox();
  if (!box || !end) throw new Error(`${shot.name}: no masthead`);
  const png = await page.screenshot({
    clip: {
      x: Math.max(0, box.x - 16),
      y: Math.max(0, box.y - 16),
      width: Math.min(860, box.width + 32),
      height: end.y + end.height - box.y + 32,
    },
  });
  await save(CERT_DIR, shot.name, png);
  await context.close();
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  for (const shot of CERTIFICATE_SHOTS) {
    if (ONLY && !ONLY.has(shot.name)) continue;
    await captureCertificate(browser, shot);
  }
  const appShots = APP_SHOTS.filter((shot) => !ONLY || ONLY.has(shot.name));
  if (appShots.length > 0) {
    const storageState = await labSession(browser);
    for (const locale of LOCALES) {
      console.log(locale);
      for (const shot of appShots) {
        await captureApp(browser, storageState, locale, shot);
      }
    }
  }
} finally {
  await browser.close();
}
