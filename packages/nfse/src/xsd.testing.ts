/**
 * Test helper: validates an XML document against the vendored official XSD
 * (`schemas/v1.02`). Used by the specs only.
 */
import { readFileSync } from "node:fs";
import { validateXML } from "xmllint-wasm";

const SCHEMA_DIR = new URL("../schemas/v1.02/", import.meta.url);

const ROOT_SCHEMAS = {
  DPS: "DPS_v1.02.xsd",
  NFSe: "NFSe_v1.02.xsd",
  pedRegEvento: "pedRegEvento_v1.02.xsd",
} as const;

const INCLUDED = [
  "tiposComplexos_v1.02.xsd",
  "tiposSimples_v1.02.xsd",
  "tiposEventos_v1.02.xsd",
  "xmldsig-core-schema.xsd",
];

function schemaFile(fileName: string) {
  return {
    fileName,
    contents: readFileSync(new URL(fileName, SCHEMA_DIR), "utf8"),
  };
}

export type XsdValidation = { valid: boolean; errors: string[] };

export async function validateAgainstXsd(
  xml: string,
  root: keyof typeof ROOT_SCHEMAS,
): Promise<XsdValidation> {
  const result = await validateXML({
    xml: [{ fileName: "document.xml", contents: xml }],
    schema: [schemaFile(ROOT_SCHEMAS[root])],
    preload: INCLUDED.map(schemaFile),
  });
  return {
    valid: result.valid,
    errors: result.errors.map((error) => error.message),
  };
}
