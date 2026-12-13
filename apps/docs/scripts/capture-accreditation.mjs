// Captures the screenshots of the accrediting body (discussion #416) for the
// docs, from the real lab app, the real client portal and the real
// certificate template:
//
//   content/docs/laboratorio/accreditation-<shot>.webp      (pt-BR)
//   content/docs/laboratorio/accreditation-<shot>.en.webp   (English)
//   content/docs/certificados/accreditation-<shot>(.en).webp
//
// What it captures, in each language, light theme, 1440 px wide, 2x:
//
//   settings-bodies    Settings → General → Accreditation, the body dropdown
//                      open (laboratorio/)
//   settings-a2la      A2LA chosen: the free-text number 7486.01 and the
//                      preview's text block (laboratorio/)
//   settings-cgcre     Cgcre chosen: the CAL input and the seal preview
//                      (certificados/)
//   settings-other     "Other body" with its name (certificados/)
//   verify-a2la        the public verification page of an A2LA certificate,
//                      its identification block (certificados/)
//   verify-cgcre       the same for a Cgcre certificate (certificados/)
//
// and once, with no language suffix (the certificate is always pt-BR):
//
//   certificate-a2la   the first page of an A2LA lab's certificate, cropped to
//                      the running header, the masthead and its text block
//                      (certificados/)
//   certificate-cgcre  the same for a Cgcre lab, with the seal (certificados/)
//
// The screens: the active organization (read by Better Auth) is the real one
// with its accreditation fields replaced, and the verification GETs are
// fixtures; every fixture is parsed with its contract's response schema
// (packages/contracts) before the browser starts. Everything else (session,
// permissions, the app shell) is the real dev stack.
//
// The certificates: the real template (packages/documents) and running header,
// fed the review fixture with the body set, rendered to PDF by the Gotenberg
// of `pnpm services:up` through the worker's own call (generatePdfFromHtml)
// and rasterized with pdftoppm.
//
// Requirements: the dev stack with the dev seed (`pnpm services:up`, then
// `pnpm dev:isolated`, which prints the web and portal ports; the API's
// database must have migration 0147), Mailpit on :8025 for the sign-in code,
// Gotenberg (GOTENBERG_URL, default http://localhost:3001), pdftoppm, Chromium
// (CHROMIUM, default /usr/bin/chromium). Playwright is loaded from apps/web,
// sharp from apps/docs' Next.js, tsx from the workspace root.
//
//   node apps/docs/scripts/capture-accreditation.mjs \
//     --web http://localhost:5403 --portal http://localhost:5404
//
//   --locale pt-BR|en|all   which page's shots (default all)
//   --only verify-a2la,...  a subset of the shots
//
// It only reads. The dev database may be shared with other sessions, so every
// request that is not a GET is aborted, except the sign-in calls
// (/api/auth/...); nothing is created, changed or deleted. Nothing is saved in
// the settings form: the shots only type into it.
/* oxlint-disable no-await-in-loop -- one shot at a time: the dev stack and its
   database are shared, and the captures must not race each other. */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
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
const React = createRequire(here("../../../packages/documents/package.json"))(
  "react",
);
const { renderToString } = createRequire(
  here("../../../packages/documents/package.json"),
)("react-dom/server");

