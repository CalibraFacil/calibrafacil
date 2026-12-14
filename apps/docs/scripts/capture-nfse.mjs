/* oxlint-disable no-await-in-loop */
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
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
    "portal-email": {
      type: "string",
      default: "qualidade@coxilhabranca.example",
    },
    mailpit: { type: "string", default: "http://localhost:8025" },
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
  : here("../content/docs/financeiro/");
const ONLY = args.only ? new Set(args.only.split(",")) : null;

const LAB_EMAIL = "admin@laboratorio.test";
const WIDTH = 1440;
const HEIGHT = 1000;
const SCALE = 2;
const CLOCK = new Date("2026-12-12T15:00:00-03:00");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const contracts = await tsImport(
  "../../../packages/contracts/src/endpoints/nfse.ts",
  import.meta.url,
);
const finance = await tsImport(
  "../../../packages/contracts/src/endpoints/finance.ts",
  import.meta.url,
);
const portalContracts = await tsImport(
  "../../../packages/contracts/src/endpoints/portal-engagement.ts",
  import.meta.url,
);
const cnpj = await tsImport(
  "../../../packages/shared/src/cnpj.ts",
  import.meta.url,
);

const at = (iso) => new Date(iso).toISOString();
const ORG_ID = "org-demo";
const withCheckDigits = (base) => base + cnpj.computeCnpjCheckDigits(base);
const LAB_CNPJ = withCheckDigits("482917360001");
const CUSTOMER_CNPJ = withCheckDigits("305518420001");
const LAB = "Laboratório Exemplo de Calibração Ltda";
const CUSTOMER = "Usinagem Vale do Sinos Ltda";
const UNIT = { unitId: 1, unitName: "Matriz" };

const SETTINGS = {
  unit: UNIT,
  emitter: {
    source: "organization",
    cnpj: LAB_CNPJ,
    legalName: LAB,
    city: "Novo Hamburgo",
    state: "RS",
  },
  profile: {
    municipalRegistration: "48291",
    municipalityCode: "4313409",
    simplesOption: "me_epp",
    simplesTaxRegime: "all_inside_simples",
    ibsCbsSimplesRegime: "inside_simples",
    specialTaxRegime: "none",
    signingCertificateId: 3,
    environment: "restricted_production",
    productionEnabledAt: null,
    dpsSeries: 1,
    nextDpsNumber: 42,
    approximateTaxBps: 600,
    fallbackServiceId: 11,
    updatedAt: at("2026-12-09T10:12:00-03:00"),
  },
  certificates: [
    {
      id: 3,
      name: "e-CNPJ A1 do laboratório",
      subjectCn: `${LAB.toUpperCase()}:${LAB_CNPJ}`,
      subjectCpfCnpj: LAB_CNPJ,
      validUntil: at("2027-08-14T23:59:59-03:00"),
      eligible: true,
      refusalCode: null,
      refusalMessage: null,
    },
    {
      id: 4,
      name: "e-CPF do signatário",
      subjectCn: "MARINA ALVES DUARTE:52998224725",
      subjectCpfCnpj: "52998224725",
      validUntil: at("2027-03-02T23:59:59-03:00"),
      eligible: false,
      refusalCode: "certificate_is_ecpf",
      refusalMessage:
        "Este é um e-CPF, o certificado de uma pessoa. A NFS-e do laboratório é emitida com o e-CNPJ da empresa.",
    },
  ],
  blockers: [],
};

const fiscalCode = (nationalTaxCode, lc116Item, extra = {}) => ({
  nationalTaxCode,
  lc116Item,
  municipalTaxCode: null,
  nbsCode: null,
  issRateBps: null,
  issRetention: "not_retained",
  simplesActivityCode: null,
  ibsCbsOperationAtLab: null,
  ibsCbsOperationOnSite: null,
  ibsCbsCst: null,
  ibsCbsClassCode: null,
  updatedAt: at("2026-12-09T10:20:00-03:00"),
  ...extra,
});

const IBSCBS_CODES = {
  nbsCode: "120018200",
  simplesActivityCode: "07",
  ibsCbsOperationAtLab: "050101",
  ibsCbsOperationOnSite: "050102",
  ibsCbsCst: "000",
  ibsCbsClassCode: "000001",
};

