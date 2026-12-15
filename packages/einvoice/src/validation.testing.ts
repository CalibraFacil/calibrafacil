import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import SaxonJS from "saxonjs-he";
import { validateXML } from "xmllint-wasm";

const run = promisify(execFile);

const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url));
const VALIDATION = `${PACKAGE_ROOT}validation/`;
const CACHE = `${PACKAGE_ROOT}node_modules/.cache/einvoice-validation/`;

export const RULE_SETS = {
  "en16931-ubl": {
    file: "en16931-1.3.17/EN16931-UBL-validation.xslt",
    schematron: false,
  },
  "en16931-cii": {
    file: "en16931-1.3.17/EN16931-CII-validation.xslt",
    schematron: false,
  },
  "xrechnung-ubl": {
    file: "xrechnung-schematron-2.6.0/XRechnung-UBL-validation.xsl",
    schematron: false,
  },
  "xrechnung-cii": {
    file: "xrechnung-schematron-2.6.0/XRechnung-CII-validation.xsl",
    schematron: false,
  },
  "peppol-ubl": {
    file: "peppol-bis-billing-3.0.22/PEPPOL-EN16931-UBL.sch",
    schematron: true,
  },
} as const;

export type RuleSet = keyof typeof RULE_SETS;

const ISO_STEPS = [
  "iso_dsdl_include",
  "iso_abstract_expand",
  "iso_svrl_for_xslt2",
] as const;

function digest(path: string): string {
  return createHash("sha256")
    .update(readFileSync(path))
    .digest("hex")
    .slice(0, 16);
}

function sefPathFor(name: string, source: string): string {
  return `${CACHE}${name}-${digest(source)}.sef.json`;
}

export function ruleSetSef(ruleSet: RuleSet): string {
  return sefPathFor(ruleSet, `${VALIDATION}${RULE_SETS[ruleSet].file}`);
}

async function compileXslt(xslPath: string, sefPath: string): Promise<void> {
  if (existsSync(sefPath)) return;
  const cli = createRequire(import.meta.url).resolve("xslt3-he/xslt3.js");
  await run(
    process.execPath,
    [cli, `-xsl:${xslPath}`, `-export:${sefPath}`, "-nogo", "-relocate:on"],
    { maxBuffer: 64 * 1024 * 1024 },
  );
}

async function compileSchematron(
  schPath: string,
  sefPath: string,
): Promise<void> {
  if (existsSync(sefPath)) return;
  const steps = ISO_STEPS.map((step) => {
    const xsl = `${VALIDATION}iso-schematron-xslt2/${step}.xsl`;
    return { xsl, sef: sefPathFor(step, xsl) };
  });
  await Promise.all(steps.map((step) => compileXslt(step.xsl, step.sef)));
  const document = await steps.reduce(
    async (previous, step) =>
      (
        await SaxonJS.transform(
          {
            stylesheetFileName: step.sef,
            sourceText: await previous,
            destination: "serialized",
          },
          "async",
        )
      ).principalResult,
    Promise.resolve(readFileSync(schPath, "utf8")),
  );
  const xsltPath = sefPath.replace(/\.sef\.json$/, ".xslt");
  writeFileSync(xsltPath, document);
  await compileXslt(xsltPath, sefPath);
}

export async function prepareRuleSets(): Promise<void> {
  mkdirSync(CACHE, { recursive: true });
  await Promise.all(
    Object.entries(RULE_SETS).map(([name, entry]) => {
      const source = `${VALIDATION}${entry.file}`;
      const sef = sefPathFor(name, source);
      return entry.schematron
        ? compileSchematron(source, sef)
        : compileXslt(source, sef);
    }),
  );
}

export type RuleFailure = { id: string; flag: string; text: string };

function attribute(attributes: string, name: string): string {
  return new RegExp(`\\b${name}="([^"]*)"`).exec(attributes)?.[1] ?? "";
}

export function failedAssertions(svrl: string): RuleFailure[] {
  const failures: RuleFailure[] = [];
  const pattern =
    /<svrl:failed-assert\b([^>]*)>([\s\S]*?)<\/svrl:failed-assert>/g;
  for (const match of svrl.matchAll(pattern)) {
    const attributes = match[1] ?? "";
    const body = match[2] ?? "";
    failures.push({
      id: attribute(attributes, "id"),
      flag: attribute(attributes, "flag") || "fatal",
      text: (/<svrl:text>([\s\S]*?)<\/svrl:text>/.exec(body)?.[1] ?? "").trim(),
    });
  }
  return failures;
}

export async function runRuleSet(
  xml: string,
  ruleSet: RuleSet,
): Promise<RuleFailure[]> {
  const result = await SaxonJS.transform(
    {
      stylesheetFileName: ruleSetSef(ruleSet),
      sourceText: xml,
      destination: "serialized",
    },
    "async",
  );
  return failedAssertions(result.principalResult);
}

export type XsdRoot = "ubl-invoice" | "ubl-credit-note" | "cii";

function schemaFiles(directory: string, prefix: string) {
  return readdirSync(`${VALIDATION}${directory}`)
    .filter((name) => name.endsWith(".xsd"))
    .map((name) => ({
      fileName: `${prefix}${name}`,
      contents: readFileSync(`${VALIDATION}${directory}/${name}`, "utf8"),
    }));
}

export async function validateXsd(
  xml: string,
  root: XsdRoot,
): Promise<string[]> {
  const ubl = root !== "cii";
  const mainName =
    root === "ubl-invoice"
      ? "UBL-Invoice-2.1.xsd"
      : root === "ubl-credit-note"
        ? "UBL-CreditNote-2.1.xsd"
        : "CrossIndustryInvoice_100pD16B.xsd";
  const schema = ubl
    ? {
        fileName: `maindoc/${mainName}`,
        contents: readFileSync(
          `${VALIDATION}ubl-2.1/maindoc/${mainName}`,
          "utf8",
        ),
      }
    : {
        fileName: mainName,
        contents: readFileSync(`${VALIDATION}cii-d16b/${mainName}`, "utf8"),
      };
  const preload = ubl
    ? schemaFiles("ubl-2.1/common", "common/")
    : schemaFiles("cii-d16b", "").filter((file) => file.fileName !== mainName);
  const result = await validateXML({
    xml: [{ fileName: "document.xml", contents: xml }],
    schema: [schema],
    preload,
  });
  return result.errors.map((error) => error.message);
}
