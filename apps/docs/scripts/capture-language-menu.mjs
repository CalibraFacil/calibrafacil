/* oxlint-disable no-await-in-loop */
import { writeFile } from "node:fs/promises";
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
    web: { type: "string", default: "http://localhost:5173" },
  },
});

const DOCS = here("../content/docs/primeiros-passos/");
const WIDTH = 1280;
const HEIGHT = 800;
const PAD = 16;

const SHOTS = [
  { locale: "pt-BR", browser: "pt-BR", file: "idioma-menu.webp" },
  { locale: "en", browser: "en-US", file: "idioma-menu.en.webp" },
];

async function capture(browser, shot) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 2,
    colorScheme: "light",
    locale: shot.browser,
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
  });
  await context.route("**/*", (route) => {
    const method = route.request().method();
    if (method === "GET" || method === "HEAD") return route.continue();
    console.warn(`  aborted ${method} ${route.request().url()}`);
    return route.abort();
  });
  await context.addInitScript((appLocale) => {
    try {
      window.localStorage.setItem("locale", appLocale);
      window.localStorage.setItem("theme", "light");
    } catch {}
  }, shot.locale);
  const page = await context.newPage();
  await page.goto(`${args.web}/sign-in`, { waitUntil: "networkidle" });
  const trigger = page.locator(
    "button[aria-label^='Idioma:'], button[aria-label^='Language:']",
  );
  await trigger.first().click();
  const popup = page.getByRole("menu");
  await popup.waitFor();
  await page.getByRole("menuitemradio", { name: "Deutsch" }).waitFor();
  await page.waitForTimeout(400);
  const boxes = [
    await trigger.first().boundingBox(),
    await popup.boundingBox(),
  ];
  if (boxes.some((box) => !box)) throw new Error(`${shot.file}: no region`);
  const left = Math.min(...boxes.map((box) => box.x)) - PAD;
  const top = Math.min(...boxes.map((box) => box.y)) - PAD;
  const right = Math.max(...boxes.map((box) => box.x + box.width)) + PAD;
  const bottom = Math.max(...boxes.map((box) => box.y + box.height)) + PAD;
  const clip = {
    x: Math.max(0, left),
    y: Math.max(0, top),
    width: Math.min(WIDTH, right) - Math.max(0, left),
    height: Math.min(HEIGHT, bottom) - Math.max(0, top),
  };
  const png = await page.screenshot({ clip });
  const file = `${DOCS}${shot.file}`;
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
  await context.close();
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  for (const shot of SHOTS) await capture(browser, shot);
} finally {
  await browser.close();
}
