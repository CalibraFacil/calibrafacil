/* oxlint-disable no-await-in-loop -- one sign-in and one shot at a time, in a fixed order. */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HELP = `Usage: node apps/docs/scripts/capture-home.mjs --web <url> [options]

Captures the screenshots of the My work page
(content/docs/primeiros-passos/meu-trabalho-<shot>.webp for pt-BR,
meu-trabalho-<shot>.en.webp for English) from a running dev stack seeded with
the demo laboratory (pnpm setup:dev, then pnpm dev:isolated).

Shots, light theme, 1440 px wide, 2x, cropped to one section of the page:

  minhas-calibracoes   the technician's "Minhas calibrações" (tecnico@laboratorio.test)
  solicitacoes         "Solicitações em andamento", Operação lens (admin@laboratorio.test)
  carga                "Carga da equipe", Operação lens (admin@laboratorio.test)

It signs in with the e-mail code (read from Mailpit) and then only reads: every
other request that is not a GET or HEAD is aborted. Run it against a copy of
the dev database, not the shared one: the sign-in writes a session.

Options:
  --web <url>             the lab app (default http://localhost:5173)
  --mailpit <url>         Mailpit (default http://localhost:8025)
  --locale pt-BR|en|all   which page's shots (default all)
  --only carga,...        a subset of the shots
  --out <dir>             where to write (default content/docs/primeiros-passos)
  -h, --help              show this help
`;

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(here("../../web/package.json"));
const { chromium } = require("@playwright/test");
const sharp = createRequire(
  createRequire(here("../package.json")).resolve("next/package.json"),
)("sharp");

const { values: args } = parseArgs({
  options: {
    web: { type: "string", default: "http://localhost:5173" },
    mailpit: { type: "string", default: "http://localhost:8025" },
    locale: { type: "string", default: "all" },
    only: { type: "string" },
    out: { type: "string" },
    help: { type: "boolean", short: "h", default: false },
  },
});
if (args.help) {
  console.log(HELP);
  process.exit(0);
}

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

const USERS = {
  technician: { email: "tecnico@laboratorio.test", id: "demo-technician" },
  admin: { email: "admin@laboratorio.test", id: "demo-admin" },
};

const TEXT = {
  "pt-BR": {
    mine: "Minhas calibrações",
    requests: "Solicitações em andamento",
    load: "Carga da equipe",
  },
  en: {
    mine: "My calibrations",
    requests: "Requests in progress",
    load: "Team load",
  },
};

const SHOTS = [
  { name: "minhas-calibracoes", user: "technician", region: "mine" },
  {
    name: "solicitacoes",
    user: "admin",
    lens: "operation",
    region: "requests",
  },
  { name: "carga", user: "admin", lens: "operation", region: "load" },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForCode(email, since) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const search = await fetch(
      `${args.mailpit}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=5`,
    );
    const { messages = [] } = await search.json();
    const fresh = messages.find((message) => new Date(message.Created) > since);
    if (fresh) {
      const message = await (
        await fetch(`${args.mailpit}/api/v1/message/${fresh.ID}`)
      ).json();
      const code = message.Text.match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await sleep(500);
  }
  throw new Error(`no sign-in code for ${email} in Mailpit`);
}

async function guard(context) {
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    if (url.pathname.startsWith("/api/auth/")) return route.continue();
    console.warn(`  aborted ${request.method()} ${url.pathname}`);
    return route.abort();
  });
}

async function newContext(browser, { locale, storageState, lens, userId }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  await guard(context);
  await context.addInitScript(
    (init) => {
      try {
        window.localStorage.setItem("locale", init.locale);
        window.localStorage.setItem("theme", "light");
        if (init.lens && init.userId) {
          window.localStorage.setItem(
            `calibra:home:lens:${init.userId}`,
            JSON.stringify(init.lens),
          );
        }
      } catch {}
    },
    { locale, lens, userId },
  );
  return context;
}

async function signIn(browser, user) {
  const context = await newContext(browser, { locale: "pt-BR" });
  const page = await context.newPage();
  await page.goto(`${args.web}/sign-in`, { waitUntil: "networkidle" });
  const since = new Date(Date.now() - 1000);
  await page.locator("#email").fill(user.email);
  await page.locator("#email").press("Enter");
  const code = await waitForCode(user.email, since);
  const otp = page.locator("input[autocomplete='one-time-code']").first();
  await otp.waitFor();
  await otp.click();
  await page.keyboard.type(code);
  await page.waitForURL(/\/dashboard/, { timeout: 120_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

async function capture(browser, locale, shot, storageState) {
  const context = await newContext(browser, {
    locale,
    storageState,
    lens: shot.lens,
    userId: USERS[shot.user].id,
  });
  const page = await context.newPage();
  await page.goto(`${args.web}/dashboard`, { waitUntil: "networkidle" });
  const region = page.getByRole("region", { name: TEXT[locale][shot.region] });
  try {
    await region.waitFor();
    await region.locator("[aria-busy=true]").waitFor({ state: "detached" });
  } catch (error) {
    const path = join(tmpdir(), `capture-home-${shot.name}.png`);
    await page.screenshot({ path, fullPage: true });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  }
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = 16;
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y - pad),
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  };
  const png = await page.screenshot({ clip, fullPage: true });
  const suffix = locale === "en" ? ".en" : "";
  const file = `${OUT}meu-trabalho-${shot.name}${suffix}.webp`;
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
  await context.close();
}

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  const sessions = {};
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      sessions[shot.user] ??= await signIn(browser, USERS[shot.user]);
      await capture(browser, locale, shot, sessions[shot.user]);
    }
  }
} finally {
  await browser.close();
}
