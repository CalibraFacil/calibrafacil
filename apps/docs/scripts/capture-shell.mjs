/* oxlint-disable no-await-in-loop */
import { mkdir, writeFile } from "node:fs/promises";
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
const DOCS = here("../content/docs/");
const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 900;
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
    console.warn(`  aborted ${request.method()} ${url.pathname}`);
    return route.abort();
  });
}

async function newContext(browser, { locale, storageState }) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 2,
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

async function firstJobHref(page) {
  const link = page
    .locator("main a[href*='/dashboard/jobs/']:not([href$='/new'])")
    .first();
  await link.waitFor();
  return link.getAttribute("href");
}

const SHOTS = [
  {
    name: "primeiros-passos/paleta-registro",
    url: "/dashboard/jobs",
    region: async (page) => {
      const href = await firstJobHref(page);
      await page.goto(`${args.web}${href}`, { waitUntil: "networkidle" });
      await page.locator("main h1").first().waitFor({ timeout: 60_000 });
      await page.waitForTimeout(800);
      await page.keyboard.press("Control+k");
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.waitForTimeout(600);
      return dialog;
    },
  },
  {
    name: "primeiros-passos/atalhos",
    url: "/dashboard",
    region: async (page) => {
      await page.locator("body").click({ position: { x: 1100, y: 20 } });
      await page.keyboard.press("Shift+?");
      const sheet = page.locator("[data-slot=sheet-popup]");
      await sheet.waitFor();
      await page.waitForTimeout(500);
      return sheet;
    },
    pad: 0,
  },
  {
    name: "plataforma/caixa-de-entrada",
    url: "/dashboard",
    region: async (page) => {
      const response = await page.request.get(
        `${args.web}/api/notifications?page=1&limit=1`,
      );
      const { data = [] } = await response.json();
      const id = data[0]?.id;
      if (id === undefined) throw new Error("the inbox is empty");
      await page.goto(`${args.web}/dashboard/inbox?item=${id}`, {
        waitUntil: "networkidle",
      });
      await page.getByRole("article").waitFor({ timeout: 90_000 });
      await page.waitForTimeout(400);
      return page.locator("main");
    },
    pad: 0,
  },
  {
    name: "plataforma/notificacoes-preferencias",
    url: "/dashboard/settings/notifications",
    region: async (page) => {
      const group = page.getByRole("region", {
        name: /^(Operacionais|Operational)$/,
      });
      const rejected = group.getByRole("listitem").filter({
        hasText:
          /^(Orçamento recusado pelo cliente|Quote rejected by the customer)/,
      });
      await rejected.waitFor();
      await group.evaluate((element) =>
        element.scrollIntoView({ block: "start" }),
      );
      await page.evaluate(() => window.scrollBy(0, -16));
      await page.waitForTimeout(400);
      return {
        async boundingBox() {
          const top = await group.boundingBox();
          const bottom = await rejected.boundingBox();
          if (!top || !bottom) return null;
          return {
            x: top.x,
            y: top.y,
            width: top.width,
            height: bottom.y + bottom.height - top.y,
          };
        },
      };
    },
    pad: 2,
  },
];

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, { locale, storageState });
  const page = await context.newPage();
  await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(
      tmpdir(),
      `capture-shell-${shot.name.replace("/", "-")}.png`,
    );
    await page.screenshot({ path });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = shot.pad ?? 16;
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y - pad),
    width: Math.min(WIDTH - Math.max(0, rect.x - pad), rect.width + pad * 2),
    height: Math.min(HEIGHT - Math.max(0, rect.y - pad), rect.height + pad * 2),
  };
  const png = await page.screenshot({ clip });
  const suffix = locale === "en" ? ".en" : "";
  const file = `${DOCS}${shot.name}${suffix}.webp`;
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
  await context.close();
}

await mkdir(DOCS, { recursive: true });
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
