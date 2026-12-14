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
const { tsImport } = createRequire(here("../../../package.json"))(
  "tsx/esm/api",
);

const { values: args } = parseArgs({
  options: {
    locale: { type: "string", default: "all" },
    web: { type: "string", default: "http://localhost:5173" },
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

const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;

const { ssoEndpoints } = await tsImport(
  "../../../packages/contracts/src/endpoints/sso.ts",
  import.meta.url,
);
const instanceProvider = (body) =>
  ssoEndpoints.instanceProvider.response.parse(body);

const ONE_LABORATORY = instanceProvider({ provider: { name: "Microsoft" } });
const SEVERAL_LABORATORIES = instanceProvider({ provider: null });

const TEXT = {
  "pt-BR": {
    oneButton: "Entrar com Microsoft",
    openSsoForm: "Entrar com SSO corporativo",
    refused: "O provedor de identidade recusou o acesso",
    expired: "O login por SSO expirou",
    slug: "laboratorio-exemplo",
    email: "tecnico@laboratorio-exemplo.com.br",
  },
  en: {
    oneButton: "Sign in with Microsoft",
    openSsoForm: "Sign in with corporate SSO",
    refused: "The identity provider refused access",
    expired: "The SSO sign-in expired",
    slug: "example-laboratory",
    email: "technician@example-laboratory.com",
  },
};

const credentialsCard = (page) => page.locator("form:has(#email)");
const ssoCard = (page) => page.locator("form:has(#organizationSlug)");

const SHOTS = [
  {
    name: "one-button",
    fixture: ONE_LABORATORY,
    url: "/sign-in",
    async region(page, text) {
      await page.getByRole("button", { name: text.oneButton }).waitFor();
      return credentialsCard(page);
    },
  },
  {
    name: "form",
    fixture: SEVERAL_LABORATORIES,
    url: "/sign-in",
    async region(page, text) {
      await page.getByRole("button", { name: text.openSsoForm }).click();
      const card = ssoCard(page);
      await card.locator("#organizationSlug").fill(text.slug);
      await card.locator("#ssoEmail").fill(text.email);
      await card.locator("#ssoEmail").blur();
      await page.waitForTimeout(1000);
      return card;
    },
  },
  {
    name: "refused",
    fixture: ONE_LABORATORY,
    url: "/sign-in?source=sso&redirect=%2Fdashboard&error=access_denied",
    async region(page, text) {
      await page.getByText(text.refused).waitFor();
      await page.getByRole("button", { name: text.oneButton }).waitFor();
      return credentialsCard(page);
    },
  },
  {
    name: "expired",
    fixture: ONE_LABORATORY,
    url: "/sign-in?source=sso&redirect=%2Fdashboard&error=state_mismatch",
    async region(page, text) {
      await page.getByText(text.expired).waitFor();
      await page.getByRole("button", { name: text.oneButton }).waitFor();
      return credentialsCard(page);
    },
  },
];

async function guard(context, fixture) {
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      request.method() === "GET" &&
      url.pathname === "/api/sso/instance-provider"
    ) {
      return route.fulfill({ json: fixture });
    }
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    console.warn(`  aborted ${request.method()} ${request.url()}`);
    return route.abort();
  });
}

async function newContext(browser, { locale, fixture }) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
  });
  await guard(context, fixture);
  await context.addInitScript((appLocale) => {
    try {
      window.localStorage.setItem("locale", appLocale);
      window.localStorage.setItem("theme", "light");
    } catch {}
  }, locale);
  return context;
}

async function capture(browser, locale, shot) {
  const context = await newContext(browser, { locale, fixture: shot.fixture });
  const page = await context.newPage();
  await page.goto(`${args.web}${shot.url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page, TEXT[locale]).catch(async (error) => {
    const path = join(tmpdir(), `capture-sso-${shot.name}.png`);
    await page.screenshot({ path });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = 32;
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y - pad),
    width: rect.width + pad * 2,
    height: rect.height + pad * 2,
  };
  const png = await page.screenshot({ clip });
  const suffix = locale === "en" ? ".en" : "";
  const file = `${OUT}acesso-sso-${shot.name}${suffix}.webp`;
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
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of SHOTS) {
      if (ONLY && !ONLY.has(shot.name)) continue;
      await capture(browser, locale, shot);
    }
  }
} finally {
  await browser.close();
}
