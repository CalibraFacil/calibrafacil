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
    portal: { type: "string", default: "http://localhost:5174" },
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
const CERT_DIR = here("../content/docs/certificados/");

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-14T15:00:00+01:00");
const TOKEN = "5f0c2a8e-3b1d-4c6e-9a7f-2d4b6c8e0a12";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const signingContract = await tsImport(
  "../../../packages/contracts/src/endpoints/signing-certificates.ts",
  import.meta.url,
);
const publicContract = await tsImport(
  "../../../packages/contracts/src/public-access.ts",
  import.meta.url,
);
const profileContract = await tsImport(
  "../../../packages/contracts/src/endpoints/organization-profile.ts",
  import.meta.url,
);

const EU_LISTS = [
  { list: "eu", sequenceNumber: 399, builtAt: "2026-12-15T02:26:36.372Z" },
];

const LABS = {
  FR: {
    country: "FR",
    currency: "EUR",
    timeZone: "Europe/Paris",
    profile: {
      current: "eu_seal_qualified_certificate",
      stored: null,
      countryDefault: "eu_seal_qualified_certificate",
      allowed: ["eu_seal_qualified_certificate", "pades_advanced"],
      country: "FR",
      tsaUrl: "https://tsa.prestataire-qualifie.example/tsp",
      serverTsaConfigured: false,
      trustLists: EU_LISTS,
    },
    certificates: [
      {
        id: 7,
        unitId: 1,
        name: "Cachet du laboratoire 2026",
        serialNumber: "4F2A19C0D3E7B6A1",
        issuerCn: "Prestataire Qualifié Cachets CA",
        subjectCn: "Laboratoire Exemple SAS",
        subjectIdentifier: {
          scheme: "EU_VAT",
          value: "FR40303265045",
          country: "FR",
        },
        signingProfile: "eu_seal_qualified_certificate",
        qualifiedService: {
          territory: "FR",
          tspName: "Prestataire Qualifié SAS",
          serviceName: "Cachets électroniques qualifiés",
        },
        validFrom: "2026-03-01T00:00:00.000Z",
        validUntil: "2029-02-28T23:59:59.000Z",
        isActive: true,
        isDefault: true,
        createdAt: "2026-03-02T09:12:00.000Z",
        createdByName: "Claire Martin",
        revokedAt: null,
        revokedReason: null,
        status: "valid",
      },
    ],
  },
  DE: {
    country: "DE",
    currency: "EUR",
    timeZone: "Europe/Berlin",
    profile: {
      current: "named_release",
      stored: null,
      countryDefault: "named_release",
      allowed: [
        "eu_seal_qualified_certificate",
        "pades_advanced",
        "named_release",
      ],
      country: "DE",
      tsaUrl: null,
      serverTsaConfigured: false,
      trustLists: EU_LISTS,
    },
    certificates: [],
  },
};

for (const lab of Object.values(LABS)) {
  signingCertificateFixtures(lab);
}
console.log("fixtures match the contracts");

function signingCertificateFixtures(lab) {
  return {
    profile:
      signingContract.signingCertificateEndpoints.getProfile.response.parse({
        profile: lab.profile,
      }),
    list: signingContract.signingCertificatesListResponseSchema.parse({
      certificates: lab.certificates,
      unit: { unitId: 1, unitName: "Siège" },
      requireSignature: false,
      unsignedIssuance: { enabled: false, reason: null },
      profile: lab.profile,
    }),
  };
}

