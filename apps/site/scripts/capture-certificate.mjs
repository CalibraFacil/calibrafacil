/* oxlint-disable no-await-in-loop */
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const run = promisify(execFile);
const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const jobsCoreRequire = createRequire(
  here("../../../packages/jobs-core/package.json"),
);
const { tsImport } = createRequire(here("../../../package.json"))(
  "tsx/esm/api",
);
const sharp = createRequire(
  createRequire(here("../../docs/package.json")).resolve("next/package.json"),
)("sharp");

const { values: args } = parseArgs({
  options: {
    input: { type: "string" },
    gotenberg: { type: "string", default: "http://localhost:3001" },
    out: { type: "string" },
  },
});
if (!args.input) {
  throw new Error("--input must name the frozen certificate_input JSON");
}

const FOLDERS = { "pt-BR": "", en: "en/", "fr-CA": "fr/", "es-MX": "es/" };
const VERIFICATION_ORIGIN = "https://portal.laboratorio-modelo.example";
const DPI = 600;
const PAGE_BOX = 1152;
const PHONE_RESULTS_BOX = 1320;
const PHONE_RESULTS_PAD = 28;
const PHONE_TITLE_SCALE = 1.509;
const OUT = args.out ? args.out.replace(/\/?$/, "/") : here("../public/shots/");

const px = (points) => Math.round((points * DPI) / 72);

async function words(pdf) {
  const { stdout } = await run("pdftotext", [
    "-f",
    "1",
    "-l",
    "1",
    "-bbox",
    pdf,
    "-",
  ]);
  return [
    ...stdout.matchAll(
      /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g,
    ),
  ].map((match) => ({
    x0: Number(match[1]),
    y0: Number(match[2]),
    x1: Number(match[3]),
    y1: Number(match[4]),
    text: match[5],
  }));
}

