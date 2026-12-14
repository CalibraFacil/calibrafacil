/* oxlint-disable no-await-in-loop -- one shot at a time: the dev stack is shared and the captures must not race. */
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
  : here("../content/docs/primeiros-passos/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const LIST_FRAME = '[data-slot="list-frame"]';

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
  await page.waitForURL(/\/dashboard/, { timeout: 120_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

async function openByKeyboard(page, selector) {
  await page.locator(selector).first().focus();
  await page.keyboard.press("Enter");
  await sleep(400);
}

const SHOTS = [
  {
    name: "listas-filtros",
    path: "/dashboard/jobs?due=overdue",
    height: 520,
  },
  {
    name: "listas-menu-filtro",
    path: "/dashboard/jobs",
    height: 460,
    action: async (page) => {
      await page.keyboard.press("f");
      await sleep(300);
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowRight");
    },
  },
  {
    name: "listas-exibicao",
    path: "/dashboard/standards?grouping=validity",
    height: 560,
    action: (page) => openByKeyboard(page, '[data-slot="list-display-trigger"]'),
  },
  {
    name: "listas-agrupada",
    path: "/dashboard/standards?grouping=validity",
    height: 620,
  },
  {
    name: "listas-salvar-visao",
    path: "/dashboard/jobs?status=REVIEW&due=overdue",
    height: 540,
    action: (page) => openByKeyboard(page, '[data-slot="save-view-trigger"]'),
  },
  {
    name: "listas-selecao",
    path: "/dashboard/jobs?grouping=status",
    height: 1000,
    fullViewport: true,
    action: async (page) => {
      const boxes = page.locator('[data-slot="row-select"]');
      for (const index of [0, 1, 3]) {
        await boxes.nth(index).dispatchEvent("click");
      }
    },
  },
];

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, { locale, storageState });
  const page = await context.newPage();
  await page.goto(`${args.web}${shot.path}`, { waitUntil: "networkidle" });
  await page.locator(LIST_FRAME).first().waitFor();
  await sleep(800);
  if (shot.action) {
    await shot.action(page);
    await sleep(500);
  }
  const box = await page.locator(LIST_FRAME).first().boundingBox();
  const clip = shot.fullViewport
    ? { x: box.x - 8, y: 0, width: box.width + 16, height: HEIGHT }
    : {
        x: box.x - 8,
        y: box.y - 8,
        width: box.width + 16,
        height: Math.min(shot.height, HEIGHT - box.y + 8),
      };
  const png = await page.screenshot({ clip });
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