const VERIFICATIONS = {
  "verification-eu-seal": {
    verification: publicContract.verificationResponseSchema.parse({
      valid: true,
      certificateStatus: "ISSUED",
      withdrawnAt: null,
      jobId: "CE-2026-0418",
      status: "APPROVED",
      hasDocument: true,
      lab: "Laboratoire Exemple SAS",
      accreditation: { accredited: false, number: null },
      customer: "Industries Dupont",
      certificateLanguage: "en",
      asset: { name: "Balance analytique", tag: "BAL-112" },
      service: "Étalonnage de balance",
      performedAt: "2026-12-10T09:00:00.000Z",
      approvedAt: "2026-12-11T14:20:00.000Z",
      digitalSignature: {
        signed: true,
        signedAt: "2026-12-11T14:21:07.000Z",
        signerName: "Laboratoire Exemple SAS",
        signerIdentifier: {
          scheme: "EU_VAT",
          value: "FR40303265045",
          country: "FR",
        },
        certificateSerial: "4F2A19C0D3E7B6A1",
        pdfHash: "9d4f",
        ltvEnabled: true,
      },
      signing: {
        profile: "eu_seal_qualified_certificate",
        level: "B-LT",
        releasedBy: null,
        electronicSignature: null,
      },
      isSuperseded: false,
      isAmendment: false,
      amendmentNumber: null,
      amendmentReason: null,
      supersededAt: null,
      supersededBy: null,
      supersedes: null,
    }),
    signature: publicContract.signatureVerificationResponseSchema.parse({
      signed: true,
      profile: "eu_seal_qualified_certificate",
      source: "issue",
      computedAt: "2026-12-11T14:21:07.000Z",
      verdict: {
        hashMatch: true,
        signatureCryptographicallyValid: true,
        chainValid: true,
        signerChainsToIcpRoot: true,
        certNotExpiredAtCheckDate: true,
        signaturePresent: true,
        timestampPresent: true,
        timestamp: {
          time: "2026-12-11T14:21:07.000Z",
          tsaCommonName: "Prestataire Qualifié TSA",
        },
        revocationChecked: true,
        certificateRevoked: false,
        revocationTime: null,
        validationDataEmbedded: true,
        signer: {
          commonName: "Laboratoire Exemple SAS",
          identifier: {
            scheme: "EU_VAT",
            value: "FR40303265045",
            country: "FR",
          },
          certificateSerial: "4F2A19C0D3E7B6A1",
        },
        overall: "VALID",
        details: [],
      },
    }),
  },
  "verification-named-release": {
    verification: publicContract.verificationResponseSchema.parse({
      valid: true,
      certificateStatus: "ISSUED",
      withdrawnAt: null,
      jobId: "KS-2026-0207",
      status: "APPROVED",
      hasDocument: true,
      lab: "Kalibrierlabor Beispiel GmbH",
      accreditation: { accredited: false, number: null },
      customer: "Muster Maschinenbau AG",
      certificateLanguage: "en",
      asset: { name: "Drehmomentschlüssel", tag: "DMS-041" },
      service: "Kalibrierung Drehmoment",
      performedAt: "2026-12-09T08:30:00.000Z",
      approvedAt: "2026-12-10T11:05:00.000Z",
      digitalSignature: { signed: false },
      signing: {
        profile: "named_release",
        level: null,
        releasedBy: { name: "Dr. Hanna Weber", role: "Laborleiterin" },
        electronicSignature: null,
      },
      isSuperseded: false,
      isAmendment: false,
      amendmentNumber: null,
      amendmentReason: null,
      supersededAt: null,
      supersededBy: null,
      supersedes: null,
    }),
    signature: publicContract.signatureVerificationResponseSchema.parse({
      signed: false,
      source: null,
      computedAt: null,
      verdict: null,
    }),
  },
};

const AUTH_ORGANIZATION =
  /^\/api\/auth\/lab\/organization\/(get-full-organization|list)$/;
const PROFILE = /^\/api\/organization\/profile$/;
const SIGNING_PROFILE = /^\/api\/signing\/profile$/;
const SIGNING_CERTIFICATES = /^\/api\/signing\/certificates$/;

function labFixtures(lab) {
  const signing = signingCertificateFixtures(lab);
  return [
    [
      AUTH_ORGANIZATION,
      (body) => {
        const patch = (entry) =>
          entry && typeof entry === "object"
            ? {
                ...entry,
                country: lab.country,
                countryConfirmed: true,
                timeZone: lab.timeZone,
              }
            : entry;
        return Array.isArray(body) ? body.map(patch) : patch(body);
      },
    ],
    [
      PROFILE,
      (body) =>
        profileContract.organizationProfileEndpoints.get.response.parse({
          ...body,
          country: lab.country,
          countryConfirmed: true,
          currency: lab.currency,
          timeZone: lab.timeZone,
        }),
    ],
    [SIGNING_PROFILE, () => signing.profile, { fetch: false }],
    [SIGNING_CERTIFICATES, () => signing.list, { fetch: false }],
  ];
}