const SERVICE_CODES = {
  unit: UNIT,
  data: [
    {
      serviceId: 11,
      serviceName: "Calibração de manômetro analógico",
      isActive: true,
      code: fiscalCode("140101", "14.01", IBSCBS_CODES),
    },
    {
      serviceId: 12,
      serviceName: "Calibração de paquímetro digital",
      isActive: true,
      code: fiscalCode("140101", "14.01", { nbsCode: "120012000" }),
    },
    {
      serviceId: 13,
      serviceName: "Calibração de balança analítica",
      isActive: true,
      code: fiscalCode("140101", "14.01", {
        issRetention: "retained_by_customer",
        issRateBps: 200,
      }),
    },
    {
      serviceId: 14,
      serviceName: "Ajuste e manutenção de balança",
      isActive: true,
      code: null,
    },
  ],
};

const DOCUMENT_ID = 57;
const DOCUMENT = {
  data: {
    id: DOCUMENT_ID,
    publicId: "c7a1e2b4-5f60-4d8e-9a3b-1e2f3a4b5c6d",
    organizationId: ORG_ID,
    customerId: 31,
    customerName: CUSTOMER,
    unitId: 1,
    unitName: "Matriz",
    agreementId: null,
    documentNumber: "FAT-2026-0057",
    status: "ISSUED",
    issueDate: at("2026-12-10T00:00:00Z"),
    dueDate: at("2027-01-09T00:00:00Z"),
    currency: "BRL",
    subtotalCents: 186_000,
    discountCents: 0,
    totalCents: 186_000,
    notes: null,
    exportStatus: "NOT_EXPORTED",
    exportedAt: null,
    createdAt: at("2026-12-10T11:02:00-03:00"),
    updatedAt: at("2026-12-10T11:05:00-03:00"),
    voidReason: null,
    items: [
      ["CAL-2026-0141", "Calibração de manômetro analógico", 2, 42_000],
      ["CAL-2026-0142", "Calibração de paquímetro digital", 3, 34_000],
    ].map(([job, description, quantity, unit], index) => ({
      id: 400 + index,
      documentId: DOCUMENT_ID,
      jobId: 141 + index,
      jobDisplayId: job,
      jobCommercialSnapshotId: null,
      snapshotServiceName: description,
      snapshotPriceCents: unit,
      description,
      quantity,
      unitPriceCents: unit,
      totalCents: quantity * unit,
      sortOrder: index,
    })),
    installments: [1, 2].map((number) => ({
      id: 810 + number,
      documentId: DOCUMENT_ID,
      installmentNumber: number,
      status: "OPEN",
      dueDate: at(`2027-0${number}-09T00:00:00Z`),
      amountCents: 93_000,
      currency: "BRL",
      paidAt: null,
      paymentMethod: null,
      paymentReference: null,
    })),
    receipts: [],
    audit: [],
  },
};

const SERVICE_DESCRIPTION =
  "2 x Calibração de manômetro analógico; 3 x Calibração de paquímetro digital; Ref. documento FAT-2026-0057";

const DRAFT = {
  environment: "restricted_production",
  competenceDate: "2026-12-10",
  servicePlace: "provider",
  provider: {
    cnpj: LAB_CNPJ,
    legalName: LAB,
    municipalityCode: "4313409",
    municipalityName: "Novo Hamburgo/RS",
    municipalRegistration: "48291",
    simplesOption: "me_epp",
    simplesTaxRegime: "all_inside_simples",
    ibsCbsSimplesRegime: "inside_simples",
    specialTaxRegime: "none",
    phone: null,
    email: null,
  },
  customer: {
    taxId: CUSTOMER_CNPJ,
    name: CUSTOMER,
    address: {
      municipalityCode: "4318705",
      municipalityName: "São Leopoldo/RS",
      cep: "93010-000",
      street: "Rua Independência",
      number: "1840",
      complement: null,
      neighbourhood: "Centro",
    },
    email: null,
  },
  service: {
    placeMunicipalityCode: "4313409",
    placeMunicipalityName: "Novo Hamburgo/RS",
    nationalTaxCode: "140101",
    municipalTaxCode: null,
    nbsCode: null,
    simplesActivityCode: "07",
    description: SERVICE_DESCRIPTION,
  },
  amounts: { serviceCents: 186_000, unconditionalDiscountCents: 0 },
  iss: { retention: "not_retained", rateBps: null },
  approximateTaxBps: 600,
  ibsCbs: null,
};

const ON_TOP_DRAFT = {
  ...DRAFT,
  competenceDate: "2027-01-04",
  provider: { ...DRAFT.provider, ibsCbsSimplesRegime: "outside_simples" },
  service: { ...DRAFT.service, nbsCode: "120018200" },
  ibsCbs: { operationCode: "050101", cst: "000", classCode: "000001" },
};