const { values: args } = parseArgs({
  options: {
    locale: { type: "string", default: "all" },
    web: { type: "string", default: "http://localhost:5173" },
    portal: { type: "string", default: "http://localhost:5174" },
    mailpit: { type: "string", default: "http://localhost:8025" },
    gotenberg: {
      type: "string",
      default: process.env.GOTENBERG_URL ?? "http://localhost:3001",
    },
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
const LAB_DIR = here("../content/docs/laboratorio/");
const CERT_DIR = here("../content/docs/certificados/");

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-12T15:00:00-03:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Fixtures, parsed with the endpoints' response schemas.
// ---------------------------------------------------------------------------

const profileContract = await tsImport(
  "../../../packages/contracts/src/endpoints/organization-profile.ts",
  import.meta.url,
);
const publicAccess = await tsImport(
  "../../../packages/contracts/src/public-access.ts",
  import.meta.url,
);

/** The accreditation fields of the active organization, per state. */
const ACCREDITATION = {
  a2la: {
    accreditationActive: true,
    accreditationBodyCode: "a2la",
    accreditationBody: null,
    accreditationNumber: "7486.01",
    accreditationValidFrom: "2025-03-01T03:00:00.000Z",
    accreditationValidUntil: "2029-02-28T02:59:59.999Z",
  },
  cgcre: {
    accreditationActive: true,
    accreditationBodyCode: "cgcre",
    accreditationBody: null,
    accreditationNumber: "0123",
    accreditationValidFrom: "2025-03-01T03:00:00.000Z",
    accreditationValidUntil: "2029-02-28T02:59:59.999Z",
  },
  other: {
    accreditationActive: true,
    accreditationBodyCode: "other",
    accreditationBody: "Organismo Exemplo de Acreditação",
    accreditationNumber: "OEA-17025/12",
    accreditationValidFrom: "2025-03-01T03:00:00.000Z",
    accreditationValidUntil: "2029-02-28T02:59:59.999Z",
  },
};
// The profile route answers these fields with this schema: a state it refuses
// stops here.
const profileFields = profileContract.organizationProfileResponseSchema.pick({
  accreditationActive: true,
  accreditationBodyCode: true,
  accreditationBody: true,
  accreditationNumber: true,
  accreditationValidFrom: true,
  accreditationValidUntil: true,
});
for (const state of Object.values(ACCREDITATION)) profileFields.parse(state);

const VERIFY_TOKEN = "7c1e9a52-3f4b-4d1e-8a6c-2b9f0e5d7a31";
const LAB_NAME = "Laboratório Exemplo de Metrologia Ltda";

function verification(accreditation) {
  return publicAccess.verificationResponseSchema.parse({
    valid: true,
    certificateStatus: "ISSUED",
    withdrawnAt: null,
    jobId: "CAL-2026-0418",
    status: "APPROVED",
    hasDocument: true,
    lab: LAB_NAME,
    accreditation,
    customer: "Usinagem Vale do Sinos Ltda",
    asset: { name: "Manômetro analógico 0–10 bar", tag: "MAN-0042" },
    service: "Calibração de manômetro",
    performedAt: "2026-12-08T13:00:00.000Z",
    approvedAt: "2026-12-09T17:30:00.000Z",
    digitalSignature: {
      signed: true,
      signedAt: "2026-12-09T17:31:00.000Z",
      signerName: "Ana Aprovadora",
      signerCpfCnpj: "***.456.789-**",
      certificateSerial: "4F2A91C3",
      pdfHash:
        "9b1f6c0e2d4a8b7c3e5f1a2b6c8d0e4f7a9b1c3d5e7f9a0b2c4d6e8f0a1b3c5d",
      ltvEnabled: true,
    },
    isSuperseded: false,
    isAmendment: false,
    amendmentNumber: null,
    amendmentReason: null,
    supersededAt: null,
    supersededBy: null,
    supersedes: null,
  });
}

const VERIFY = {
  a2la: verification({
    accredited: true,
    number: "7486.01",
    bodyCode: "a2la",
    bodyName: "A2LA",
  }),
  cgcre: verification({
    accredited: true,
    number: "0123",
    bodyCode: "cgcre",
    bodyName: "Cgcre",
  }),
};

const SIGNATURE = publicAccess.signatureVerificationResponseSchema.parse({
  signed: true,
  source: "issue",
  computedAt: "2026-12-09T17:31:05.000Z",
  verdict: {
    hashMatch: true,
    signatureCryptographicallyValid: true,
    chainValid: true,
    signerChainsToIcpRoot: true,
    certNotExpiredAtCheckDate: true,
    signaturePresent: true,
    signer: {
      commonName: "Ana Aprovadora",
      cpfCnpj: "***.456.789-**",
      certificateSerial: "4F2A91C3",
    },
    overall: "VALID",
    details: [],
  },
});
console.log("fixtures match the contracts");

// ---------------------------------------------------------------------------
// The browser
// ---------------------------------------------------------------------------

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

const ACTIVE_ORG = /^\/api\/auth\/(lab\/)?organization\/get-full-organization$/;

/**
 * Only GETs reach the dev stack (and the sign-in calls). A shot's `fixtures`
 * answer its GETs; `accreditation` replaces the accreditation fields of the
 * active organization Better Auth reads.
 */
async function guard(context, { fixtures = [], accreditation } = {}) {
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/")) {
      const fixture = fixtures.find(([pattern]) => pattern.test(url.pathname));
      if (fixture) return route.fulfill({ json: fixture[1] });
      if (accreditation && ACTIVE_ORG.test(url.pathname)) {
        const response = await route.fetch();
        const organization = await response.json();
        return route.fulfill({
          response,
          json: organization ? { ...organization, ...accreditation } : null,
        });
      }
    }
    if (request.method() === "GET" || request.method() === "HEAD") {
      return route.continue();
    }
    if (url.pathname.includes("/api/auth/")) return route.continue();
    console.warn(`  aborted ${request.method()} ${request.url()}`);
    return route.abort();
  });
}

