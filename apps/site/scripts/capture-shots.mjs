/* oxlint-disable no-await-in-loop */
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const require = createRequire(
  fileURLToPath(new URL("../../web/package.json", import.meta.url)),
);
const { chromium } = require("@playwright/test");
const sharp = createRequire(
  createRequire(
    fileURLToPath(new URL("../../docs/package.json", import.meta.url)),
  ).resolve("next/package.json"),
)("sharp");

const { values: args } = parseArgs({
  options: {
    locale: { type: "string", default: "en" },
    web: { type: "string", default: "http://localhost:5173" },
    portal: { type: "string", default: "http://localhost:5174" },
    mailpit: { type: "string", default: "http://localhost:8025" },
    only: { type: "string" },
    out: { type: "string" },
    job: { type: "string" },
    token: { type: "string" },
    clock: { type: "string" },
  },
});

const LANGUAGES = {
  "pt-BR": { folder: "", browser: "pt-BR", certificate: "pt-BR" },
  en: { folder: "en/", browser: "en-US", certificate: "en" },
  "fr-CA": { folder: "fr/", browser: "fr-CA", certificate: "fr-CA" },
  es: { folder: "es/", browser: "es-419", certificate: "es-MX" },
};
const LOCALE = args.locale;
const LANGUAGE = LANGUAGES[LOCALE];
if (!LANGUAGE) {
  throw new Error(
    `--locale must be one of ${Object.keys(LANGUAGES).join(", ")}, not ${LOCALE}`,
  );
}
const OUT = new URL(
  args.out
    ? `file://${args.out.replace(/\/?$/, "/")}`
    : `../public/shots/${LANGUAGE.folder}`,
  import.meta.url,
);
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const wanted = (view) => !ONLY || ONLY.has(view);

const LAB_EMAIL = "admin@laboratorio.test";
const TECHNICIAN_EMAIL = "tecnico@laboratorio.test";
const PALETTE_QUERY = "E2";
const PORTAL_EMAIL = "qualidade@coxilhabranca.example";
const CALIBRATION = "CAL-2026-0054";
const INSTRUMENT_TAG = "LCB-BAL-018";
const INSTRUMENT_MODEL = /PX224/;
const CLOCK = args.clock ? new Date(args.clock) : new Date();

function required(name) {
  const value = args[name];
  if (!value) throw new Error(`--${name} is required for this view`);
  return value;
}

const THEMES = ["light", "dark"];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const READ_ONLY_POSTS = new Set(["/api/dashboard/nav-counts"]);

async function guard(context) {
  await context.route("**/*", (route) => {
    const request = route.request();
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    const { pathname } = new URL(request.url());
    if (pathname.includes("/api/auth/") || READ_ONLY_POSTS.has(pathname)) {
      return route.continue();
    }
    console.warn(`  aborted ${request.method()} ${request.url()}`);
    return route.abort();
  });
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

async function newContext(
  browser,
  { width, height, scale, theme, storageState, collapsedPanel = false },
) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    colorScheme: theme,
    locale: LANGUAGE.browser,
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  await guard(context);
  await context.clock.setFixedTime(CLOCK);
  await context.addInitScript(
    ([locale, colorTheme, collapsed]) => {
      try {
        window.localStorage.setItem("locale", locale);
        window.localStorage.setItem("theme", colorTheme);
        window.localStorage.setItem(
          "calibra:shell:views-panel-collapsed",
          String(collapsed),
        );
      } catch {}
    },
    [LOCALE, theme, collapsedPanel],
  );
  return context;
}

