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
    report: { type: "string" },
    search: { type: "string", default: "bal" },
    customer: { type: "string", default: "lat" },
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
  : here("../content/docs/operacao/");
const REPORT = args.report ? args.report.replace(/\/?$/, "/") : null;
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const LAB_EMAIL = "admin@laboratorio.test";
const DESKTOP = { width: 1440, height: 1000 };
const PHONE = { width: 390, height: 844 };
const SCALE = 2;
const POPUP = '[data-slot="dialog-popup"]';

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

async function newContext(browser, { locale, storageState, viewport }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  await guard(context);
  await context.addInitScript((appLocale) => {
    try {
      window.localStorage.setItem("locale", appLocale);
      window.localStorage.setItem("theme", "light");
    } catch {}
  }, locale);
  return context;
}

async function labSession(browser) {
  const context = await newContext(browser, {
    locale: "pt-BR",
    viewport: DESKTOP,
  });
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

async function openNovaOs(page) {
  await page.goto(`${args.web}/dashboard/intake`, { waitUntil: "networkidle" });
  await page.getByTestId("new-service-order").first().click();
  await page.locator(POPUP).waitFor();
  await sleep(400);
}

async function searchInstrument(page) {
  await page.getByTestId("intake-instrument-search").fill(args.search);
  await page.getByTestId("intake-instrument-option").first().waitFor();
  await sleep(500);
}

async function fillServiceOrder(page, locale) {
  await searchInstrument(page);
  await page.getByTestId("intake-instrument-option").first().click();
  await page.getByTestId("intake-chosen-instrument").waitFor();
  const texts = page.locator(`${POPUP} textarea`);
  await texts
    .nth(0)
    .fill(
      locale === "en"
        ? "Display drifts with a load on the pan and never settles; the customer wants it calibrated after the adjustment."
        : "Display oscila com carga sobre o prato e não estabiliza a leitura; cliente pede calibração após o ajuste.",
    );
  await texts
    .nth(1)
    .fill(
      locale === "en"
        ? "Light scratches on the housing; seal intact; arrived in its original box."
        : "Gabinete com arranhões leves; lacre de selagem intacto; veio na caixa original.",
    );
  await page.getByTestId("intake-type-pill").click();
  await page.getByRole("option").nth(1).click();
  await page.locator('[data-slot="property-picker-extra"] input').first().fill("Braspress");
  await sleep(400);
}

async function openRequestComposer(page) {
  await page.goto(`${args.web}/dashboard/requests`, {
    waitUntil: "networkidle",
  });
  await page.getByTestId("new-request").first().click();
  await page.locator(POPUP).waitFor();
  await page.getByTestId("request-customer-input").fill(args.customer);
  await page.getByRole("option").first().waitFor();
  await sleep(300);
  await page.getByRole("option").first().click();
  await sleep(800);
}

async function fillRequest(page) {
  await openRequestComposer(page);
  const addDue = page.locator(`${POPUP} button`, {
    hasText: /Adicionar os|Adicionar o vencido|Add all|Add the overdue/,
  });
  if (await addDue.count()) await addDue.first().click();
  await page.getByTestId("request-add-instrument").click();
  await page.getByTestId("request-instrument-option").first().waitFor();
  await sleep(500);
}

const SHOTS = [
  { name: "nova-os-busca", run: async (page) => { await openNovaOs(page); await searchInstrument(page); } },
  { name: "nova-os-preenchida", run: async (page, locale) => { await openNovaOs(page); await fillServiceOrder(page, locale); } },
  { name: "registrar-solicitacao", run: (page) => fillRequest(page) },
];

async function shoot(page, { clipToPopup }) {
  if (!clipToPopup) return page.screenshot();
  const box = await page.locator(POPUP).boundingBox();
  const viewport = page.viewportSize();
  const bottom = await page.evaluate(() => {
    const popups = [
      ...document.querySelectorAll(
        '[data-slot="dialog-popup"], [data-slot="popover-popup"], [role="listbox"]',
      ),
    ];
    return Math.max(...popups.map((node) => node.getBoundingClientRect().bottom));
  });
  const y = Math.max(0, box.y - 16);
  return page.screenshot({
    clip: {
      x: Math.max(0, box.x - 16),
      y,
      width: Math.min(box.width + 32, viewport.width),
      height: Math.min(Math.max(bottom, box.y + box.height) + 16 - y, viewport.height - y),
    },
  });
}

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, {
    locale,
    storageState,
    viewport: DESKTOP,
  });
  const page = await context.newPage();
  await shot.run(page, locale);
  const suffix = locale === "en" ? ".en" : "";
  const png = await shoot(page, { clipToPopup: true });
  const file = `${OUT}${shot.name}${suffix}.webp`;
  await writeFile(file, await sharp(png).webp({ lossless: true }).toBuffer());
  console.log(`  ${file}`);
  if (REPORT && locale === "pt-BR") {
    await writeFile(`${REPORT}${shot.name}.png`, await page.screenshot());
    await page.setViewportSize(PHONE);
    await sleep(600);
    await writeFile(`${REPORT}${shot.name}-phone.png`, await page.screenshot());
    console.log(`  ${REPORT}${shot.name}{,-phone}.png`);
  }
  await context.close();
}

await mkdir(OUT, { recursive: true });
if (REPORT) await mkdir(REPORT, { recursive: true });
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