function note(overrides) {
  return {
    id: 21,
    publicId: "0d4c9a7e-3b18-4c55-8f0a-6b2e91d7c340",
    billingDocumentId: DOCUMENT_ID,
    source: "issued",
    status: "DRAFT",
    environment: "restricted_production",
    accessKey: null,
    nfseNumber: null,
    dpsSeries: null,
    dpsNumber: null,
    issuedAt: null,
    competenceDate: at("2026-12-10T00:00:00Z"),
    nationalTaxCode: "140101",
    description: SERVICE_DESCRIPTION,
    serviceAmountCents: 186_000,
    netAmountCents: 186_000,
    customerTaxId: CUSTOMER_CNPJ,
    customerName: CUSTOMER,
    hasXml: false,
    hasPdf: false,
    verifiedAt: null,
    signatureVerified: false,
    rejections: [],
    cancelReason: null,
    canceledAt: null,
    consultUrl: null,
    lines: [
      { billingDocumentItemId: 400, amountCents: 84_000 },
      { billingDocumentItemId: 401, amountCents: 102_000 },
    ],
    draft: DRAFT,
    sendAttempts: 0,
    lastError: null,
    heldNoteAccessKey: null,
    createdAt: at("2026-12-12T14:40:00-03:00"),
    ...overrides,
  };
}

const ACCESS_KEY = `431340922${LAB_CNPJ}0000000000041261200001K7Q24`;

const AUTHORIZED = note({
  status: "AUTHORIZED",
  environment: "production",
  accessKey: ACCESS_KEY,
  nfseNumber: "41",
  dpsSeries: 1,
  dpsNumber: 41,
  issuedAt: at("2026-12-12T14:42:10-03:00"),
  hasXml: true,
  hasPdf: true,
  verifiedAt: at("2026-12-12T14:42:10-03:00"),
  consultUrl: `https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=${ACCESS_KEY}`,
  draft: null,
  sendAttempts: 1,
});

const LINKED = note({
  id: 22,
  publicId: "5a1f0c3e-7d92-4b61-a2c8-9e4f6b1d0a37",
  source: "linked",
  status: "AUTHORIZED",
  environment: null,
  accessKey: ACCESS_KEY,
  nfseNumber: "41",
  dpsSeries: 1,
  hasXml: false,
  hasPdf: false,
  lines: [],
  draft: null,
});

const REJECTED = note({
  id: 24,
  publicId: "3b7d5e10-8c42-4a9f-9d61-7f0e2a4c8b15",
  status: "REJECTED",
  environment: "production",
  dpsSeries: 1,
  dpsNumber: 40,
  draft: null,
  sendAttempts: 1,
  rejections: [
    {
      code: "E0312",
      message:
        "O código de tributação nacional informado não está administrado pelo município de incidência na competência da DPS.",
    },
  ],
});

const FOREIGN_KEY = `431340922${LAB_CNPJ}0000000000038261100001M4T91`;

const HELD = note({
  id: 23,
  publicId: "9c2e7a51-4f0d-4d3b-b6a1-2e8f5c7d1b90",
  status: "SENT",
  environment: "production",
  dpsSeries: 1,
  dpsNumber: 42,
  draft: null,
  sendAttempts: 2,
  lastError: `A série 1 e o número 42 desta declaração já pertencem a outra NFS-e deste CNPJ no sistema nacional (chave ${FOREIGN_KEY}), emitida por outro sistema: ela não confere com esta declaração (customer, amount, issued_at). Esta nota NÃO foi emitida e nada foi alterado. Em Configurações → NFS-e, escolha uma série usada só por este sistema; depois, o proprietário ou um administrador pode encerrar este registro para liberar as linhas.`,
  heldNoteAccessKey: FOREIGN_KEY,
});

const PORTAL_NOTES = {
  data: [
    {
      publicId: AUTHORIZED.publicId,
      nfseNumber: "41",
      accessKey: ACCESS_KEY,
      issuedAt: AUTHORIZED.issuedAt,
      serviceAmountCents: 186_000,
      xmlUrl: "https://storage.example/nfse-41.xml",
      pdfUrl: "https://storage.example/danfse-41.pdf",
      consultUrl: AUTHORIZED.consultUrl,
    },
  ],
};

