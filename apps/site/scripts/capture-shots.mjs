// Captures the landing page's screenshots of the real app
// (public/shots/<name>[-<theme>]-<width>.webp; see src/components/landing/
// shots.ts and shot.tsx for the names, sizes and crops).
//
// What it captures, for one language (pt-BR, en, fr-CA or es) and both
// themes:
//
// - record:      the lab app's record of CAL-2026-0093 (certificate stage),
//                desktop / tablet / phone crops;
// - portal:      the customer portal's instrument list of Laticínios Coxilha
//                Branca, by next calibration, desktop / tablet / phone;
// - verify:      the public verification page the certificate's QR code
//                opens, desktop / tablet / phone;
// - portal-cert: the certificate's line on the instrument's portal page.
//
// The certificate crops (cert-*) are of the issued PDF, which is pt-BR in
// every language, so they are shared and not captured here.
//
// Each region is captured at the CSS width the page shows it at, once per
// pixel density, and written as lossless WebP (VP8L, as the pt-BR files are)
// with sharp, which the workspace has through apps/docs' Next.js.
// pt-BR goes to public/shots, English to public/shots/en, French to
// public/shots/fr and Spanish to public/shots/es.
//
// Requirements: the dev stack running with the demo seed (`pnpm services:up`,
// then `pnpm dev:isolated`, which prints the web and portal ports), Mailpit on
// :8025 for the sign-in codes, and Chromium (CHROMIUM, default
// /usr/bin/chromium). Playwright is loaded from apps/web.
//
//   node apps/site/scripts/capture-shots.mjs --locale en \
//     --web http://localhost:5193 --portal http://localhost:5194
//
//   --locale pt-BR|en|fr-CA|es   the app's language (localStorage "locale");
//                       default en. Spanish runs in an es-419 browser, so the
//                       app writes numbers as the /es/ page does (1,234.5)
//   --only record,portal,verify,portal-cert   a subset of the views
//   --out <dir>         where to write (default: public/shots[/en|/fr|/es])
//
// It only reads. The dev database may be shared with other sessions, so every
// request that is not a GET is aborted, except the two sign-in flows' own
// calls (/api/auth/...). The clock is fixed at the day the pt-BR shots were
// taken, so "overdue for N days" reads the same in every language.
/* oxlint-disable no-await-in-loop -- one page at a time: the dev stack and its
   database are shared, and the captures must not race each other. */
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
  },
});

