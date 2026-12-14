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
const DOCS = here("../content/docs/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const MANAGER = "admin@laboratorio.test";
const TECHNICIAN = "tecnico@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-12T15:00:00-03:00");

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
  await context.clock.setFixedTime(CLOCK);
  await context.addInitScript((appLocale) => {
    try {
      window.localStorage.setItem("locale", appLocale);
      window.localStorage.setItem("theme", "light");
    } catch {}
  }, locale);
  return context;
}

async function session(browser, email) {
  const context = await newContext(browser, { locale: "pt-BR" });
  const page = await context.newPage();
  await page.goto(`${args.web}/sign-in`, { waitUntil: "networkidle" });
  const since = new Date(Date.now() - 1000);
  await page.locator("#email").fill(email);
  await page.locator("#email").press("Enter");
  const mail = await waitForMail(email, since);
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

function union(...locators) {
  return {
    async boundingBox() {
      const boxes = await Promise.all(
        locators.map((locator) => locator.boundingBox()),
      );
      if (boxes.some((rect) => !rect)) return null;
      const left = Math.min(...boxes.map((rect) => rect.x));
      const top = Math.min(...boxes.map((rect) => rect.y));
      const right = Math.max(...boxes.map((rect) => rect.x + rect.width));
      const bottom = Math.max(...boxes.map((rect) => rect.y + rect.height));
      return { x: left, y: top, width: right - left, height: bottom - top };
    },
  };
}

const SETTINGS_NAV =
  'nav[aria-label="Configurações"], nav[aria-label="Settings"]';

const SHOTS = [
  {
    name: "configuracoes-visao-geral",
    dir: "primeiros-passos",
    user: MANAGER,
    url: "/dashboard/settings",
    region: async (page) => {
      const header = page.locator("h1").first();
      await header.waitFor();
      await page
        .getByText(/Moeda:|Currency:/)
        .last()
        .waitFor();
      await sleep(600);
      const groups = page.locator('[data-slot="settings-group"]');
      return union(header, groups.nth(1));
    },
  },
  {
    name: "configuracoes-busca",
    dir: "primeiros-passos",
    user: MANAGER,
    url: "/dashboard/settings/profile",
    region: async (page) => {
      const nav = page.locator(SETTINGS_NAV).last();
      await nav.waitFor();
      await nav
        .getByRole("searchbox")
        .fill(
          (await page.evaluate(() => localStorage.getItem("locale"))) === "en"
            ? "mark"
            : "selo",
        );
      await sleep(400);
      const results = nav.getByRole("group");
      await results.waitFor();
      return union(nav.getByRole("searchbox"), results);
    },
    pad: 16,
  },
  {
    name: "configuracoes-bloqueadas",
    dir: "primeiros-passos",
    user: TECHNICIAN,
    url: "/dashboard/settings",
    region: async (page) => {
      const groups = page.locator('[data-slot="settings-group"]');
      await groups.nth(1).waitFor();
      await sleep(600);
      const entries = groups.nth(1).locator('[data-slot="settings-entry"]');
      return union(groups.nth(1).locator("h2"), entries.nth(2));
    },
  },
  {
    name: "configuracoes-tema",
    dir: "primeiros-passos",
    user: MANAGER,
    url: "/dashboard/settings/appearance",
    region: async (page) => {
      const row = page.locator("#tema");
      await row.waitFor();
      await row.getByRole("combobox").click();
      await page.getByRole("option").nth(2).click();
      await page
        .getByText(/^(Tema|Theme): /)
        .first()
        .waitFor();
      await sleep(400);
      return union(page.locator('[data-slot="settings-card"]').first());
    },
    full: true,
    height: 1080,
  },
  {
    name: "unidades-editor",
    dir: "plataforma",
    user: MANAGER,
    url: "/dashboard/settings/units",
    region: async (page) => {
      const section = page.locator("#unidades");
      await section.waitFor();
      await section
        .getByRole("button", { name: /^(Nova unidade|New unit)$/ })
        .click();
      const input = section.getByRole("textbox").first();
      await input.waitFor();
      await input.fill(
        (await page.evaluate(() => localStorage.getItem("locale"))) === "en"
          ? "Mass laboratory"
          : "Laboratório de massa",
      );
      await sleep(300);
      return section;
    },
  },
];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
const states = new Map();
try {
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      if (!states.has(shot.user)) {
        states.set(shot.user, await session(browser, shot.user));
      }
      const context = await newContext(browser, {
        locale,
        storageState: states.get(shot.user),
      });
      const page = await context.newPage();
      if (shot.height) {
        await page.setViewportSize({ width: WIDTH, height: shot.height });
      }
      await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
      const region = await shot.region(page);
      const suffix = locale === "en" ? ".en" : "";
      const file = `${DOCS}${shot.dir}/${shot.name}${suffix}.webp`;
      await mkdir(dirname(file), { recursive: true });
      let png;
      if (shot.full) {
        png = await page.screenshot({ type: "png" });
      } else {
        const box = await region.boundingBox();
        if (!box) throw new Error(`${shot.name}: nothing to crop`);
        const pad = shot.pad ?? 24;
        const x = Math.max(0, box.x - pad);
        const y = Math.max(0, box.y - pad);
        png = await page.screenshot({
          type: "png",
          fullPage: true,
          clip: {
            x,
            y,
            width: Math.min(WIDTH - x, box.width + pad * 2),
            height: box.height + pad * 2,
          },
        });
      }
      await sharp(png).webp({ lossless: true }).toFile(file);
      console.log(`  ${file}`);
      await context.close();
    }
  }
} finally {
  await browser.close();
}