const DANFSE_XML = [
  `<?xml version="1.0" encoding="UTF-8"?><NFSe xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02"><infNFSe Id="NFS${ACCESS_KEY}">`,
  "<xLocEmi>Novo Hamburgo</xLocEmi><xLocPrestacao>Novo Hamburgo</xLocPrestacao><nNFSe>41</nNFSe><cLocIncid>4313409</cLocIncid><xLocIncid>Novo Hamburgo</xLocIncid>",
  "<xTribNac>Lubrificação, limpeza, lustração, revisão, carga e recarga, conserto, restauração, blindagem, manutenção e conservação de máquinas, veículos, aparelhos, equipamentos, motores, elevadores ou de qualquer objeto.</xTribNac>",
  "<verAplic>SefinNac_1.6.0</verAplic><ambGer>2</ambGer><tpEmis>1</tpEmis><procEmi>1</procEmi><cStat>100</cStat><dhProc>2026-12-12T14:42:10-03:00</dhProc><nDFSe>784512</nDFSe>",
  `<emit><CNPJ>${LAB_CNPJ}</CNPJ><IM>48291</IM><xNome>${LAB.toUpperCase()}</xNome><enderNac><xLgr>Rua dos Metrologistas</xLgr><nro>120</nro><xBairro>Centro</xBairro><cMun>4313409</cMun><UF>RS</UF><CEP>93510000</CEP></enderNac></emit>`,
  "<valores><vLiq>1860.00</vLiq></valores>",
  `<DPS versao="1.02"><infDPS Id="DPS43134092${LAB_CNPJ}00001000000000000041"><tpAmb>1</tpAmb><dhEmi>2026-12-12T14:42:00-03:00</dhEmi><verAplic>CalibraFacil-1</verAplic><serie>1</serie><nDPS>41</nDPS><dCompet>2026-12-10</dCompet><tpEmit>1</tpEmit><finNFSe>0</finNFSe><cLocEmi>4313409</cLocEmi>`,
  `<prest><CNPJ>${LAB_CNPJ}</CNPJ><IM>48291</IM><regTrib><opSimpNac>3</opSimpNac><regApTribSN>1</regApTribSN><regEspTrib>0</regEspTrib></regTrib></prest>`,
  `<toma><CNPJ>${CUSTOMER_CNPJ}</CNPJ><xNome>${CUSTOMER.toUpperCase()}</xNome><end><endNac><cMun>4318705</cMun><CEP>93010000</CEP></endNac><xLgr>Rua Independência</xLgr><nro>1840</nro><xBairro>Centro</xBairro></end></toma>`,
  `<indDest>0</indDest><serv><locPrest><cLocPrestacao>4313409</cLocPrestacao></locPrest><cServ><cTribNac>140101</cTribNac><xDescServ>${SERVICE_DESCRIPTION}</xDescServ></cServ></serv>`,
  "<valores><vServPrest><vServ>1860.00</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun><totTrib><pTotTribSN>6.00</pTotTribSN></totTrib></trib></valores>",
  "</infDPS></DPS></infNFSe></NFSe>",
].join("");

const IBSCBS_CHECK = {
  requiredFrom: "2027-01-01",
  gapsAtLab: [],
  gapsOnSite: [],
  addsToTotal: false,
};

