/* oxlint-disable no-await-in-loop */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const run = promisify(execFile);
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const webRequire = createRequire(here("../../web/package.json"));
const jobsCoreRequire = createRequire(
  here("../../../packages/jobs-core/package.json"),
);
const sharp = createRequire(
  createRequire(here("../package.json")).resolve("next/package.json"),
)("sharp");
const { tsImport } = createRequire(here("../../../package.json"))(
  "tsx/esm/api",
);

const { values: args } = parseArgs({
  options: {
    part: { type: "string", default: "all" },
    locale: { type: "string", default: "all" },
    web: { type: "string", default: "http://localhost:5173" },
    portal: { type: "string", default: "http://localhost:5174" },
    mailpit: { type: "string", default: "http://localhost:8025" },
    gotenberg: { type: "string", default: "http://localhost:3001" },
    job: { type: "string" },
    token: { type: "string" },
    customer: { type: "string" },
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
  : here("../content/docs/certificados/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;
const PARTS = args.part === "all" ? ["screens", "certificates"] : [args.part];

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const VERIFICATION_URL =
  "https://verificar.example.com/v/3f6c2a9e-8b1d-4f7a-9c35-0d2e6b8a1f47";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function webp(png) {
  return sharp(png).webp({ lossless: true, effort: 6 }).toBuffer();
}

function formula(outputKey, role, group, extra = {}) {
  return {
    outputKey,
    expression: "x",
    scope: { kind: "table_row", tableKey: "pontos" },
    reporting: { role, group },
    ...extra,
  };
}

function certificateJob(text) {
  return {
    jobId: "CAL-2026-0418",
    verificationToken: "3f6c2a9e-8b1d-4f7a-9c35-0d2e6b8a1f47",
    organizationId: "org-example",
    unitId: 1,
    performedAt: new Date("2026-06-25T13:00:00Z"),
    approvedAt: new Date("2026-06-26T17:30:00Z"),
    approverName: "Helena Duarte",
    signatory: {
      recordId: 1,
      name: "Helena Duarte",
      title: text.signatoryTitle,
      assetTypeId: null,
      scopeDescription: null,
      authorizedAt: "2026-01-05T12:00:00.000Z",
    },
    traceability: {
      verified: true,
      evaluatedAt: "2026-06-26T17:30:00.000Z",
      providers: [
        {
          name: "Laboratório Nacional de Massa",
          accreditationNumber: "CAL 0042",
        },
      ],
      failures: [],
    },
    lab: {
      name: "Laboratório Exemplo de Calibração",
      cnpj: "48.291.736/0001-55",
      street: "Rua das Balanças",
      number: "120",
      city: "Canoas",
      state: "RS",
      cep: "92010-000",
      phone: "+55 51 3333-0100",
      email: "certificados@laboratorio-exemplo.example",
      website: "laboratorio-exemplo.example",
      accreditationNumber: "0999",
      accreditationBody: "Cgcre",
      accreditationActive: true,
      technicalManagerTitle: null,
    },
    customer: text.customer,
    asset: {
      name: text.item,
      serialNumber: "BX-77410",
      tag: "BAL-012",
      model: "AX-6200",
      manufacturer: "Ponderis",
    },
    environmentalSnapshot: {
      temperature: 20.6,
      humidity: 48,
      pressure: 1012.4,
      recordedAt: "2026-06-25T13:00:00.000Z",
      recordedBy: "user-tech",
      limits: null,
      withinLimits: true,
      outOfLimitsJustification: null,
    },
    methodSnapshot: {
      methodId: 6,
      methodName: text.method,
      methodVersion: 4,
      accreditedScope: true,
      engineVersion: "2.4.0",
      certificateContent: {
        procedureCode: "PC-012",
        referenceStandards: ["OIML R 76-1", "EURAMET cg-18"],
      },
      dataFields: [
        {
          key: "pontos",
          label: "Pontos",
          type: "table",
          tableRole: "calibration_points",
          pointColumn: "carga_nominal",
          columns: [
            {
              key: "carga_nominal",
              label: "Carga nominal",
              type: "number",
              unit: "g",
              quantityKind: "reference",
            },
          ],
        },
      ],
      formulas: [
        formula("vvc", "reference_value", "calibration_result", { unit: "g" }),
        formula("media", "mean_indication", "calibration_result", {
          unit: "g",
        }),
        formula("erro", "primary_result", "calibration_result", { unit: "g" }),
        formula("u", "expanded_uncertainty", "calibration_result", {
          unit: "g",
        }),
        formula("u_c", "combined_standard_uncertainty", "uncertainty_budget", {
          unit: "g",
        }),
        formula("veff", "effective_degrees_of_freedom", "uncertainty_budget"),
        {
          ...formula("k", "coverage_factor", "uncertainty_budget"),
          expression: "coverage_factor",
        },
      ],
    },
    standardsSnapshot: [
      {
        id: 1,
        name: text.standard,
        certificateNumber: "LNM-2026-0311",
        calibratedBy: "Laboratório Nacional de Massa",
        calibrationDate: "2026-02-10T00:00:00.000Z",
        nextCalibrationDate: "2028-02-10T00:00:00.000Z",
        uncertainty: 0.0008,
        uncertaintyUnit: "g",
        coverageFactor: 2,
      },
    ],
    data: {
      pontos: [
        { carga_nominal: "200" },
        { carga_nominal: "1000" },
        { carga_nominal: "5000" },
      ],
    },
    results: {
      vvc: ["200.0003", "1000.0011", "5000.004"],
      media: ["200.012", "1000.031", "5000.118"],
      erro: ["0.0117", "0.0299", "0.114"],
      u: [
        "0.00610000745389379189154151202937575990",
        "0.0094000114863281383246705267337921546",
        "0.0301923034225747300843631481507603630",
      ],
      u_c: ["0.00305", "0.0047", "0.0146"],
      veff: ["Infinity", "Infinity", "38.4"],
      k: [
        "2.000002443899603898866069517828118",
        "2.000002443899603898866069517828118",
        "2.067965987847584252353640284298655",
      ],
      __compiledExecution: {
        resultFingerprint: "rfp-7c41",
        coverage: {
          kind: "probability",
          probability: "0.9545",
          degreesOfFreedomRule: "truncated",
        },
        measurementModelResults: [],
      },
    },
  };
}

const CERTIFICATE_TEXT = {
  "pt-BR": {
    customer: {
      name: "Metalúrgica Exemplo do Sul Ltda.",
      taxId: "73.418.209/0001-40",
      address: {
        street: "Av. das Indústrias",
        number: "900",
        city: "Porto Alegre",
        state: "RS",
        cep: "90200-000",
      },
    },
    item: "Balança de precisão",
    method: "Massa — balança não automática",
    standard: "Conjunto de pesos padrão F1",
    signatoryTitle: "Signatária autorizada",
  },
  en: {
    customer: {
      name: "Northfield Instruments Inc.",
      taxId: "EIN 00-0000000",
      address: {
        street: "Harbor Road",
        number: "48",
        city: "Halifax",
        state: "NS",
        cep: "B3H 0A0",
      },
    },
    item: "Precision balance",
    method: "Mass — non-automatic weighing instrument",
    standard: "Reference weight set, class F1",
    signatoryTitle: "Authorized signatory",
  },
  "fr-CA": {
    customer: {
      name: "Instruments Laurentides inc.",
      taxId: "NEQ 0000000000",
      address: {
        street: "rue Sherbrooke Ouest",
        number: "1200",
        city: "Montréal",
        state: "QC",
        cep: "H3A 0A0",
      },
    },
    item: "Balance de précision",
    method: "Masse — instrument de pesage à fonctionnement non automatique",
    standard: "Jeu de masses étalons de classe F1",
    signatoryTitle: "Signataire autorisée",
  },
  es: {
    customer: {
      name: "Metrología Andina S.A.",
      taxId: "RUT 00.000.000-0",
      address: {
        street: "Av. Providencia",
        number: "1550",
        city: "Santiago",
        state: "RM",
        cep: "7500000",
      },
    },
    item: "Balanza de precisión",
    method: "Masa — instrumento de pesaje de funcionamiento no automático",
    standard: "Juego de pesas patrón clase F1",
    signatoryTitle: "Signataria autorizada",
  },
  "es-MX": {
    customer: {
      name: "Metrología del Bajío S.A. de C.V.",
      taxId: "RFC XAXX010101000",
      address: {
        street: "Av. Constituyentes",
        number: "1500",
        city: "Querétaro",
        state: "QRO",
        cep: "76000",
      },
    },
    item: "Balanza de precisión",
    method: "Masa — instrumento de pesaje de funcionamiento no automático",
    standard: "Juego de pesas patrón clase F1",
    signatoryTitle: "Signataria autorizada",
  },
  de: {
    customer: {
      name: "Präzisionswerk Schwaben GmbH",
      taxId: "USt-IdNr. DE000000000",
      address: {
        street: "Industriestraße",
        number: "12",
        city: "Stuttgart",
        state: "BW",
        cep: "70565",
      },
    },
    item: "Präzisionswaage",
    method: "Masse — nichtselbsttätige Waage",
    standard: "Gewichtssatz, Klasse F1",
    signatoryTitle: "Zeichnungsberechtigte Person",
  },
  "de+en": {
    customer: {
      name: "Präzisionswerk Schwaben GmbH",
      taxId: "USt-IdNr. DE000000000",
      address: {
        street: "Industriestraße",
        number: "12",
        city: "Stuttgart",
        state: "BW",
        cep: "70565",
      },
    },
    item: "Präzisionswaage / Precision balance",
    method: "Masse — NSW / Mass — NAWI",
    standard: "Gewichtssatz F1 / Weight set, class F1",
    signatoryTitle: "Zeichnungsberechtigte Person / Authorized signatory",
  },
  "fr-FR": {
    customer: {
      name: "Instruments de Mesure du Rhône SAS",
      taxId: "TVA FR00000000000",
      address: {
        street: "rue de la République",
        number: "24",
        city: "Lyon",
        state: null,
        cep: "69002",
      },
    },
    item: "Balance de précision",
    method: "Masse — instrument de pesage à fonctionnement non automatique",
    standard: "Jeu de masses étalons de classe F1",
    signatoryTitle: "Signataire autorisée",
  },
  "fr-FR+en": {
    customer: {
      name: "Instruments de Mesure du Rhône SAS",
      taxId: "TVA FR00000000000",
      address: {
        street: "rue de la République",
        number: "24",
        city: "Lyon",
        state: null,
        cep: "69002",
      },
    },
    item: "Balance de précision / Precision balance",
    method: "Masse — IPFNA / Mass — NAWI",
    standard: "Jeu de masses étalons F1 / Weight set, class F1",
    signatoryTitle: "Signataire autorisée / Authorized signatory",
  },
  "fr-CA+en": {
    customer: {
      name: "Instruments Laurentides inc.",
      taxId: "NEQ 0000000000",
      address: {
        street: "rue Sherbrooke Ouest",
        number: "1200",
        city: "Montréal",
        state: "QC",
        cep: "H3A 0A0",
      },
    },
    item: "Balance de précision / Precision balance",
    method: "Masse — IPFNA / Mass — NAWI",
    standard: "Jeu de masses étalons F1 / Weight set, class F1",
    signatoryTitle: "Signataire autorisée / Authorized signatory",
  },
  it: {
    customer: {
      name: "Officine Meccaniche Brianza S.r.l.",
      taxId: "P.IVA IT00000000000",
      address: {
        street: "Via dell’Industria",
        number: "18",
        city: "Monza",
        state: "MB",
        cep: "20900",
      },
    },
    item: "Bilancia di precisione",
    method: "Massa — strumento per pesare a funzionamento non automatico",
    standard: "Serie di masse campione di classe F1",
    signatoryTitle: "Firmataria autorizzata",
  },
  "it+en": {
    customer: {
      name: "Officine Meccaniche Brianza S.r.l.",
      taxId: "P.IVA IT00000000000",
      address: {
        street: "Via dell’Industria",
        number: "18",
        city: "Monza",
        state: "MB",
        cep: "20900",
      },
    },
    item: "Bilancia di precisione / Precision balance",
    method: "Massa — NAWI / Mass — NAWI",
    standard: "Serie di masse campione F1 / Weight set, class F1",
    signatoryTitle: "Firmataria autorizzata / Authorized signatory",
  },
  nl: {
    customer: {
      name: "Precisietechniek Twente B.V.",
      taxId: "btw NL000000000B01",
      address: {
        street: "Industrieweg",
        number: "22",
        city: "Enschede",
        state: null,
        cep: "7521 AB",
      },
    },
    item: "Precisieweegschaal",
    method: "Massa — niet-automatisch weegwerktuig",
    standard: "Gewichtenset, klasse F1",
    signatoryTitle: "Gemachtigd ondertekenaar",
  },
  "nl+en": {
    customer: {
      name: "Precisietechniek Twente B.V.",
      taxId: "btw NL000000000B01",
      address: {
        street: "Industrieweg",
        number: "22",
        city: "Enschede",
        state: null,
        cep: "7521 AB",
      },
    },
    item: "Precisieweegschaal / Precision balance",
    method: "Massa — NAW / Mass — NAWI",
    standard: "Gewichtenset F1 / Weight set, class F1",
    signatoryTitle: "Gemachtigd ondertekenaar / Authorized signatory",
  },
  pl: {
    customer: {
      name: "Zakłady Pomiarowe Wielkopolska Sp. z o.o.",
      taxId: "NIP PL0000000000",
      address: {
        street: "ul. Przemysłowa",
        number: "14",
        city: "Poznań",
        state: null,
        cep: "61-001",
      },
    },
    item: "Waga precyzyjna",
    method: "Masa — waga nieautomatyczna",
    standard: "Komplet odważników wzorcowych klasy F1",
    signatoryTitle: "Osoba upoważniona do podpisu",
  },
  "pl+en": {
    customer: {
      name: "Zakłady Pomiarowe Wielkopolska Sp. z o.o.",
      taxId: "NIP PL0000000000",
      address: {
        street: "ul. Przemysłowa",
        number: "14",
        city: "Poznań",
        state: null,
        cep: "61-001",
      },
    },
    item: "Waga precyzyjna / Precision balance",
    method: "Masa — WWN / Mass — NAWI",
    standard: "Komplet odważników F1 / Weight set, class F1",
    signatoryTitle: "Osoba upoważniona do podpisu / Authorized signatory",
  },
  "pt-PT": {
    customer: {
      name: "Metalomecânica do Ave, Lda.",
      taxId: "NIF PT000000000",
      address: {
        street: "Rua da Indústria",
        number: "120",
        city: "Guimarães",
        state: null,
        cep: "4800-001",
      },
    },
    item: "Balança de precisão",
    method: "Massa — instrumento de pesagem de funcionamento não automático",
    standard: "Conjunto de massas-padrão da classe F1",
    signatoryTitle: "Signatária autorizada",
  },
  "pt-PT+en": {
    customer: {
      name: "Metalomecânica do Ave, Lda.",
      taxId: "NIF PT000000000",
      address: {
        street: "Rua da Indústria",
        number: "120",
        city: "Guimarães",
        state: null,
        cep: "4800-001",
      },
    },
    item: "Balança de precisão / Precision balance",
    method: "Massa — IPFNA / Mass — NAWI",
    standard: "Massas-padrão F1 / Weight set, class F1",
    signatoryTitle: "Signatária autorizada / Authorized signatory",
  },
};

async function captureCertificates() {
  const { buildCheckedCertificateLayoutData } = await tsImport(
    "../../../packages/jobs-core/src/certificate/layout-data.ts",
    import.meta.url,
  );
  const { loadMathEngine } = await tsImport(
    "../../../packages/math-engine/src/index.ts",
    import.meta.url,
  );
  const { engineCoverageFactorOf } = await tsImport(
    "../../../packages/method-definition/src/engine.ts",
    import.meta.url,
  );
  const coverageFactorOf = engineCoverageFactorOf(await loadMathEngine());
  const documents = await tsImport(
    "../../../packages/documents/src/index.ts",
    import.meta.url,
  );
  const { formatAccreditationNumber } = await tsImport(
    "../../../packages/shared/src/accreditation.ts",
    import.meta.url,
  );
  const React = jobsCoreRequire("react");
  globalThis.React = React;
  const { renderToString } = jobsCoreRequire("react-dom/server");
  const QRCode = jobsCoreRequire("qrcode");
  const qr = await QRCode.toDataURL(VERIFICATION_URL, {
    margin: 0,
    width: 240,
  });
  const work = await mkdtemp(join(tmpdir(), "certificate-language-"));

  for (const language of Object.keys(CERTIFICATE_TEXT)) {
    if (ONLY && !ONLY.has(language)) continue;
    const layout = buildCheckedCertificateLayoutData(
      certificateJob(CERTIFICATE_TEXT[language]),
      coverageFactorOf,
      {
        contentRules: "current",
        firstIssuance: true,
        accredited: true,
        language,
        qrCodeDataUrl: qr,
        verificationUrl: VERIFICATION_URL,
      },
    );
    if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
    const html = renderToString(
      React.createElement(documents.CalibrationCertificateHtml, {
        data: layout.data,
      }),
    );
    const form = new FormData();
    form.append(
      "files",
      new Blob([`<!DOCTYPE html>${html}`], { type: "text/html" }),
      "index.html",
    );
    form.append(
      "files",
      new Blob(
        [
          documents.certificateHeaderHtml({
            certificateNumber: layout.data.certificateNumber,
            accreditationNumberText: formatAccreditationNumber(
              layout.data.lab.accreditationNumber,
            ),
            language,
          }),
        ],
        { type: "text/html" },
      ),
      "header.html",
    );
    form.append(
      "files",
      new Blob([documents.certificateFooterHtml(language)], {
        type: "text/html",
      }),
      "footer.html",
    );
    form.set("preferCssPageSize", "true");
    form.set("printBackground", "true");
    let pdf = null;
    for (let attempt = 0; attempt < 5 && !pdf; attempt += 1) {
      const response = await fetch(
        `${args.gotenberg}/forms/chromium/convert/html`,
        { method: "POST", body: form },
      );
      if (response.ok) pdf = Buffer.from(await response.arrayBuffer());
      else await sleep(2000);
    }
    if (!pdf) throw new Error(`Gotenberg refused the ${language} certificate`);
    const pdfPath = join(work, `certificate-${language}.pdf`);
    await writeFile(pdfPath, pdf);

    const DPI = 200;
    const base = `${OUT}certificate-${language.replace("+", "-")}`;
    const resultsEnd = await sectionTop(pdfPath, 1, "8.");
    if (resultsEnd !== null) {
      await writeFile(
        `${base}.webp`,
        await pagePicture(pdfPath, 1, resultsEnd, DPI, work),
      );
      console.log(`  ${base}.webp`);
      continue;
    }
    if ((await sectionTop(pdfPath, 1, "7.")) !== null) {
      await writeFile(
        `${base}.webp`,
        await pagePicture(pdfPath, 1, null, DPI, work),
      );
      console.log(`  ${base}.webp`);
      continue;
    }
    const onPage2 = await sectionTop(pdfPath, 2, "8.");
    if (onPage2 === null) {
      throw new Error(`${language}: the results did not end on page 1 or 2`);
    }
    await writeFile(
      `${base}.webp`,
      await pagePicture(pdfPath, 1, null, DPI, work),
    );
    await writeFile(
      `${base}-page-2.webp`,
      await pagePicture(pdfPath, 2, onPage2, DPI, work),
    );
    console.log(`  ${base}.webp + ${base}-page-2.webp`);
  }
}

async function sectionTop(pdfPath, page, marker) {
  const bbox = await run("pdftotext", [
    "-f",
    String(page),
    "-l",
    String(page),
    "-bbox",
    pdfPath,
    "-",
  ]);
  const match = [
    ...bbox.stdout.matchAll(
      /<word xMin="[\d.]+" yMin="([\d.]+)" xMax="[\d.]+" yMax="[\d.]+">([^<]*)<\/word>/g,
    ),
  ].find((word) => word[2] === marker);
  return match ? Number(match[1]) : null;
}

async function pagePicture(pdfPath, page, cutAt, dpi, work) {
  const prefix = join(work, `page-${page}-${Date.now()}`);
  await run("pdftoppm", [
    "-f",
    String(page),
    "-l",
    String(page),
    "-r",
    String(dpi),
    "-png",
    "-singlefile",
    pdfPath,
    prefix,
  ]);
  const png = await readFile(`${prefix}.png`);
  if (cutAt === null) return webp(png);
  const meta = await sharp(png).metadata();
  const bottom = Math.min(meta.height, Math.round(((cutAt - 4) * dpi) / 72));
  return webp(
    await sharp(png)
      .extract({ left: 0, top: 0, width: meta.width, height: bottom })
      .png()
      .toBuffer(),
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

async function guard(context, patches = []) {
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.pathname.startsWith("/api/")) {
      const patch = patches.find(([pattern]) => pattern.test(url.pathname));
      if (patch) {
        const response = await route.fetch();
        const body = patch[2].parse(patch[1](await response.json()));
        return route.fulfill({ response, json: body });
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

async function newContext(browser, { locale, storageState, patches }) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  await guard(context, patches);
  context.setDefaultNavigationTimeout(180_000);
  context.setDefaultTimeout(60_000);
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

async function screenShots() {
  const contracts = await tsImport(
    "../../../packages/contracts/src/index.ts",
    import.meta.url,
  );
  const publicAccess = await tsImport(
    "../../../packages/contracts/src/public-access.ts",
    import.meta.url,
  );
  const E = contracts.ENDPOINT_GROUPS;
  if (!args.job || !args.token || !args.customer) {
    throw new Error("--job, --token and --customer name the records to show");
  }

  const SETTINGS = [
    /^\/api\/certificate-language$/,
    () => ({ language: "fr-CA" }),
    E.certificateLanguage.get.response,
  ];
  const CUSTOMER = [
    /^\/api\/customers\/[^/]+$/,
    (body) => ({ ...body, certificateLanguage: "fr-CA" }),
    E.customers.get.response,
  ];
  const JOB = [
    /^\/api\/jobs\/[^/]+$/,
    (body) => ({
      ...body,
      certificateLanguage: { language: "en", source: "frozen" },
    }),
    E.jobs.get.response,
  ];
  const VERIFY = [
    /^\/api\/verify\/[^/]+$/,
    (body) => ({ ...body, certificateLanguage: "en" }),
    publicAccess.verificationResponseSchema,
  ];

  const shots = [
    {
      name: "certificate-language-settings",
      url: `${args.web}/dashboard/settings/certificate-language`,
      patches: [SETTINGS],
      region: async (page) => {
        const form = page.locator("main form").first();
        await form
          .getByText(/1\s013,3/)
          .first()
          .waitFor();
        return union(page.locator("main h1").first(), form);
      },
    },
    {
      name: "certificate-language-customer",
      url: `${args.web}/dashboard/clients/${args.customer}/info`,
      patches: [CUSTOMER],
      region: async (page) => {
        const trigger = page.locator("#certificateLanguage");
        await trigger.waitFor();
        const section = trigger.locator(
          "xpath=ancestor::*[@data-slot='form-section'][1]",
        );
        await section.scrollIntoViewIfNeeded();
        return section;
      },
    },
    {
      name: "certificate-language-record",
      url: `${args.web}/dashboard/certificates/${encodeURIComponent(args.job)}`,
      patches: [JOB],
      region: async (page) => {
        const list = page
          .locator("[data-slot='properties-list']")
          .filter({ hasText: "English" })
          .first();
        await list.waitFor();
        return list;
      },
    },
    {
      name: "certificate-language-amendment",
      url: `${args.web}/dashboard/certificates/${encodeURIComponent(args.job)}`,
      patches: [JOB],
      region: async (page, locale) => {
        await page
          .getByRole("button", {
            name: /^(Ações do certificado|Certificate actions)$/,
          })
          .click();
        await page
          .getByRole("option", {
            name: /^(Retificar certificado|Amend certificate)$/,
          })
          .click();
        const dialog = page.getByRole("dialog").first();
        await dialog.locator("#amendment-language").waitFor();
        await dialog
          .locator("#amendment-reason")
          .fill(
            locale === "en"
              ? "The instrument's serial number was typed wrong."
              : "O número de série do instrumento foi digitado errado.",
          );
        await dialog.getByRole("heading").first().click();
        await page.waitForTimeout(400);
        return dialog;
      },
      pad: 0,
    },
    {
      name: "certificate-language-verification",
      url: `${args.portal}/v/${args.token}`,
      patches: [VERIFY],
      region: async (page) => {
        const section = page
          .locator("section[aria-labelledby='identification-title']")
          .first();
        await section.getByText("English").first().waitFor();
        await page.waitForLoadState("networkidle");
        const verdict = page
          .locator("h1")
          .first()
          .locator("xpath=ancestor::*[contains(@class,'rounded')][1]");
        return union(verdict, section.locator("xpath=.."));
      },
    },
  ];

  const { chromium } = webRequire("@playwright/test");
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM ?? "/usr/bin/chromium",
  });
  try {
    const storageState = await labSession(browser);
    for (const locale of LOCALES) {
      console.log(locale);
      for (const shot of shots) {
        if (ONLY && !ONLY.has(shot.name.replace("certificate-language-", ""))) {
          continue;
        }
        const context = await newContext(browser, {
          locale,
          storageState,
          patches: shot.patches,
        });
        const page = await context.newPage();
        await page.goto(shot.url, { waitUntil: "networkidle" });
        const region = await shot.region(page, locale).catch(async (error) => {
          const path = join(tmpdir(), `capture-${shot.name}.png`);
          await page.screenshot({ path });
          console.error(`  ${shot.name} failed; the page is in ${path}`);
          throw error;
        });
        await region.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        const rect = await region.boundingBox();
        if (!rect) throw new Error(`${shot.name}: no region`);
        const pad = shot.pad ?? 16;
        const scrollY = await page.evaluate(() => window.scrollY);
        const clip = {
          x: Math.max(0, rect.x - pad),
          y: Math.max(0, rect.y + scrollY - pad),
          width: Math.min(
            WIDTH - Math.max(0, rect.x - pad),
            rect.width + pad * 2,
          ),
          height: rect.height + pad * 2,
        };
        const png = await page.screenshot({ clip, fullPage: true });
        const suffix = locale === "en" ? ".en" : "";
        const file = `${OUT}${shot.name}${suffix}.webp`;
        await writeFile(file, await webp(png));
        console.log(`  ${file}`);
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

await mkdir(OUT, { recursive: true });
if (PARTS.includes("certificates")) await captureCertificates();
if (PARTS.includes("screens")) await screenShots();
