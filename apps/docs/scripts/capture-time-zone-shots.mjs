/* oxlint-disable no-await-in-loop */
import { writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const require = createRequire(
  fileURLToPath(new URL("../../web/package.json", import.meta.url)),
);
const { chromium } = require("@playwright/test");
const sharp = createRequire(
  createRequire(
    fileURLToPath(new URL("../package.json", import.meta.url)),
  ).resolve("next/package.json"),
)("sharp");

const { values: args } = parseArgs({
  options: {
    locale: { type: "string", default: "pt-BR" },
    web: { type: "string", default: "http://localhost:5173" },
    mailpit: { type: "string", default: "http://localhost:8025" },
    only: { type: "string" },
    clock: { type: "string" },
    explore: { type: "boolean", default: false },
  },
});

const LOCALE = args.locale;
if (LOCALE !== "pt-BR" && LOCALE !== "en") {
  throw new Error(`--locale must be pt-BR or en, not ${LOCALE}`);
}
const OUT = new URL("../content/docs/plataforma/", import.meta.url);
const SUFFIX = LOCALE === "en" ? ".en" : "";
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const wanted = (shot) => !ONLY || ONLY.has(shot);

const LAB_EMAIL = "admin@laboratorio.test";
const INSTRUMENT_TAG = "LCB-BAL-018";
const MONTREAL = "America/Toronto";
const CLOCK = args.clock ? new Date(args.clock) : new Date();
const SCALE = 2;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function guard(context) {
  await context.route("**/*", (route) => {
    const request = route.request();
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    if (new URL(request.url()).pathname.includes("/api/auth/")) {
      return route.continue();
    }
    console.warn(`  aborted ${request.method()} ${request.url()}`);
    return route.abort();
  });
}

async function organizationIn(context, timeZone) {
  await context.route(
    "**/organization/get-full-organization*",
    async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      if (
        !body ||
        typeof body.id !== "string" ||
        typeof body.name !== "string"
      ) {
        throw new Error("unexpected get-full-organization response");
      }
      await route.fulfill({ response, json: { ...body, timeZone } });
    },
  );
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

async function newContext(browser, { storageState, timeZone } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 2600 },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: LOCALE === "en" ? "en-US" : "pt-BR",
    timezoneId: timeZone ?? "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  await guard(context);
  await context.clock.setFixedTime(CLOCK);
  await context.addInitScript((locale) => {
    try {
      window.localStorage.setItem("locale", locale);
      window.localStorage.setItem("theme", "light");
    } catch {}
  }, LOCALE);
  return context;
}

async function labSession(browser) {
  const context = await newContext(browser);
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

async function box(page, selector) {
  const element = page.locator(selector).first();
  await element.waitFor({ state: "visible" });
  const rect = await element.boundingBox();
  if (!rect) throw new Error(`no box for ${selector}`);
  return rect;
}

function padded(rect, pad = 16) {
  if (!rect) throw new Error("no box to crop");
  return {
    x: Math.max(0, Math.round(rect.x - pad)),
    y: Math.max(0, Math.round(rect.y - pad)),
    width: Math.round(rect.width + 2 * pad),
    height: Math.round(rect.height + 2 * pad),
  };
}

async function openZoneSection(page) {
  await page.goto(`${args.web}/dashboard/settings/organization`, {
    waitUntil: "load",
  });
  const section = page.locator("#fuso-horario");
  await section.waitFor({ state: "visible" });
  await section.scrollIntoViewIfNeeded();
  return section;
}

async function calibrationPublicId(page) {
  for (let pageNumber = 1; pageNumber <= 20; pageNumber += 1) {
    const response = await page.request.get(
      `${args.web}/api/jobs?status=APPROVED&limit=100&page=${pageNumber}`,
    );
    if (!response.ok()) {
      throw new Error(`listing approved calibrations answered ${response.status()}`);
    }
    const { data = [], pagination } = await response.json();
    const job = data.find((row) => row.assetTag === INSTRUMENT_TAG);
    if (job?.publicId) return job.publicId;
    if (!pagination || pageNumber >= pagination.totalPages) break;
  }
  throw new Error(
    `no approved calibration of ${INSTRUMENT_TAG}: run the story demo seed`,
  );
}

async function activity(page) {
  const publicId = await calibrationPublicId(page);
  await page.goto(`${args.web}/dashboard/jobs/${publicId}`, {
    waitUntil: "load",
  });
  const list = page.getByRole("list", {
    name: /^(Atividade da calibração|Calibration activity)$/,
  });
  await list.waitFor({ timeout: 120_000 });
  const section = list.locator("xpath=ancestor::section[1]");
  return padded(await section.boundingBox(), 12);
}

const SHOTS = {
  lista: {
    async run(page) {
      await openZoneSection(page);
      await page.locator("#fuso-horario select").evaluate((select) => {
        select.size = 9;
        select.style.height = "auto";
        const options = [...select.options];
        const toronto = options.findIndex(
          (option) => option.value === "America/Toronto",
        );
        const row = select.scrollHeight / options.length;
        select.focus();
        select.scrollTop = Math.max(0, (toronto - 4) * row);
      });
      return padded(await box(page, "#fuso-horario"));
    },
  },
  mudanca: {
    async run(page) {
      await openZoneSection(page);
      await page.locator("#fuso-horario select").selectOption(MONTREAL);
      await page.locator("#fuso-horario select").blur();
      return padded(await box(page, "#fuso-horario"));
    },
  },
  "datas-sao-paulo": {
    run: (page) => activity(page),
  },
  "datas-montreal": {
    timeZone: MONTREAL,
    run: (page) => activity(page),
  },
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  args: ["--hide-scrollbars"],
});
try {
  const storageState = await labSession(browser);
  for (const [name, shot] of Object.entries(SHOTS)) {
    if (!wanted(name)) continue;
    const context = await newContext(browser, {
      storageState,
      timeZone: shot.timeZone,
    });
    if (shot.timeZone) await organizationIn(context, shot.timeZone);
    try {
      const page = await context.newPage();
      const clip = await shot.run(page);
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      if (args.explore) {
        const file = `/tmp/fuso-horario-${name}${SUFFIX}.png`;
        await page.screenshot({ path: file, fullPage: true });
        console.log(`  ${file}`, JSON.stringify(clip));
        continue;
      }
      const png = await page.screenshot({
        clip,
        animations: "disabled",
        caret: "hide",
      });
      const file = new URL(`fuso-horario-${name}${SUFFIX}.webp`, OUT);
      await writeFile(
        file,
        await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
      );
      console.log(
        `  ${fileURLToPath(file)}  ${clip.width * SCALE}×${clip.height * SCALE}`,
      );
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