const responses = {
  settings: contracts.nfseEndpoints.getSettings.response.parse(SETTINGS),
  serviceCodes:
    contracts.nfseEndpoints.listServiceCodes.response.parse(SERVICE_CODES),
  document: finance.financeEndpoints.getDocument.response.parse(DOCUMENT),
  notes: (rows) =>
    contracts.nfseEndpoints.listDocuments.response.parse({ data: rows }),
  portalNotes:
    portalContracts.portalServiceOrderEndpoints.nfse.response.parse(
      PORTAL_NOTES,
    ),
  issueCheck: contracts.nfseEndpoints.checkIssue.response.parse({
    canIssue: true,
    environment: "restricted_production",
    noteCount: 1,
    blockers: [],
    ibsCbs: IBSCBS_CHECK,
  }),
  linesHeld: contracts.nfseEndpoints.checkIssue.response.parse({
    canIssue: false,
    environment: "production",
    noteCount: 0,
    ibsCbs: IBSCBS_CHECK,
    blockers: [
      {
        code: "nothing_to_invoice",
        message:
          "Todas as linhas deste documento já têm NFS-e (em rascunho, enviada ou autorizada).",
      },
    ],
  }),
  pending: contracts.nfseEndpoints.checkIssue.response.parse({
    canIssue: false,
    environment: "restricted_production",
    noteCount: 0,
    ibsCbs: IBSCBS_CHECK,
    blockers: [
      {
        code: "certificate_missing",
        message:
          "Nenhum certificado foi escolhido para assinar e transmitir a NFS-e.",
      },
      {
        code: "lines_without_codes",
        message:
          "Há linhas sem códigos fiscais: o serviço delas não tem código de tributação nacional cadastrado e a unidade não definiu um serviço padrão. O sistema não escolhe um código fiscal: peça os códigos ao contador e cadastre-os em Configurações → NFS-e.",
      },
      {
        code: "customer_tax_id_invalid",
        message:
          "O CNPJ ou CPF do cliente é inválido. Corrija o cadastro do cliente.",
      },
    ],
  }),
};
const ON_TOP_NOTE = note({
  competenceDate: at("2027-01-04T00:00:00Z"),
  draft: ON_TOP_DRAFT,
});
for (const rows of [
  [],
  [note({})],
  [ON_TOP_NOTE],
  [AUTHORIZED],
  [LINKED],
  [REJECTED],
]) {
  responses.notes(rows);
}
const danfseDir = await mkdtemp(join(tmpdir(), "capture-nfse-"));
await writeFile(join(danfseDir, "note.xml"), DANFSE_XML);
const danfseHtml = execFileSync(
  "bun",
  [
    "-e",
    'import { readFileSync } from "node:fs"; import { buildDanfseHtml } from "./src/nfse-danfse.ts"; const html = await buildDanfseHtml({ nfseXml: readFileSync(process.argv[1], "utf8"), state: "authorized" }); process.stdout.write(html ?? "");',
    join(danfseDir, "note.xml"),
  ],
  {
    cwd: here("../../../packages/jobs-core"),
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  },
);
if (!danfseHtml) throw new Error("the DANFSe fixture is not an NFS-e");
console.log("fixtures match the contracts");

