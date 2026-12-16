/* oxlint-disable no-await-in-loop */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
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
    web: { type: "string", default: "http://localhost:5173" },
    mailpit: { type: "string", default: "http://localhost:8025" },
    only: { type: "string" },
    out: { type: "string" },
    queue: { type: "string" },
    approved: { type: "string" },
    bench: { type: "string" },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
for (const locale of LOCALES) {
  if (locale !== "pt-BR" && locale !== "en") {
    throw new Error(`--locale must be pt-BR, en or all, not ${locale}`);
  }
}
const OUT = args.out
  ? args.out.replace(/\/?$/, "/")
  : here("../content/docs/calibracoes/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

async function guard(context) {
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    if (url.pathname.includes("/api/auth/")) return route.continue();
    console.warn(`  aborted ${request.method()} ${request.url()}`);
    return route.abort();
  });
}

const QUEUE_LABEL = { "pt-BR": "Em revisão", en: "In review" };
for (const name of ["queue", "approved", "bench"]) {
  if (!args[name]) throw new Error(`--${name} <public id> is required`);
}
const REVIEW_QUEUE = args.queue.split(",");
if (REVIEW_QUEUE.length !== 3) {
  throw new Error("--queue takes three public ids of jobs in review");
}
const IN_REVIEW = REVIEW_QUEUE[1];
const COMMENT = {
  "pt-BR":
    "O ponto de 1000 g foi repetido: a primeira série pegou corrente de ar da porta. Ficou valendo a segunda.",
  en: "The 1000 g point was repeated: the first series caught a draught from the door. The second one stands.",
};

async function mockComments(context, locale) {
  await context.route("**/api/records/calibration_job/*/comments", (route) => {
    if (route.request().method() !== "GET") return route.abort();
    const recordId = Number(
      new URL(route.request().url()).pathname.split("/")[4],
    );
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: [
          {
            id: 1,
            recordType: "calibration_job",
            recordId,
            body: COMMENT[locale],
            author: { id: "docs", name: "Tina Técnica" },
            createdAt: "2026-12-08T20:14:00.000Z",
          },
        ],
      }),
    });
  });
}

const RENDER_FAILURE = {
  code: "signing_certificate_lapsed",
  lapse: "certificate_expired",
  expiredOn: "2026-12-01",
  icpBrasil: true,
};

async function mockRenderFailure(context, publicId) {
  await context.route(`**/api/jobs/${publicId}`, async (route) => {
    if (route.request().method() !== "GET") return route.abort();
    const response = await route.fetch();
    const job = await response.json();
    if (!job || typeof job.status !== "string" || !job.allowedActions) {
      throw new Error("unexpected job detail response");
    }
    const allowed = { allowed: true };
    const failed = {
      ...job,
      status: "RENDER_FAILED",
      approvedAt: job.approvedAt ?? job.updatedAt,
      approverName: job.approverName ?? "Rui Revisor",
      certificateUrl: null,
      renderFailure: RENDER_FAILURE,
      allowedActions: {
        ...job.allowedActions,
        approve: { allowed: false, reason: "status" },
        retry_render: allowed,
        reject: allowed,
      },
    };
    await route.fulfill({ response, json: failed });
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
  await guard(context);
  await mockComments(context, locale);
  await context.addInitScript(
    ({ appLocale, label, ids }) => {
      try {
        window.localStorage.setItem("locale", appLocale);
        window.localStorage.setItem("theme", "light");
        window.sessionStorage.setItem(
          "calibra.record-queue",
          JSON.stringify({ kind: "jobs", label, ids }),
        );
      } catch {}
    },
    { appLocale: locale, label: QUEUE_LABEL[locale], ids: REVIEW_QUEUE },
  );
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
  await page.waitForURL(/\/dashboard/, { timeout: 120_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

const SHOTS = [
  { name: "calibracao-revisao", path: `/dashboard/jobs/${IN_REVIEW}` },
  { name: "calibracao-emitida", path: `/dashboard/jobs/${args.approved}` },
  {
    name: "calibracao-atividade",
    path: `/dashboard/jobs/${IN_REVIEW}`,
    element: '[data-slot="record-timeline"]',
  },
  {
    name: "calibracao-falha-emissao",
    path: `/dashboard/jobs/${IN_REVIEW}`,
    element: '[data-slot="next-action-card"]',
    renderFailure: IN_REVIEW,
  },
  {
    name: "calibracao-bancada",
    path: `/dashboard/jobs/${args.bench}/execute`,
    action: async (page) => {
      await page.locator('[data-slot="bench-setup-pill"]').first().click();
      await sleep(500);
    },
  },
];

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, { locale, storageState });
  if (shot.renderFailure) await mockRenderFailure(context, shot.renderFailure);
  const page = await context.newPage();
  await page.goto(`${args.web}${shot.path}`, { waitUntil: "load" });
  await page
    .waitForLoadState("networkidle", { timeout: 15_000 })
    .catch(() => {});
  await sleep(2000);
  if (shot.action) {
    await shot.action(page);
  }
  const png = shot.element
    ? await page.locator(shot.element).first().screenshot()
    : await page.screenshot();
  const suffix = locale === "en" ? ".en" : "";
  const file = `${OUT}${shot.name}${suffix}.webp`;
  await writeFile(file, await sharp(png).webp({ lossless: true }).toBuffer());
  console.log(`  ${file}`);
  await context.close();
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  const storageState = await labSession(browser);
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      await capture(browser, storageState, locale, shot);
    }
  }
} finally {
  await browser.close();
}
