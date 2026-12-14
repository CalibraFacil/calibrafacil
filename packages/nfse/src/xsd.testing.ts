import { readFileSync } from "node:fs";
import { validateXML } from "xmllint-wasm";

const SCHEMA_DIR = new URL("../schemas/v1.02/", import.meta.url);

const ROOT_SCHEMAS = {
  DPS: "DPS_v1.02.xsd",
  NFSe: "NFSe_v1.02.xsd",
  pedRegEvento: "pedRegEvento_v1.02.xsd",
} as const;

const COMPLEX_TYPES = "tiposComplexos_v1.02.xsd";

const INCLUDED = [
  COMPLEX_TYPES,
  "tiposSimples_v1.02.xsd",
  "tiposEventos_v1.02.xsd",
  "xmldsig-core-schema.xsd",
];

export const XSD_LAYOUTS = ["v1.02", "v1.02+nt009-release4"] as const;
export type XsdLayout = (typeof XSD_LAYOUTS)[number];

function enumeration(name: string, values: readonly string[]): string {
  const options = values
    .map((value) => `<xs:enumeration value="${value}"/>`)
    .join("");
  return `<xs:element name="${name}" minOccurs="0"><xs:simpleType><xs:restriction base="xs:string"><xs:whiteSpace value="preserve"/>${options}</xs:restriction></xs:simpleType></xs:element>`;
}

function insertAfterElement(
  schema: string,
  elementName: string,
  addition: string,
): string {
  const start = schema.indexOf(`<xs:element name="${elementName}"`);
  if (start < 0) throw new Error(`${elementName} not found in the XSD`);
  const end = schema.indexOf("</xs:element>", start);
  if (end < 0) throw new Error(`${elementName} has no closing tag`);
  const cut = end + "</xs:element>".length;
  return `${schema.slice(0, cut)}${addition}${schema.slice(cut)}`;
}

function withSimplesRelease(schema: string): string {
  const regime = insertAfterElement(
    schema,
    "regApTribSN",
    enumeration("regApIBSCBSSN", ["1", "2", "3"]),
  );
  return insertAfterElement(
    regime,
    "cNBS",
    enumeration("cAtvSN", [
      "07",
      "08",
      "09",
      "10",
      "11",
      "12",
      "13",
      "14",
      "90",
    ]),
  );
}

function schemaFile(fileName: string, layout: XsdLayout) {
  const contents = readFileSync(new URL(fileName, SCHEMA_DIR), "utf8");
  return {
    fileName,
    contents:
      layout === "v1.02+nt009-release4" && fileName === COMPLEX_TYPES
        ? withSimplesRelease(contents)
        : contents,
  };
}

export type XsdValidation = { valid: boolean; errors: string[] };

export async function validateAgainstXsd(
  xml: string,
  root: keyof typeof ROOT_SCHEMAS,
  layout: XsdLayout = "v1.02",
): Promise<XsdValidation> {
  const result = await validateXML({
    xml: [{ fileName: "document.xml", contents: xml }],
    schema: [schemaFile(ROOT_SCHEMAS[root], layout)],
    preload: INCLUDED.map((fileName) => schemaFile(fileName, layout)),
  });
  return {
    valid: result.valid,
    errors: result.errors.map((error) => error.message),
  };
}