async function waitForMail(to, since) {
  for (let attempt = 0; attempt < 240; attempt += 1) {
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
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/")) {
      const fixture = fixtures.find(
        ([pattern, , method = "GET"]) =>
          method === request.method() && pattern.test(url.pathname),
      );
      if (fixture) {
        return route.fulfill({
          json: typeof fixture[1] === "function" ? fixture[1]() : fixture[1],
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

async function newContext(
  browser,
  { locale, storageState, fixtures, height = HEIGHT },
) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
    locale: locale === "en" ? "en-US" : "pt-BR",
    timezoneId: "America/Sao_Paulo",
    reducedMotion: "reduce",
    storageState,
  });
  context.setDefaultNavigationTimeout(180_000);
  context.setDefaultTimeout(90_000);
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
  await page.waitForURL(/\/dashboard/, { timeout: 180_000 });
  const state = await context.storageState();
  await context.close();
  return state;
}

async function portalSession(browser) {
  const context = await newContext(browser, { locale: "pt-BR" });
  const page = await context.newPage();
  await page.goto(`${args.portal}/sign-in`, { waitUntil: "networkidle" });
  const since = new Date(Date.now() - 1000);
  const email = args["portal-email"];
  await page.locator("#email").fill(email);
  await page.locator("#email").press("Enter");
  const mail = await waitForMail(email, since);
  const link = mail.Text.match(/https?:\/\/\S*magic-link\S*/)?.[0];
  if (!link) throw new Error("no magic link in the portal sign-in e-mail");
  await page.goto(link, { waitUntil: "networkidle" });
  await page
    .getByRole("button", { name: /^(Entrar no portal|Enter the portal)/ })
    .last()
    .click();
  await page.waitForURL((url) => !url.pathname.startsWith("/magic-link"), {
    timeout: 30_000,
  });
  await page.waitForLoadState("networkidle");
  const orders = await page.request.get(
    `${args.portal}/api/portal/service-orders`,
  );
  const body = await orders.json();
  const order = body.data?.[0];
  if (!order) throw new Error("the portal customer has no service order");
  const state = await context.storageState();
  await context.close();
  return { state, orderId: order.publicId ?? order.id };
}

const SETTINGS_URL = "/dashboard/settings/nfse";
const DOCUMENT_URL = `/dashboard/finance/documents/${DOCUMENT_ID}`;
const SETTINGS_PATH = /^\/api\/finance\/nfse\/settings$/;
const SERVICE_CODES_PATH = /^\/api\/finance\/nfse\/service-codes$/;
const NOTES_PATH = /^\/api\/finance\/nfse\/documents$/;
const ISSUE_CHECK_PATH = /^\/api\/finance\/nfse\/documents\/issue-check$/;
const DOCUMENT_PATH = new RegExp(`^/api/finance/documents/${DOCUMENT_ID}$`);

const PORTAL_NOTES_PATH = /^\/api\/portal\/service-orders\/[^/]+\/nfse$/;

const settingsFixtures = [
  [SETTINGS_PATH, responses.settings],
  [SERVICE_CODES_PATH, responses.serviceCodes],
];
const LIVE_STATUSES = new Set(["DRAFT", "SENT", "AUTHORIZED", "SUBSTITUTED"]);
const documentFixtures = (
  rows,
  check = rows.some((row) => LIVE_STATUSES.has(row.status))
    ? responses.linesHeld
    : responses.issueCheck,
) => [
  [DOCUMENT_PATH, responses.document],
  [ISSUE_CHECK_PATH, check],
  [NOTES_PATH, responses.notes(rows)],
];

const CONFIRM_PATH = /^\/api\/finance\/nfse\/documents\/\d+\/confirm$/;

function followedFixtures() {
  let confirmed = false;
  const draft = note({
    environment: "production",
    draft: { ...DRAFT, environment: "production" },
  });
  return [
    [DOCUMENT_PATH, responses.document],
    [ISSUE_CHECK_PATH, responses.linesHeld],
    [NOTES_PATH, () => responses.notes([confirmed ? AUTHORIZED : draft])],
    [
      CONFIRM_PATH,
      () => {
        confirmed = true;
        return {
          data: {
            ...AUTHORIZED,
            status: "SENT",
            accessKey: null,
            nfseNumber: null,
            issuedAt: null,
            hasXml: false,
            hasPdf: false,
            verifiedAt: null,
            consultUrl: null,
          },
        };
      },
      "POST",
    ],
  ];
}

const SETTINGS_HEIGHT = 2600;

function innermost(page, first, second) {
  return page
    .locator("main *")
    .filter({ has: first })
    .filter({ has: second })
    .last();
}

function nfseSection(page) {
  return page.locator("section[aria-labelledby='doc-nfse']").first();
}

async function openDialog(page) {
  const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
  await dialog.first().waitFor();
  await page.waitForTimeout(400);
  return dialog.first();
}

const SHOTS = [
  {
    name: "configuracoes",
    url: SETTINGS_URL,
    fixtures: settingsFixtures,
    height: SETTINGS_HEIGHT,
    region: async (page) => {
      const first = page.getByText(/^(Situação da emissão|Issuing status)$/);
      const last = page.getByText(/^(Próximo número da DPS|Next DPS number)$/);
      await first.first().waitFor();
      await last.first().waitFor();
      return innermost(page, first, last);
    },
  },
  {
    name: "codigos",
    url: SETTINGS_URL,
    fixtures: settingsFixtures,
    height: SETTINGS_HEIGHT,
    region: async (page) => {
      const title = page.getByText(
        /^(Códigos fiscais dos serviços|Tax codes of the services)$/,
      );
      const last = page.getByText("Ajuste e manutenção de balança");
      await title.first().waitFor();
      await last.first().waitFor();
      return innermost(page, title, last);
    },
  },
  {
    name: "pendencias",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([], responses.pending),
    region: async (page) => {
      const section = nfseSection(page);
      await section.waitFor();
      await section
        .getByText(/^(Antes de emitir a NFS-e|Before issuing the NFS-e)$/)
        .waitFor();
      return section;
    },
  },
  {
    name: "emitir",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([]),
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Emitir NFS-e|Issue NFS-e)$/ })
        .first()
        .click();
      const dialog = await openDialog(page);
      await page
        .getByRole("radio", { name: /^(No laboratório|At the laboratory)$/ })
        .click();
      await dialog.locator("input[type='date']").fill("2026-12-10");
      await page.waitForTimeout(200);
      return dialog;
    },
    pad: 24,
  },
  {
    name: "conferir",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([note({})]),
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Conferir e enviar|Review and send)$/ })
        .first()
        .click();
      return openDialog(page);
    },
    pad: 24,
  },
  {
    name: "acompanhar",
    url: DOCUMENT_URL,
    fixtures: followedFixtures,
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Conferir e enviar|Review and send)$/ })
        .first()
        .click();
      const review = await openDialog(page);
      await review
        .getByRole("button", { name: /^(Emitir nota de|Issue note of)/ })
        .click();
      const followed = page.getByRole("dialog", {
        name: /(autorizada|authorised)$/,
      });
      await followed.waitFor();
      await page.waitForTimeout(400);
      return followed;
    },
    pad: 24,
  },
  {
    name: "rejeitada",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([REJECTED]),
    region: async (page) => {
      const section = nfseSection(page);
      await section.waitFor();
      await section.getByText("E0312").waitFor();
      return section;
    },
  },
  {
    name: "documento",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([AUTHORIZED]),
    region: async (page) => {
      const section = nfseSection(page);
      await section.waitFor();
      await section.getByText(ACCESS_KEY.slice(0, 4)).first().waitFor();
      return section;
    },
  },
  {
    name: "vincular",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([]),
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Vincular NFS-e|Link NFS-e)$/ })
        .first()
        .click();
      const dialog = await openDialog(page);
      await dialog.locator("input:not([type='file'])").first().fill(ACCESS_KEY);
      await page.waitForTimeout(200);
      return dialog;
    },
    pad: 24,
  },
  {
    name: "importar",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([LINKED]),
    region: async (page) => {
      const section = nfseSection(page);
      await section.waitFor();
      await section
        .getByRole("button", {
          name: /^(Conferir no sistema nacional|Check in the national system)$/,
        })
        .waitFor();
      return section;
    },
  },
  {
    name: "portal",
    app: "portal",
    url: (sessions) => `/service-orders/${sessions.portal.orderId}`,
    fixtures: [[PORTAL_NOTES_PATH, responses.portalNotes]],
    height: SETTINGS_HEIGHT,
    region: async (page) => {
      const title = page
        .getByText(/^(Nota fiscal de serviço|Service invoice)$/)
        .first();
      await title.waitFor();
      const key = page.getByText(ACCESS_KEY.slice(0, 4)).first();
      await key.waitFor();
      return innermost(
        page,
        page.getByText(/^(Nota fiscal de serviço|Service invoice)$/),
        page.getByText(ACCESS_KEY.slice(0, 4)),
      );
    },
  },
  {
    name: "sugestoes",
    url: SETTINGS_URL,
    fixtures: settingsFixtures,
    height: SETTINGS_HEIGHT,
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Informar códigos|Enter codes)$/ })
        .first()
        .click();
      const dialog = await openDialog(page);
      await dialog
        .getByRole("button", {
          name: /^(Sugestões para laboratórios de calibração|Suggestions for calibration laboratories)$/,
        })
        .click();
      await dialog
        .getByText(/^(Treinamento e cursos|Training and courses)$/)
        .waitFor();
      await page.waitForTimeout(500);
      return dialog
        .locator("*")
        .filter({
          has: page.getByRole("button", {
            name: /^(Sugestões para laboratórios de calibração|Suggestions for calibration laboratories)$/,
          }),
        })
        .filter({
          has: page.getByText(
            /^(Locação de instrumentos|Renting out instruments)/,
          ),
        })
        .last();
    },
    pad: 8,
  },
  {
    name: "ibscbs-regime",
    url: SETTINGS_URL,
    fixtures: settingsFixtures,
    height: SETTINGS_HEIGHT,
    region: async (page) => {
      const first = page.getByText(
        /^(Regime de apuração do Simples Nacional|Simples Nacional tax computation regime)$/,
      );
      const last = page.getByText(
        /^(IBS e CBS no Simples Nacional|IBS and CBS in the Simples Nacional)$/,
      );
      await first.first().waitFor();
      await last.first().waitFor();
      return innermost(page, first, last);
    },
  },
  {
    name: "ibscbs-codigos",
    url: SETTINGS_URL,
    fixtures: settingsFixtures,
    height: SETTINGS_HEIGHT,
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Editar|Edit)$/ })
        .first()
        .click();
      const dialog = await openDialog(page);
      const fields = dialog.locator("[data-slot='service-ibs-cbs']");
      await fields.waitFor();
      return fields;
    },
    pad: 16,
  },
  {
    name: "ibscbs-conferir",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([ON_TOP_NOTE]),
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Conferir e enviar|Review and send)$/ })
        .first()
        .click();
      const dialog = await openDialog(page);
      const warning = dialog
        .getByRole("alert")
        .filter({
          hasText:
            /(O total da nota será maior|The note's total will be higher)/,
        })
        .first();
      await warning.waitFor();
      await warning.scrollIntoViewIfNeeded();
      return warning;
    },
    pad: 12,
  },
  {
    name: "encerrar",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([HELD]),
    region: async (page) => {
      await page
        .getByRole("button", { name: /^(Encerrar registro|Close record)$/ })
        .first()
        .click();
      const dialog = await openDialog(page);
      await dialog
        .locator("textarea")
        .fill(
          (await page.evaluate(() => window.localStorage.getItem("locale"))) ===
            "en"
            ? "Series 1 was also used by the national web emitter; this unit now issues in series 2."
            : "A série 1 também era usada pelo emissor nacional na web; esta unidade passou a emitir na série 2.",
        );
      await page.waitForTimeout(200);
      return dialog;
    },
  },
  {
    name: "cancelar",
    url: DOCUMENT_URL,
    fixtures: documentFixtures([AUTHORIZED]),
    region: async (page) => {
      await nfseSection(page)
        .getByRole("button", { name: /^(Mais ações|More actions)/ })
        .first()
        .click();
      await page
        .getByRole("menuitem", { name: /^(Cancelar nota|Cancel note)$/ })
        .click();
      const dialog = await openDialog(page);
      await page
        .getByRole("radio", { name: /^(Erro na emissão|Error in issuance)$/ })
        .click();
      await dialog
        .locator("textarea")
        .fill(
          (await page.evaluate(() => window.localStorage.getItem("locale"))) ===
            "en"
            ? "Service amount entered wrong on the note."
            : "Valor do serviço informado errado na nota.",
        );
      await page.waitForTimeout(200);
      return dialog;
    },
    pad: 24,
  },
];