async function newContext(browser, { locale, storageState, ...shot }) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  await guard(context, shot);
  await context.clock.setFixedTime(CLOCK);
  await context.addInitScript((appLocale) => {
    try {
      window.localStorage.setItem("locale", appLocale);
      window.localStorage.setItem("theme", "light");
    } catch {}
  }, locale);
  return context;
}

/** Signs in to the lab app with the e-mailed code; returns the storage state. */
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
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

/** The region that holds every one of `locators` (page coordinates). */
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
    scrollIntoViewIfNeeded: () => locators[0].scrollIntoViewIfNeeded(),
  };
}

// ---------------------------------------------------------------------------
// The shots
// ---------------------------------------------------------------------------

const SETTINGS = "/dashboard/settings/organization";
const SECTION = "#acreditacao";
const BODY_SELECT = /^(Organismo de acreditação|Accreditation body)$/;

/** The accreditation section, once its preview has rendered. */
async function accreditationSection(page) {
  const section = page.locator(SECTION);
  await section.waitFor();
  await section.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  return section;
}

const SHOTS = [
  {
    name: "settings-bodies",
    dir: LAB_DIR,
    app: "web",
    url: SETTINGS,
    accreditation: ACCREDITATION.a2la,
    region: async (page) => {
      const section = await accreditationSection(page);
      await section.evaluate((element) =>
        window.scrollTo(
          0,
          element.getBoundingClientRect().top + window.scrollY - 24,
        ),
      );
      await section.getByRole("combobox", { name: BODY_SELECT }).click();
      const list = page.getByRole("listbox").first();
      await list.waitFor();
      await page.waitForTimeout(400);
      return union(section, list);
    },
  },
  {
    name: "settings-a2la",
    dir: LAB_DIR,
    app: "web",
    url: SETTINGS,
    accreditation: ACCREDITATION.a2la,
    region: async (page) => {
      const section = await accreditationSection(page);
      await section.locator('[data-accreditation-mark="text"]').waitFor();
      return section;
    },
  },
  {
    name: "settings-cgcre",
    dir: CERT_DIR,
    app: "web",
    url: SETTINGS,
    accreditation: ACCREDITATION.cgcre,
    region: async (page) => {
      const section = await accreditationSection(page);
      await section.getByRole("img", { name: /CAL 0123/ }).waitFor();
      return section;
    },
  },
  {
    name: "settings-other",
    dir: CERT_DIR,
    app: "web",
    url: SETTINGS,
    accreditation: ACCREDITATION.other,
    region: async (page) => {
      const section = await accreditationSection(page);
      await section.locator('[data-accreditation-mark="text"]').waitFor();
      return section;
    },
  },
  ...["a2la", "cgcre"].map((state) => ({
    name: `verify-${state}`,
    dir: CERT_DIR,
    app: "portal",
    url: `/v/${VERIFY_TOKEN}`,
    fixtures: [
      [new RegExp(`^/api/verify/${VERIFY_TOKEN}$`), VERIFY[state]],
      [new RegExp(`^/api/verify/${VERIFY_TOKEN}/signature$`), SIGNATURE],
    ],
    // The identification block: the certificate's facts and its
    // accreditation.
    region: async (page) => {
      const section = page.locator(
        "section[aria-labelledby='identification-title']",
      );
      await section.waitFor();
      await section
        .getByText(/escopo acreditado|accredited scope/)
        .first()
        .waitFor();
      return section;
    },
  })),
];