async function render(input, language, documents, certificateData) {
  const verificationUrl = `${VERIFICATION_ORIGIN}/v/${input.job.verificationToken}`;
  const { buildCertificateLayoutData } = await tsImport(
    "../../../packages/jobs-core/src/certificate/layout-data.ts",
    import.meta.url,
  );
  const React = jobsCoreRequire("react");
  globalThis.React = React;
  const { renderToString } = jobsCoreRequire("react-dom/server");
  const QRCode = jobsCoreRequire("qrcode");
  const version = input.layout.version;
  const layout = buildCertificateLayoutData(input.job, {
    contentRules: certificateData.certificateContentRulesFor(version),
    firstIssuance: true,
    typography: certificateData.certificateTypographyFor(version),
    textRevision: certificateData.certificateTextRevisionFor(version),
    language,
    qrCodeDataUrl: await QRCode.toDataURL(verificationUrl, {
      margin: 0,
      width: 240,
    }),
    accredited: input.seal.accredited,
    verificationUrl,
  });
  if (!layout.ok) throw new Error(JSON.stringify(layout.reasons));
  const html = renderToString(
    React.createElement(documents.CalibrationCertificateHtml, {
      data: layout.data,
    }),
  );
  const form = new FormData();
  const file = (content, name) =>
    form.append("files", new Blob([content], { type: "text/html" }), name);
  file(`<!DOCTYPE html>${html}`, "index.html");
  file(documents.certificateHeaderHtmlFor(layout.data), "header.html");
  file(documents.certificateFooterHtml(language), "footer.html");
  form.set("preferCssPageSize", "true");
  form.set("printBackground", "true");
  const response = await fetch(
    `${args.gotenberg}/forms/chromium/convert/html`,
    { method: "POST", body: form },
  );
  if (!response.ok) {
    throw new Error(`Gotenberg answered ${response.status} for ${language}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function rows(data, info) {
  const result = [];
  for (let y = 0; y < info.height; y += 1) {
    let first = -1;
    let last = -1;
    let dark = 0;
    for (let x = 0; x < info.width; x += 1) {
      if (data[y * info.width + x] < 120) {
        dark += 1;
        if (first < 0) first = x;
        last = x;
      }
    }
    result.push({ y, first, last, dark });
  }
  return result;
}

async function crop(png, rect, width) {
  return sharp(png)
    .extract(rect)
    .resize({ width, kernel: "lanczos3" })
    .png()
    .toBuffer();
}

async function crops(pdf, work, language, number) {
  const prefix = join(work, `page-${language}`);
  await run("pdftoppm", [
    "-f",
    "1",
    "-l",
    "1",
    "-r",
    String(DPI),
    "-png",
    "-singlefile",
    pdf,
    prefix,
  ]);
  const png = `${prefix}.png`;
  const { data, info } = await sharp(png)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const at = (x, y) => data[y * info.width + x];
  const rule = rows(data, info).find((row) => row.dark > info.width * 0.6);
  if (!rule) throw new Error(`${language}: no header rule`);
  const left = rule.first;
  const right = rule.last;
  const boxWidth = right - left + 1;

  const list = await words(pdf);
  const numberWord = list.find(
    (word) => word.text === number && px(word.y0) > rule.y,
  );
  if (!numberWord) throw new Error(`${language}: no certificate number`);
  const title = list.filter(
    (word) => px(word.y1) > rule.y && word.y1 < numberWord.y0 - 1,
  );
  const titleTop = px(Math.min(...title.map((word) => word.y0)));
  const titleLeft = px(Math.min(...title.map((word) => word.x0)));
  const titleRight = px(Math.max(...title.map((word) => word.x1)));
  const results = list.find((word) => word.text === "7.");
  if (!results) throw new Error(`${language}: no results section`);
  const resultsTop = px(results.y0);
  const footer = list.find((word) => /^(Página|Page)$/.test(word.text));
  const footerTop = footer ? px(footer.y0) : info.height;
  let tableBottom = resultsTop;
  for (let y = resultsTop; y < footerTop - 10; y += 1) {
    let count = 0;
    for (let x = left; x <= right; x += 1) if (at(x, y) < 235) count += 1;
    if (count > boxWidth * 0.9) tableBottom = y;
  }
  let band = resultsTop;
  while (band > 0 && at(left + 4, band - 1) < 250) band -= 1;

  const pageScale = PAGE_BOX / boxWidth;
  const pad = Math.round(24 / pageScale);
  const pageTop = titleTop - Math.round(12 / pageScale);
  const page = await crop(
    png,
    {
      left: left - pad,
      top: pageTop,
      width: boxWidth + 2 * pad,
      height: tableBottom + Math.round(10 / pageScale) - pageTop,
    },
    1200,
  );

  const expandedHeader = list.find(
    (word) => word.text === "U" && px(word.y0) > resultsTop,
  );
  if (!expandedHeader) throw new Error(`${language}: no U column`);
  const headerY = px((expandedHeader.y0 + expandedHeader.y1) / 2);
  let expandedRight = px(expandedHeader.x1) + 1;
  while (expandedRight < right && at(expandedRight, headerY) > 200) {
    expandedRight += 1;
  }
  const resultsScale = Math.min(
    PHONE_RESULTS_BOX / boxWidth,
    (933 - PHONE_RESULTS_PAD - 4) / (expandedRight - left),
  );
  const phoneResults = await crop(
    png,
    {
      left: left - Math.round(PHONE_RESULTS_PAD / resultsScale),
      top: band,
      width: Math.round(933 / resultsScale),
      height: tableBottom + Math.round(12 / resultsScale) - band,
    },
    933,
  );

  const span = titleRight - titleLeft;
  const titleScale = Math.min(
    ((PAGE_BOX - 13) * PHONE_TITLE_SCALE) / boxWidth,
    (933 - 40) / span,
  );
  const titleWidth = Math.round(933 / titleScale);
  const top = titleTop - Math.round(14 / titleScale);
  const phoneTitle = await crop(
    png,
    {
      left: Math.round((titleLeft + titleRight) / 2 - titleWidth / 2),
      top,
      width: titleWidth,
      height: px(numberWord.y1) + Math.round(8 / titleScale) - top,
    },
    933,
  );
  return [
    ["cert-page", page, [600, 1200]],
    ["cert-results-phone", phoneResults, [622, 933]],
    ["cert-title-phone", phoneTitle, [622, 933]],
  ];
}

const input = JSON.parse(await readFile(args.input, "utf8"));
const documents = await tsImport(
  "../../../packages/documents/src/index.ts",
  import.meta.url,
);
const certificateData = await tsImport(
  "../../../packages/certificate-data/src/index.ts",
  import.meta.url,
);
const work = await mkdtemp(join(tmpdir(), "site-certificate-"));
const sizes = {};
for (const [language, folder] of Object.entries(FOLDERS)) {
  const pdf = join(work, `certificate-${language}.pdf`);
  await writeFile(
    pdf,
    await render(input, language, documents, certificateData),
  );
  const dir = `${OUT}${folder}`;
  await mkdir(dir, { recursive: true });
  sizes[language] = {};
  for (const [name, picture, widths] of await crops(
    pdf,
    work,
    language,
    input.job.jobId,
  )) {
    for (const width of widths) {
      const resized = await sharp(picture)
        .resize({ width, kernel: "lanczos3" })
        .webp({ lossless: true, effort: 6 })
        .toBuffer();
      await writeFile(`${dir}${name}-${width}.webp`, resized);
    }
    sizes[language][name] = (await sharp(picture).metadata()).height;
  }
  console.log(`  ${language}: ${JSON.stringify(sizes[language])}`);
}
