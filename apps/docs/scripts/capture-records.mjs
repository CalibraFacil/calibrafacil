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
    "service-order": { type: "string" },
    asset: { type: "string", default: "LES-BAL-002" },
    standard: { type: "string", default: "F1-77120" },
    nc: { type: "string" },
    capa: { type: "string", default: "1" },
    only: { type: "string" },
    out: { type: "string" },
    width: { type: "string", default: "1440" },
    full: { type: "boolean", default: false },
    png: { type: "boolean", default: false },
  },
});

const LOCALES =
  args.locale === "all" ? ["pt-BR", "en"] : [args.locale].filter(Boolean);
for (const locale of LOCALES) {
  if (locale !== "pt-BR" && locale !== "en") {
    throw new Error(`--locale must be pt-BR, en or all, not ${locale}`);
  }
}
const DOCS = here("../content/docs/");
const OUT = args.out ? args.out.replace(/\/?$/, "/") : null;
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = Number(args.width);
const HEIGHT = WIDTH < 600 ? 844 : 1000;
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

const COMMENT = {
  "pt-BR": {
    service_order:
      "Cliente pediu para segurar o reparo até a próxima semana; liguei para confirmar o orçamento.",
    asset:
      "O cliente avisou que a balança muda de bancada em janeiro; conferir o nível na próxima visita.",
    reference_standard:
      "Renovação agendada com o laboratório de referência para 18/12.",
    non_conformance:
      "Separei os certificados emitidos desde agosto para a avaliação de impacto.",
    corrective_action:
      "Plano de ação revisado com a equipe na reunião de segunda.",
  },
  en: {
    service_order:
      "The customer asked to hold the repair until next week; I called to confirm the quote.",
    asset:
      "The customer said the balance moves to another bench in January; check the level on the next visit.",
    reference_standard:
      "Renewal booked with the reference laboratory for 12/18.",
    non_conformance:
      "I set aside the certificates issued since August for the impact assessment.",
    corrective_action:
      "Action plan reviewed with the team at Monday's meeting.",
  },
};

async function mockComments(context, locale) {
  await context.route("**/api/records/*/*/comments", (route) => {
    if (route.request().method() !== "GET") return route.abort();
    const [, , , recordType, recordId] = new URL(
      route.request().url(),
    ).pathname.split("/");
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        data: [
          {
            id: 1,
            recordType,
            recordId: Number(recordId),
            body: COMMENT[locale][recordType] ?? COMMENT[locale].asset,
            author: { id: "docs", name: "Tina Técnica" },
            createdAt: new Date(Date.now() - 60 * 1000).toISOString(),
          },
        ],
      }),
    });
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
    ({ appLocale }) => {
      try {
        window.localStorage.setItem("locale", appLocale);
        window.localStorage.setItem("theme", "light");
      } catch {}
    },
    { appLocale: locale },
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
  {
    name: "os-registro",
    dir: "operacao",
    path: args["service-order"]
      ? `/dashboard/service-orders/${args["service-order"]}`
      : null,
  },
  {
    name: "instrumento-registro",
    dir: "cadastros",
    path: `/dashboard/assets/${args.asset}`,
  },
  {
    name: "padrao-registro",
    dir: "laboratorio",
    path: `/dashboard/standards/${args.standard}`,
  },
  {
    name: "nc-registro",
    dir: "qualidade",
    path: args.nc ? `/dashboard/nc/${args.nc}` : null,
  },
  {
    name: "capa-registro",
    dir: "qualidade",
    path: `/dashboard/capa/${args.capa}`,
  },
];

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, { locale, storageState });
  const page = await context.newPage();
  await page.goto(`${args.web}${shot.path}`, { waitUntil: "networkidle" });
  await page.locator('[data-slot="record-layout"]').waitFor();
  await sleep(1200);
  const png = await page.screenshot({ fullPage: args.full });
  const suffix = locale === "en" ? ".en" : "";
  const phone = WIDTH < 600 ? "-phone" : "";
  const base = OUT ?? `${DOCS}${shot.dir}/`;
  const file = args.png
    ? `${base}${shot.name}${phone}${suffix}.png`
    : `${base}${shot.name}${phone}${suffix}.webp`;
  await writeFile(
    file,
    args.png ? png : await sharp(png).webp({ lossless: true }).toBuffer(),
  );
  console.log(`  ${file}`);
  await context.close();
}

if (OUT) await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  const storageState = await labSession(browser);
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      if (!shot.path) {
        console.warn(`  skipped ${shot.name}: pass its id`);
        continue;
      }
      await capture(browser, storageState, locale, shot);
    }
  }
} finally {
  await browser.close();
}