async function capture(browser, storageState, locale, shot) {
  const context = await newContext(browser, {
    locale,
    storageState: shot.app === "web" ? storageState : undefined,
    fixtures: shot.fixtures,
    accreditation: shot.accreditation,
  });
  const page = await context.newPage();
  const base = shot.app === "web" ? args.web : args.portal;
  await page.goto(`${base}${shot.url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-accreditation-${shot.name}.png`);
    await page.screenshot({ path });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = shot.pad ?? 16;
  // Inside the viewport, a plain screenshot: a full-page one resizes the
  // viewport, which closes an open dropdown.
  const fits = rect.y - pad >= 0 && rect.y + rect.height + pad <= HEIGHT;
  const scrollY = fits ? 0 : await page.evaluate(() => window.scrollY);
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y + scrollY - pad),
    width: Math.min(WIDTH, rect.width + pad * 2),
    height: rect.height + pad * 2,
  };
  const png = await page.screenshot({ clip, fullPage: !fits });
  const suffix = locale === "en" ? ".en" : "";
  const file = `${shot.dir}accreditation-${shot.name}${suffix}.webp`;
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
  await context.close();
}

// ---------------------------------------------------------------------------
// The certificates: real template, real Gotenberg, pdftoppm
// ---------------------------------------------------------------------------

async function captureCertificates() {
  // tsx compiles the template's JSX with the classic runtime, which reads a
  // global React (the same instance packages/documents resolves).
  globalThis.React = React;
  const documents = await tsImport(
    "../../../packages/documents/src/index.ts",
    import.meta.url,
  );
  const { massCertificateFixture } = await tsImport(
    "../../../packages/documents/src/certificate/fixtures.ts",
    import.meta.url,
  );
  const { generatePdfFromHtml } = await tsImport(
    "../../../packages/jobs-core/src/pdf-render.ts",
    import.meta.url,
  );
  const env = { GOTENBERG_URL: args.gotenberg };
  const labs = {
    a2la: { accreditationBodyCode: "a2la", accreditationNumber: "7486.01" },
    cgcre: { accreditationBodyCode: "cgcre", accreditationNumber: "0123" },
  };
  const work = await mkdtemp(join(tmpdir(), "capture-accreditation-"));
  for (const [state, lab] of Object.entries(labs)) {
    const name = `certificate-${state}`;
    if (ONLY && !ONLY.has(name)) continue;
    const data = massCertificateFixture();
    Object.assign(data.lab, lab);
    const html = renderToString(
      React.createElement(documents.CalibrationCertificateHtml, { data }),
    );
    const pdf = await generatePdfFromHtml(env, html, {
      headerHtml: documents.certificateHeaderHtmlFor(data),
      footerHtml: documents.certificateFooterHtml(),
    });
    const pdfPath = join(work, `${name}.pdf`);
    await writeFile(pdfPath, pdf);
    // Page 1 at 200 dpi: A4 is 1654 × 2339 px.
    execFileSync("pdftoppm", [
      "-png",
      "-r",
      "200",
      "-f",
      "1",
      "-l",
      "1",
      "-singlefile",
      pdfPath,
      join(work, name),
    ]);
    const page = await readFile(join(work, `${name}.png`));
    const { width } = await sharp(page).metadata();
    // The running header and the masthead (lab identity and the seal or the
    // text block): down to the rule under the masthead, the first row that is
    // dark across most of the page width.
    const height = (await mastheadRuleRow(page, width)) + 24;
    const file = `${CERT_DIR}accreditation-${name}.webp`;
    await writeFile(
      file,
      await sharp(page)
        .extract({ left: 0, top: 0, width, height })
        .webp({ lossless: true, effort: 6 })
        .toBuffer(),
    );
    console.log(`  ${file}`);
  }
}

/** The y (px) of the masthead's bottom rule on a rasterized first page. */
async function mastheadRuleRow(png, width) {
  const { data, info } = await sharp(png)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const limit = Math.round(width * Math.SQRT2 * 0.4);
  for (let y = 0; y < Math.min(limit, info.height); y += 1) {
    let dark = 0;
    for (let x = 0; x < info.width; x += 1) {
      if (data[y * info.width + x] < 96) dark += 1;
    }
    if (dark > info.width * 0.75) return y;
  }
  throw new Error("no masthead rule found on the first page");
}

await mkdir(LAB_DIR, { recursive: true });
await mkdir(CERT_DIR, { recursive: true });
await captureCertificates();
const shots = SHOTS.filter((shot) => !ONLY || ONLY.has(shot.name));
if (shots.length > 0) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  });
  try {
    const storageState = shots.some((shot) => shot.app === "web")
      ? await labSession(browser)
      : undefined;
    for (const locale of LOCALES) {
      console.log(locale);
      for (const shot of shots)
        await capture(browser, storageState, locale, shot);
    }
  } finally {
    await browser.close();
  }
}