async function labSession(browser, email = LAB_EMAIL) {
  const context = await newContext(browser, {
    width: 1440,
    height: 900,
    scale: 1,
    theme: "light",
  });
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

async function portalSession(browser) {
  const context = await newContext(browser, {
    width: 1440,
    height: 900,
    scale: 1,
    theme: "light",
  });
  const page = await context.newPage();
  await page.goto(`${args.portal}/sign-in`, { waitUntil: "networkidle" });
  const since = new Date(Date.now() - 1000);
  const email = page.locator("input[type='email']").first();
  await email.fill(PORTAL_EMAIL);
  await email.press("Enter");
  const mail = await waitForMail(PORTAL_EMAIL, since);
  const link = mail.Text.match(/https?:\/\/\S*magic-link\S*/)?.[0];
  if (!link) throw new Error("no magic link in the portal e-mail");
  const url = new URL(link);
  await page.goto(`${args.portal}${url.pathname}${url.search}`, {
    waitUntil: "networkidle",
  });
  await page
    .getByRole("button", {
      name: /^(Entrar no portal|Enter the portal|Accéder au portail|Entrar al portal)$/,
    })
    .click();
  await page.waitForURL(
    (current) => !/magic-link|sign-in/.test(current.pathname),
    {
      timeout: 30_000,
    },
  );
  await page.waitForLoadState("networkidle");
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

const bottom = (rect) => rect.y + rect.height;

const RECORD = {
  url: () => `${args.web}/dashboard/jobs/${required("job")}`,
  session: "lab",
  ready: async (page) => {
    await page.locator("main table tbody tr").nth(4).waitFor();
  },
  variants: {
    desktop: {
      name: "record",
      viewport: 1432,
      scales: [1, 2],
      crop: async (page) => {
        const main = await box(page, "main");
        const table = await box(page, "main table");
        return { x: main.x, y: 8, width: 1136, height: bottom(table) + 10 - 8 };
      },
    },
    tablet: {
      name: "record-tablet",
      viewport: 776,
      collapsedPanel: true,
      scales: [1, 2],
      crop: async (page) => {
        const main = await box(page, "main");
        const table = await box(page, "main table");
        return { x: main.x, y: 0, width: 720, height: bottom(table) + 10 };
      },
    },
    phone: {
      name: "record-phone",
      viewport: 343,
      scales: [2, 3],
      crop: async (page) => {
        await page.evaluate(() => {
          const table = document.querySelector("main table");
          const headers = table?.querySelectorAll("thead th") ?? [];
          let scroller = table?.parentElement ?? null;
          while (scroller && scroller.scrollWidth <= scroller.clientWidth) {
            scroller = scroller.parentElement;
          }
          const point = headers[0];
          const error = headers[3];
          if (
            scroller &&
            point instanceof HTMLElement &&
            error instanceof HTMLElement
          ) {
            scroller.scrollLeft = error.offsetLeft - point.offsetWidth;
          }
        });
        await page.waitForTimeout(300);
        const main = await box(page, "main");
        const table = await box(page, "main table");
        return {
          x: 0,
          y: main.y,
          width: 343,
          height: bottom(table) + 10 - main.y,
        };
      },
    },
  },
};

async function sortByNextCalibration(page) {
  const header = page.locator("thead").getByRole("button", {
    name: /Próx\. calibração|Next calibration|Proch\. étalonnage|Próx\. calibración/,
  });
  await header.click();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
}

const PORTAL = {
  url: () => `${args.portal}/assets`,
  session: "portal",
  variants: {
    desktop: {
      name: "portal",
      viewport: 1448,
      scales: [1, 2],
      ready: sortByNextCalibration,
      crop: async (page) => {
        const rows = page.locator("tbody tr");
        const first = await rows.nth(0).boundingBox();
        const sixth = await rows.nth(5).boundingBox();
        const frame = await box(page, "[data-slot='list-frame']");
        return {
          x: frame.x - Math.max(0, (1136 - frame.width) / 2),
          y: first.y - 48,
          width: 1136,
          height: bottom(sixth) + 8 - (first.y - 48),
        };
      },
    },
    tablet: {
      name: "portal-tablet",
      viewport: 992,
      scales: [1, 2],
      ready: sortByNextCalibration,
      crop: async (page) => {
        const rows = page.locator("tbody tr");
        const first = await rows.nth(0).boundingBox();
        const sixth = await rows.nth(5).boundingBox();
        const frame = await box(page, "[data-slot='list-frame']");
        return {
          x: frame.x - Math.max(0, (680 - frame.width) / 2),
          y: first.y - 48,
          width: 680,
          height: bottom(sixth) + 8 - (first.y - 48),
        };
      },
    },
    phone: {
      name: "portal-phone",
      viewport: 343,
      scales: [2, 3],
      ready: async (page) => {
        await page.setViewportSize({ width: 1440, height: 1600 });
        await sortByNextCalibration(page);
        await page.setViewportSize({ width: 343, height: 1600 });
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(500);
      },
      crop: async (page) => {
        const rows = page.locator("main a[href^='/assets/']");
        const first = await rows.nth(0).boundingBox();
        const third = await rows.nth(2).boundingBox();
        if (!first || !third) throw new Error("no stacked rows");
        return {
          x: 0,
          y: first.y - 8,
          width: 343,
          height: bottom(third) + 12 - (first.y - 8),
        };
      },
    },
  },
};

const VERIFY = {
  url: () => `${args.portal}/v/${required("token")}`,
  session: null,
  prepare: async (page) => {
    await page.route(
      (url) => url.pathname === `/api/verify/${required("token")}`,
      async (route) => {
        const response = await route.fetch();
        const json = await response.json();
        await route.fulfill({
          response,
          json: { ...json, certificateLanguage: LANGUAGE.certificate },
        });
      },
    );
  },
  ready: async (page) => {
    await page.locator("[data-slot='details-list']").first().waitFor();
  },
  variants: {
    desktop: {
      name: "verify",
      viewport: 440,
      scales: [1, 2],
      crop: verifyCrop(440, true),
    },
    tablet: {
      name: "verify-tablet",
      viewport: 720,
      scales: [1, 2],
      crop: verifyCrop(720, true),
    },
    phone: {
      name: "verify-phone",
      viewport: 343,
      scales: [2, 3],
      crop: verifyCrop(343, false),
    },
  },
};

function verifyCrop(width, withDetails) {
  return async (page) => {
    const verdict = await box(page, "section[data-slot='panel']");
    const end = withDetails
      ? bottom(await box(page, "[data-slot='details-list']")) + 24
      : bottom(verdict) + 24;
    const top = verdict.y - 16;
    return { x: 0, y: top, width, height: end - top };
  };
}

const PORTAL_CERT = {
  url: async (page) => {
    await page.goto(`${args.portal}/assets?q=${INSTRUMENT_TAG}`, {
      waitUntil: "networkidle",
    });
    const href = await page
      .locator("main a[href^='/assets/']")
      .filter({ hasText: INSTRUMENT_MODEL })
      .first()
      .getAttribute("href");
    if (!href) throw new Error(`no portal page for ${INSTRUMENT_TAG}`);
    return `${args.portal}${href}`;
  },
  session: "portal",
  variants: {
    desktop: {
      name: "portal-cert",
      viewport: 362,
      scales: [1, 2],
      ready: async (page) => {
        await page.locator("main ol").last().waitFor();
      },
      crop: async (page) => {
        const timeline = page
          .locator("main ol")
          .filter({ hasText: CALIBRATION })
          .first();
        const rect = await timeline.boundingBox();
        if (!rect) throw new Error("no timeline");
        return {
          x: 0,
          y: rect.y - 18,
          width: 362,
          height: rect.height + 18 + 16,
        };
      },
    },
  },
};

const STILL_CSS = `
  html { scrollbar-gutter: auto !important; }
  [data-slot='toast-portal'], [data-slot='toast-viewport'], vite-error-overlay,
  .tsqd-parent-container, [data-tanstack-devtools] { display: none !important; }
`;

async function still(page) {
  await page.addStyleTag({ content: STILL_CSS });
  const setup = page.locator("[data-tour='activation-checklist'] button");
  if (await setup.count()) await setup.first().click();
  const passkey = page
    .locator("section")
    .filter({ has: page.locator("svg.lucide-fingerprint-pattern") })
    .locator("button");
  if (await passkey.count()) await passkey.first().click();
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.mouse.move(0, 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
}

const recordUrl = () => `${args.web}/dashboard/jobs/${required("job")}`;

async function recordReady(page) {
  await page.locator("main table tbody tr").nth(4).waitFor();
  await still(page);
}

const APP = {
  url: recordUrl,
  session: "lab",
  ready: recordReady,
  variants: {
    desktop: {
      name: "app",
      viewport: 1216,
      height: 760,
      scales: [1, 2],
      crop: async () => ({ x: 0, y: 0, width: 1216, height: 760 }),
    },
  },
};

const PALETTE = {
  url: recordUrl,
  session: "lab",
  ready: async (page) => {
    await recordReady(page);
    await page.keyboard.press("ControlOrMeta+k");
    const input = page.locator("[data-slot='command-dialog-popup'] input");
    await input.waitFor();
    await input.pressSequentially(PALETTE_QUERY, { delay: 40 });
    await page.waitForTimeout(800);
    await page.waitForLoadState("networkidle");
    await page.waitForFunction(
      () =>
        document.querySelectorAll(
          "[data-slot='command-dialog-popup'] [role='group']",
        ).length >= 2,
    );
    await page.waitForTimeout(800);
  },
  variants: {
    desktop: {
      name: "palette",
      viewport: 1216,
      height: 760,
      scales: [1, 2],
      crop: async (page) => {
        const dialog = await box(page, "[data-slot='command-dialog-popup']");
        return {
          x: dialog.x - 24,
          y: dialog.y - 24,
          width: dialog.width + 48,
          height: dialog.height + 48,
        };
      },
    },
  },
};

const INBOX = {
  url: () => `${args.web}/dashboard/inbox`,
  session: "lab",
  ready: async (page) => {
    await page.locator("[data-slot='split-view-list'] li").nth(6).waitFor();
    await still(page);
  },
  variants: {
    desktop: {
      name: "inbox",
      viewport: 600,
      height: 1000,
      scales: [1, 2],
      crop: async (page) => {
        const list = await box(page, "[data-slot='split-view-list']");
        const seventh = await page
          .locator("[data-slot='split-view-list'] li")
          .nth(6)
          .boundingBox();
        if (!seventh) throw new Error("fewer than seven notifications");
        return {
          x: 0,
          y: list.y,
          width: 600,
          height: bottom(seventh) + 8 - list.y,
        };
      },
    },
  },
};

const HOME = {
  url: () => `${args.web}/dashboard`,
  session: "technician",
  ready: async (page) => {
    await page
      .locator("main section [data-slot='card'] ul ul li")
      .nth(5)
      .waitFor();
    await still(page);
  },
  variants: {
    desktop: {
      name: "home",
      viewport: 768,
      height: 1400,
      collapsedPanel: true,
      scales: [1, 2],
      crop: async (page) => {
        const card = await box(page, "main section [data-slot='card']");
        const firstDay = page
          .locator("main section [data-slot='card'] > ul > li")
          .filter({ has: page.locator("ul > li > p") })
          .first()
          .locator("ul ul > li")
          .first();
        const row = await firstDay.boundingBox();
        if (!row) throw new Error("no calibration due this week");
        return {
          x: card.x - 16,
          y: card.y - 16,
          width: card.width + 32,
          height: bottom(row) - (card.y - 16),
        };
      },
    },
  },
};

const SAVED_VIEWS = {
  url: () => `${args.web}/dashboard/jobs?grouping=status&due=soon`,
  session: "lab",
  ready: async (page) => {
    await page.locator("[data-slot='filter-chip']").waitFor();
    await page
      .locator("tbody[data-slot='table-group-body'] tr")
      .nth(2)
      .waitFor();
    await still(page);
  },
  variants: {
    desktop: {
      name: "views",
      viewport: 1376,
      height: 900,
      scales: [1, 2],
      crop: async (page) => {
        const main = await box(page, "main");
        const header = await box(page, "main [data-slot='page-header']");
        const group = await box(page, "tbody[data-slot='table-group-body']");
        const top = header.y - 24;
        return {
          x: main.x,
          y: top,
          width: main.width,
          height: bottom(group) + 8 - top,
        };
      },
    },
  },
};

const VIEWS = {
  record: RECORD,
  portal: PORTAL,
  verify: VERIFY,
  "portal-cert": PORTAL_CERT,
  app: APP,
  palette: PALETTE,
  inbox: INBOX,
  home: HOME,
  views: SAVED_VIEWS,
};

function whole(rect) {
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  };
}

async function capture(browser, sessions, view, variant, theme, scale) {
  const context = await newContext(browser, {
    width: variant.viewport,
    height: variant.height ?? 2400,
    scale,
    theme,
    storageState: view.session ? sessions[view.session] : undefined,
    collapsedPanel: variant.collapsedPanel ?? false,
  });
  try {
    const page = await context.newPage();
    if (view.prepare) await view.prepare(page);
    const url =
      typeof view.url === "function" && view.url.length > 0
        ? await view.url(page)
        : view.url();
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    if (view.ready) await view.ready(page);
    if (variant.ready) await variant.ready(page);
    await page.waitForTimeout(400);
    const clip = whole(await variant.crop(page));
    const png = await page.screenshot({
      clip,
      animations: "disabled",
      caret: "hide",
    });
    const width = clip.width * scale;
    const file = new URL(`${variant.name}-${theme}-${width}.webp`, OUT);
    const webp = await sharp(png)
      .webp({ lossless: true, effort: 6 })
      .toBuffer();
    await writeFile(file, webp);
    console.log(
      `  ${variant.name}-${theme}-${width}.webp  ${width}×${clip.height * scale}`,
    );
    return clip;
  } finally {
    await context.close();
  }
}

async function captureOpenGraph(browser, sessions) {
  const context = await newContext(browser, {
    width: 1200,
    height: 630,
    scale: 2,
    theme: "light",
    storageState: sessions.lab,
  });
  try {
    const page = await context.newPage();
    await page.goto(`${args.web}/dashboard`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.locator("main h1").first().waitFor();
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const dismiss = page.getByRole("button", {
      name: /^(Ocultar configuração|Agora não)$/,
    });
    for (let left = await dismiss.count(); left > 0; left -= 1) {
      await dismiss.first().click();
      await page.waitForTimeout(200);
    }
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const png = await page.screenshot({
      animations: "disabled",
      caret: "hide",
    });
    const jpeg = await sharp(png)
      .resize({ width: 1200, kernel: "lanczos3" })
      .jpeg({ quality: 86, progressive: true, mozjpeg: true })
      .toBuffer();
    const file = args.out
      ? new URL("og-image.jpg", OUT)
      : new URL("../public/og-image.jpg", import.meta.url);
    await writeFile(file, jpeg);
    console.log("  og-image.jpg  1200×630");
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  args: ["--hide-scrollbars"],
});
try {
  await mkdir(OUT, { recursive: true });
  const sessions = {};
  const views = Object.entries(VIEWS).filter(([key]) => wanted(key));
  const openGraph = LOCALE === "pt-BR" && wanted("og");
  if (openGraph || views.some(([, view]) => view.session === "lab")) {
    sessions.lab = await labSession(browser);
  }
  if (views.some(([, view]) => view.session === "technician")) {
    sessions.technician = await labSession(browser, TECHNICIAN_EMAIL);
  }
  if (views.some(([, view]) => view.session === "portal")) {
    sessions.portal = await portalSession(browser);
  }
  const sizes = {};
  for (const [key, view] of views) {
    console.log(key);
    for (const variant of Object.values(view.variants)) {
      for (const theme of THEMES) {
        for (const scale of variant.scales) {
          const clip = await capture(
            browser,
            sessions,
            view,
            variant,
            theme,
            scale,
          );
          sizes[variant.name] = {
            width: clip.width * Math.max(...variant.scales),
            height: clip.height * Math.max(...variant.scales),
          };
        }
      }
    }
  }
  if (openGraph) {
    console.log("og");
    await captureOpenGraph(browser, sessions);
  }
  console.log(JSON.stringify(sizes, null, 2));
} finally {
  await browser.close();
}
