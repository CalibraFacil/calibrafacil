// Captures the screenshots of the laboratory time-zone docs
// (content/docs/plataforma/organizacao-e-membros[.en].mdx, "Fuso horário" /
// "Time zone"), from the lab app of this branch's dev stack:
//
// - fuso-horario-lista:   Settings → Organization, the time-zone field with
//                         its list of zones open;
// - fuso-horario-mudanca: the same field after choosing America/Toronto, with
//                         the note the change shows before it is saved;
// - fuso-horario-datas-sao-paulo, fuso-horario-datas-montreal: a
//                         calibration's activity read by the laboratory in
//                         São Paulo and in Montreal (America/Toronto): the
//                         same moments, each in its laboratory's time.
//
// Written next to the page as lossless WebP at 2x, light theme: pt-BR as
// <name>.webp, English as <name>.en.webp.
//
// Requirements: the dev stack running with the demo seed and this branch's
// migrations (`pnpm dev:isolated` prints the web port), Mailpit on :8025 for
// the sign-in code, and Chromium (CHROMIUM, default /usr/bin/chromium).
// Playwright is loaded from apps/web, sharp from apps/docs' Next.js.
//
//   node apps/docs/scripts/capture-time-zone-shots.mjs --locale en \
//     --web http://localhost:5253
//
//   --locale pt-BR|en   the app's language (localStorage "locale"); default pt-BR
//   --only lista,mudanca,datas-sao-paulo,datas-montreal   a subset
//   --explore           full-page PNGs in /tmp instead (to frame the crops)
//
// It only reads. Every request that is not a GET is aborted, except the
// sign-in's own calls (/api/auth/...), so choosing a zone is never saved. The
// Montreal laboratory is the demo laboratory's own organization as Better
// Auth returns it, with `timeZone` set to America/Toronto (the field the
// settings page and the dashboard read the zone from); the API's answers are
// the real ones. The clock is fixed so the shots read the same in both
// languages.
/* oxlint-disable no-await-in-loop -- one page at a time: the dev stack is
   shared, and the captures must not race each other. */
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
const CALIBRATION = "CAL-2026-0093";
const MONTREAL = "America/Toronto";
const CLOCK = new Date("2026-12-12T13:00:00.000Z");
const SCALE = 2;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Only GETs reach the dev database, and the sign-in calls. */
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

/**
 * The active organization as Better Auth answers it, in another zone: the
 * real response with `timeZone` replaced (and refused unless the response is
 * the organization it should be).
 */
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

/** The newest Mailpit message to `to` received after `since`. */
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
    // Tall enough that the settings' sticky save bar sits below every crop.
    viewport: { width: 1280, height: 2600 },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: LOCALE === "en" ? "en-US" : "pt-BR",
    // The browser runs where the laboratory is.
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

/** Signs in with the e-mailed code; returns the storage state. */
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

/** The settings page scrolled to the time-zone section. */
async function openZoneSection(page) {
  await page.goto(`${args.web}/dashboard/settings/organization`, {
    waitUntil: "load",
  });
  const section = page.locator("#fuso-horario");
  await section.waitFor({ state: "visible" });
  await section.scrollIntoViewIfNeeded();
  return section;
}

/** The calibration's activity (its moments, with the time of day). */
async function activity(page) {
  await page.goto(`${args.web}/dashboard/jobs/${CALIBRATION}`, {
    waitUntil: "load",
  });
  // The record's activity (RecordActivity): its event list, named after it,
  // with the section around it.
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
      // A native list opens outside the page, where no screenshot reaches:
      // show it in place, as a list box scrolled to the zones around
      // Montreal's.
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