/** Per language: the folder under public/shots and the browser's language. */
const LANGUAGES = {
  "pt-BR": { folder: "", browser: "pt-BR" },
  en: { folder: "en/", browser: "en-US" },
  "fr-CA": { folder: "fr/", browser: "fr-CA" },
  es: { folder: "es/", browser: "es-419" },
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

// The demo records the page follows (calibration-example.ts).
const LAB_EMAIL = "admin@laboratorio.test";
const PORTAL_EMAIL = "qualidade@coxilhabranca.example";
const CALIBRATION = "CAL-2026-0093";
const INSTRUMENT_TAG = "LCB-BAL-009";
const VERIFICATION_TOKEN = "f69be98c-eb40-4ef5-b471-ca61d1af2c91";
// The day the pt-BR shots were captured (Laticínios' list says "overdue for
// 6 days" of a 06/12 due date), in the lab's zone.
const CLOCK = new Date("2026-12-12T10:00:00-03:00");

const THEMES = ["light", "dark"];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Only GETs reach the shared dev database, and the sign-in calls. */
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
        // The lab app's views panel (apps/web shell-preferences.ts): the
        // tablet capture shows the icon rail only.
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

/** Signs in to the lab app with the e-mailed code; returns the storage state. */
async function labSession(browser) {
  const context = await newContext(browser, {
    width: 1440,
    height: 900,
    scale: 1,
    theme: "light",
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
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

/** Signs in to the portal with the e-mailed magic link. */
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
  // The link points at the portal's configured origin; open it on this one.
  const url = new URL(link);
  await page.goto(`${args.portal}${url.pathname}${url.search}`, {
    waitUntil: "networkidle",
  });
  // The link's page asks the person to confirm before it spends the token.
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

// ---------------------------------------------------------------------------
// The views. Each variant names its viewport (CSS px), the two pixel
// densities it is published at, and how to find its region on the page: a
// rectangle in CSS px, measured from the page's own elements so a crop always
// falls between blocks. The framing follows the pt-BR files.
// ---------------------------------------------------------------------------

/** The bounding box of the first element matching `selector`. */
async function box(page, selector) {
  const element = page.locator(selector).first();
  await element.waitFor({ state: "visible" });
  const rect = await element.boundingBox();
  if (!rect) throw new Error(`no box for ${selector}`);
  return rect;
}

const bottom = (rect) => rect.y + rect.height;

/** The calibration's record in the lab app, certificate stage. */
const RECORD = {
  url: () => `${args.web}/dashboard/jobs/${CALIBRATION}`,
  session: "lab",
  ready: async (page) => {
    await page.locator("main table tbody tr").nth(4).waitFor();
  },
  variants: {
    // The main area beside the sidebar, from the back link to the results.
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
    // The icon rail only: the main area is the crop's 720px.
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
    // Under the app bar. The results table pins its point column and
    // scrolls; scrolled until E meets the pinned column it shows the point,
    // E, U and k, as the pt-BR capture does.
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
          // Columns: point, reference mass, indication, E, U, k.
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

/** Sorts the portal's instrument list by next calibration, ascending. */
async function sortByNextCalibration(page) {
  const header = page.locator("thead").getByRole("button", {
    name: /Próx\. calibração|Next calibration|Proch\. étalonnage|Próx\. calibración/,
  });
  await header.click();
  await page.waitForLoadState("networkidle");
  await page
    .locator("tbody tr")
    .first()
    .filter({ hasText: "LCB-BAL-030" })
    .waitFor();
}

/** The customer's instrument list in the portal, by next calibration. */
const PORTAL = {
  url: () => `${args.portal}/assets`,
  session: "portal",
  variants: {
    // The list's frame (viewport − 312px) at 1136px, from the header row to
    // the sixth row.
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
          x: frame.x,
          y: first.y - 48,
          width: 1136,
          height: bottom(sixth) + 8 - (first.y - 48),
        };
      },
    },
    // The list's narrow columns, its frame 680px wide.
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
          x: frame.x,
          y: first.y - 48,
          width: 680,
          height: bottom(sixth) + 8 - (first.y - 48),
        };
      },
    },
    // The stacked rows of a phone, the first three. The phone has no sort
    // control: the list is sorted at desktop width, then the window narrows,
    // and the page keeps its sort.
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

/** The public page the certificate's QR code opens. */
const VERIFY = {
  url: () => `${args.portal}/v/${VERIFICATION_TOKEN}`,
  session: null,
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
    // A phone shows the verdict only.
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

/** The certificate's line on the instrument's page in the portal. */
const PORTAL_CERT = {
  url: async (page) => {
    await page.goto(`${args.portal}/assets?q=${INSTRUMENT_TAG}`, {
      waitUntil: "networkidle",
    });
    const href = await page
      .locator("main a[href^='/assets/']")
      .filter({ hasText: /AUY220/ })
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

const VIEWS = {
  record: RECORD,
  portal: PORTAL,
  verify: VERIFY,
  "portal-cert": PORTAL_CERT,
};

/** Rounds a crop to whole CSS pixels, so every density gets the same one. */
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
    height: 2400,
    scale,
    theme,
    storageState: view.session ? sessions[view.session] : undefined,
    collapsedPanel: variant.collapsedPanel ?? false,
  });
  try {
    const page = await context.newPage();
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

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  args: ["--hide-scrollbars"],
});
try {
  await mkdir(OUT, { recursive: true });
  const sessions = {};
  const views = Object.entries(VIEWS).filter(([key]) => wanted(key));
  if (views.some(([, view]) => view.session === "lab")) {
    sessions.lab = await labSession(browser);
  }
  if (views.some(([, view]) => view.session === "portal")) {
    sessions.portal = await portalSession(browser);
  }
  // The sizes to write into shots.ts: the larger density's pixels.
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
  console.log(JSON.stringify(sizes, null, 2));
} finally {
  await browser.close();
}