async function captureDanfse(browser) {
  const context = await browser.newContext({
    viewport: { width: 794, height: 1123 },
    deviceScaleFactor: SCALE,
    colorScheme: "light",
  });
  const page = await context.newPage();
  await page.setContent(`<!DOCTYPE html>${danfseHtml}`, {
    waitUntil: "networkidle",
  });
  const png = await page.locator(".page").screenshot();
  const file = `${OUT}nfse-danfse.webp`;
  await writeFile(
    file,
    await sharp(png).webp({ lossless: true, effort: 6 }).toBuffer(),
  );
  console.log(`  ${file}`);
  await context.close();
}

async function capture(browser, sessions, locale, shot) {
  const portal = shot.app === "portal";
  const origin = portal ? args.portal : args.web;
  const url = typeof shot.url === "function" ? shot.url(sessions) : shot.url;
  const context = await newContext(browser, {
    locale,
    storageState: portal ? sessions.portal.state : sessions.lab,
    fixtures:
      typeof shot.fixtures === "function" ? shot.fixtures() : shot.fixtures,
    height: shot.height,
  });
  const page = await context.newPage();
  await page.goto(`${origin}${url}`, { waitUntil: "networkidle" });
  const region = await shot.region(page).catch(async (error) => {
    const path = join(tmpdir(), `capture-nfse-${shot.name}.png`);
    await page.screenshot({ path });
    console.error(`  ${shot.name} failed; the page is in ${path}`);
    throw error;
  });
  await page.waitForLoadState("networkidle");
  await region.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const rect = await region.boundingBox();
  if (!rect) throw new Error(`${shot.name}: no region`);
  const pad = shot.pad ?? 16;
  const scrollY = await page.evaluate(() => window.scrollY);
  const clip = {
    x: Math.max(0, rect.x - pad),
    y: Math.max(0, rect.y + scrollY - pad),
    width: Math.min(WIDTH, rect.width + pad * 2),
    height: rect.height + pad * 2,
  };
  const png = await page.screenshot({ clip, fullPage: true });
  const suffix = locale === "en" ? ".en" : "";
  const file = `${OUT}nfse-${shot.name}${suffix}.webp`;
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
  const wanted = SHOTS.filter((shot) => !ONLY || ONLY.has(shot.name));
  const sessions = {
    lab: wanted.some((shot) => shot.app !== "portal")
      ? await labSession(browser)
      : null,
    portal: wanted.some((shot) => shot.app === "portal")
      ? await portalSession(browser)
      : null,
  };
  for (const locale of LOCALES) {
    console.log(locale);
    for (const shot of wanted) {
      await capture(browser, sessions, locale, shot);
    }
  }
  if (!ONLY || ONLY.has("danfse")) await captureDanfse(browser);
} finally {
  await browser.close();
}