function verificationFixtures(entry) {
  return [
    [
      new RegExp(`^/api/verify/${TOKEN}/signature$`),
      () => entry.signature,
      { fetch: false },
    ],
    [
      new RegExp(`^/api/verify/${TOKEN}$`),
      () => entry.verification,
      { fetch: false },
    ],
  ];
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

async function guard(context, fixtures = []) {
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/")) {
      const fixture = fixtures.find(([pattern]) => pattern.test(url.pathname));
      if (fixture) {
        if (fixture[2]?.fetch === false) {
          return route.fulfill({ json: fixture[1](null) });
        }
        const response = await route.fetch();
        const body = response.ok() ? await response.json() : null;
        return route.fulfill({ response, json: fixture[1](body) });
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

async function newContext(
  browser,
  { locale, storageState, fixtures, height = HEIGHT, timezoneId },
) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: timezoneId ?? "Europe/Paris",
    reducedMotion: "reduce",
    storageState,
  });
  await guard(context, fixtures);
  await context.clock.setFixedTime(CLOCK);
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
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

const SETTINGS = "/dashboard/settings/certificates";

const APP_SHOTS = [
  {
    name: "signing-profiles-eu-seal",
    lab: LABS.FR,
    height: 1500,
    region: async (page) => {
      await page
        .getByTestId("signing-profile-eu_seal_qualified_certificate")
        .waitFor();
      await page.getByTestId("signing-eu-trust-list").waitFor();
      await sleep(500);
      return page.locator("main").first();
    },
  },
  {
    name: "signing-profiles-named-release",
    lab: LABS.DE,
    height: 1100,
    region: async (page) => {
      await page.getByTestId("signing-without-certificate").waitFor();
      await page.getByTestId("signing-profile-named_release").waitFor();
      await sleep(500);
      return page.locator("main").first();
    },
  },
];

async function shoot(page, region, pad) {
  await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error("no region");
  return page.screenshot({
    clip: {
      x: Math.max(0, rect.x - pad),
      y: Math.max(
        0,
        rect.y + (await page.evaluate(() => window.scrollY)) - pad,
      ),
      width: Math.min(WIDTH, rect.width + pad * 2),
      height: rect.height + pad * 2,
    },
    fullPage: true,
  });
}

async function save(name, png, { trim = false } = {}) {
  await mkdir(CERT_DIR, { recursive: true });
  const file = join(CERT_DIR, `${name}.webp`);
  const image = trim
    ? sharp(
        await sharp(png)
          .trim({ background: "#ffffff", threshold: 4 })
          .toBuffer(),
      ).extend({
        top: 32,
        bottom: 32,
        left: 32,
        right: 32,
        background: "#ffffff",
      })
    : sharp(png);
  await writeFile(
    file,
    await image.webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
}

async function capture(
  browser,
  {
    name,
    url,
    fixtures,
    storageState,
    height,
    locale,
    region,
    timezoneId,
    trim,
  },
) {
  const context = await newContext(browser, {
    locale,
    storageState,
    fixtures,
    height,
    timezoneId,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) =>
    console.warn(`  page error: ${error.message}`),
  );
  try {
    await page.goto(url, { waitUntil: "networkidle" });
    const target = await region(page);
    await page.waitForLoadState("networkidle");
    const png = await shoot(page, target, 0);
    await save(`${name}${locale === "en" ? ".en" : ""}`, png, { trim });
  } catch (error) {
    const path = join(tmpdir(), `capture-signing-${name}.png`);
    await page.screenshot({ path, fullPage: true });
    console.error(`  ${name} failed; the page is in ${path}`);
    throw error;
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
});
try {
  const appShots = APP_SHOTS.filter((shot) => !ONLY || ONLY.has(shot.name));
  const storageState = appShots.length > 0 ? await labSession(browser) : null;
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of appShots) {
      await capture(browser, {
        name: shot.name,
        url: `${args.web}${SETTINGS}`,
        fixtures: labFixtures(shot.lab),
        storageState,
        height: shot.height,
        locale,
        timezoneId: shot.lab.timeZone,
        region: shot.region,
        trim: true,
      });
    }
    for (const [name, entry] of Object.entries(VERIFICATIONS)) {
      if (ONLY && !ONLY.has(name)) continue;
      await capture(browser, {
        name,
        url: `${args.portal}/v/${TOKEN}`,
        fixtures: verificationFixtures(entry),
        height: 1300,
        locale,
        region: async (page) => {
          await page.getByTestId("signing-method").waitFor();
          await sleep(600);
          return page.locator("#signature-title").locator("xpath=..");
        },
      });
    }
  }
} finally {
  await browser.close();
}
