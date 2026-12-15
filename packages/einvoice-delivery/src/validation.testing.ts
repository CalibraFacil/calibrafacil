import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gunzipSync } from "node:zlib";
import SaxonJS from "saxonjs-he";
import { validateXML } from "xmllint-wasm";

const run = promisify(execFile);

const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url));
const VALIDATION = `${PACKAGE_ROOT}validation/`;
const CACHE = `${PACKAGE_ROOT}node_modules/.cache/clearance-validation/`;
const FA3 = `${VALIDATION}ksef-fa3-1-0E/`;
const SAT = `${VALIDATION}sat-cfdi-4.0/`;
const SAT_BASE = "http://www.sat.gob.mx/sitio_internet/cfd/";

function read(path: string): string {
  return readFileSync(path, "utf8");
}

function localLocations(schema: string): string {
  return schema.replace(
    /schemaLocation="https?:\/\/[^"]*\/([^"/]+)"/g,
    'schemaLocation="$1"',
  );
}

export async function validateFa3(xml: string): Promise<string[]> {
  const preload = readdirSync(`${FA3}bazowe`).map((name) => ({
    fileName: name,
    contents: read(`${FA3}bazowe/${name}`),
  }));
  const result = await validateXML({
    xml: [{ fileName: "faktura.xml", contents: xml }],
    schema: [
      {
        fileName: "schemat.xsd",
        contents: localLocations(read(`${FA3}schemat_FA(3)_v1-0E.xsd`)),
      },
    ],
    preload,
  });
  return result.errors.map((error) => error.message);
}

let catalog: string | null = null;

function catalogSchema(): string {
  catalog ??= gunzipSync(readFileSync(`${SAT}catCFDI.xsd.gz`)).toString("utf8");
  return catalog;
}

export async function validateCfdi(xml: string): Promise<string[]> {
  const wrapper = `<?xml version="1.0" encoding="UTF-8"?>
<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
  <xs:import namespace="http://www.sat.gob.mx/cfd/4" schemaLocation="cfdv40.xsd"/>
  <xs:import namespace="http://www.sat.gob.mx/Pagos20" schemaLocation="Pagos20.xsd"/>
  <xs:import namespace="http://www.sat.gob.mx/TimbreFiscalDigital" schemaLocation="TimbreFiscalDigitalv11.xsd"/>
</xs:schema>`;
  const files = [
    "cfdv40.xsd",
    "Pagos20.xsd",
    "TimbreFiscalDigitalv11.xsd",
    "tdCFDI.xsd",
    "catPagos.xsd",
  ];
  const result = await validateXML({
    xml: [{ fileName: "cfdi.xml", contents: xml }],
    schema: [{ fileName: "wrapper.xsd", contents: wrapper }],
    preload: [
      ...files.map((name) => ({
        fileName: name,
        contents: localLocations(read(`${SAT}${name}`)),
      })),
      { fileName: "catCFDI.xsd", contents: catalogSchema() },
    ],
    initialMemoryPages: 4096,
    maxMemoryPages: 16384,
  });
  return result.errors.map((error) => error.message);
}

function digest(path: string): string {
  return createHash("sha256")
    .update(readFileSync(path))
    .digest("hex")
    .slice(0, 16);
}

function cadenaSef(): string {
  return `${CACHE}cadena-4.0-${digest(`${SAT}cadena/cadenaoriginal_4_0.xslt`)}.sef.json`;
}

export async function prepareClearanceValidation(): Promise<void> {
  const sef = cadenaSef();
  if (existsSync(sef)) return;
  mkdirSync(CACHE, { recursive: true });
  const tree = `${CACHE}cadena-tree/`;
  cpSync(`${SAT}cadena/`, tree, { recursive: true });
  const main = `${tree}cadenaoriginal_4_0.xslt`;
  writeFileSync(main, read(main).replaceAll(`href="${SAT_BASE}`, 'href="'));
  const cli = createRequire(import.meta.url).resolve("xslt3-he/xslt3.js");
  await run(
    process.execPath,
    [cli, `-xsl:${main}`, `-export:${sef}`, "-nogo", "-relocate:on"],
    { maxBuffer: 64 * 1024 * 1024 },
  );
}

export async function satCadenaOriginal(xml: string): Promise<string> {
  const result = await SaxonJS.transform(
    {
      stylesheetFileName: cadenaSef(),
      sourceText: xml,
      destination: "serialized",
    },
    "async",
  );
  return result.principalResult;
}
