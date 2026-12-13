/**
 * Reads an authorised NFS-e (the XML the national system returns, or the file
 * a laboratory downloaded from the national portal) into the fields the
 * product keeps. Layout: `NFSe_v1.0x.xsd` / `TCInfNFSe` of the official
 * schema package.
 *
 * It reads, it does not validate: the XML is not checked against the XSD and
 * its signature (the issuing system's) is not verified. A note that matters
 * is confirmed against the national system by its access key (the import).
 */
import { XMLParser } from "fast-xml-parser";
import { isRecord } from "@calibra-facil/shared/record";
import { isNfseAccessKey } from "./access-key";
import { decimalToCents } from "./money";

export const NFSE_NAMESPACE = "http://www.sped.fazenda.gov.br/nfse";

/** A fiscal XML is a few kilobytes; anything near this is not one. */
export const NFSE_XML_MAX_BYTES = 512 * 1024;

export type ParsedNfse = {
  layoutVersion: string | null;
  accessKey: string;
  nfseNumber: string;
  /** `cStat` of the NFS-e as generated. */
  statusCode: string | null;
  /** When the national system (or the municipality) processed it. */
  processedAt: string | null;
  /** 1: a municipality's own system; 2: Sefin Nacional. */
  generatingEnvironment: string | null;
  emitter: { id: string | null; name: string | null };
  customer: { id: string | null; name: string | null };
  dps: {
    id: string | null;
    /** 1: production; 2: homologação (produção restrita). */
    environment: string | null;
    series: string | null;
    number: string | null;
    issuedAt: string | null;
    /** `AAAA-MM-DD`. */
    competenceDate: string | null;
    nationalTaxCode: string | null;
    description: string | null;
  };
  amounts: {
    serviceCents: number | null;
    netCents: number | null;
    issCents: number | null;
    withheldCents: number | null;
  };
  hasSignature: boolean;
};

export type NfseXmlRefusal =
  | "too_large"
  | "not_xml"
  | "has_doctype"
  | "not_an_nfse"
  | "access_key_missing";

export type NfseXmlResult =
  | { ok: true; nfse: ParsedNfse }
  | { ok: false; reason: NfseXmlRefusal };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  // Every value stays text: codes keep their left zeros, amounts their digits.
  parseTagValue: false,
  parseAttributeValue: false,
  removeNSPrefix: true,
  trimValues: true,
});

function child(node: unknown, name: string): unknown {
  return isRecord(node) ? node[name] : undefined;
}

function at(node: unknown, ...path: string[]): unknown {
  let current: unknown = node;
  for (const name of path) current = child(current, name);
  return current;
}

/** The trimmed text of the element at `path` under `node`, or null. */
export function xmlText(node: unknown, ...path: string[]): string | null {
  return text(node, ...path);
}

/** The element at `path` under `node` (undefined when it is not there). */
export function xmlNode(node: unknown, ...path: string[]): unknown {
  return at(node, ...path);
}

/**
 * The `infNFSe` and `infDPS` elements of an NFS-e XML, for readers that need
 * more of the note than {@link parseNfseXml} keeps (the DANFSe). Null when the
 * text is not an NFS-e; the same refusals as the parser apply.
 */
export function readNfseElements(
  xml: string,
): { info: Record<string, unknown>; dps: unknown } | null {
  if (!parseNfseXml(xml).ok) return null;
  const info = at(parser.parse(xml), "NFSe", "infNFSe");
  return isRecord(info) ? { info, dps: at(info, "DPS", "infDPS") } : null;
}

function text(node: unknown, ...path: string[]): string | null {
  const value = at(node, ...path);
  if (typeof value === "string") return value.trim() || null;
  if (isRecord(value) && typeof value["#text"] === "string") {
    return value["#text"].trim() || null;
  }
  return null;
}

function personId(node: unknown): string | null {
  return text(node, "CNPJ") ?? text(node, "CPF") ?? text(node, "NIF");
}

/** Parses the text of an NFS-e XML. Never throws on bad input. */
export function parseNfseXml(xml: string): NfseXmlResult {
  if (Buffer.byteLength(xml, "utf8") > NFSE_XML_MAX_BYTES) {
    return { ok: false, reason: "too_large" };
  }
  // A fiscal XML never carries a document type; refusing one closes the
  // entity-expansion tricks before the parser sees them.
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    return { ok: false, reason: "has_doctype" };
  }

  let document: unknown;
  try {
    document = parser.parse(xml);
  } catch {
    return { ok: false, reason: "not_xml" };
  }

  const root = child(document, "NFSe");
  const info = child(root, "infNFSe");
  if (!isRecord(root) || !isRecord(info)) {
    return { ok: false, reason: "not_an_nfse" };
  }

  const id = typeof info["@_Id"] === "string" ? info["@_Id"] : "";
  const accessKey = id.startsWith("NFS") ? id.slice(3) : id;
  const nfseNumber = text(info, "nNFSe");
  if (!isNfseAccessKey(accessKey) || !nfseNumber) {
    return { ok: false, reason: "access_key_missing" };
  }

  const dps = at(info, "DPS", "infDPS");
  const dpsId =
    isRecord(dps) && typeof dps["@_Id"] === "string" ? dps["@_Id"] : null;

  return {
    ok: true,
    nfse: {
      layoutVersion:
        typeof root["@_versao"] === "string" ? root["@_versao"] : null,
      accessKey,
      nfseNumber: nfseNumber.replace(/^0+(?=.)/, ""),
      statusCode: text(info, "cStat"),
      processedAt: text(info, "dhProc"),
      generatingEnvironment: text(info, "ambGer"),
      emitter: {
        id: personId(child(info, "emit")),
        name: text(info, "emit", "xNome"),
      },
      customer: {
        id: personId(child(dps, "toma")),
        name: text(dps, "toma", "xNome"),
      },
      dps: {
        id: dpsId,
        environment: text(dps, "tpAmb"),
        series: text(dps, "serie"),
        number: text(dps, "nDPS"),
        issuedAt: text(dps, "dhEmi"),
        competenceDate: text(dps, "dCompet"),
        nationalTaxCode: text(dps, "serv", "cServ", "cTribNac"),
        description: text(dps, "serv", "cServ", "xDescServ"),
      },
      amounts: {
        serviceCents: decimalToCents(
          text(dps, "valores", "vServPrest", "vServ"),
        ),
        netCents: decimalToCents(text(info, "valores", "vLiq")),
        issCents: decimalToCents(text(info, "valores", "vISSQN")),
        withheldCents: decimalToCents(text(info, "valores", "vTotalRet")),
      },
      hasSignature: isRecord(child(root, "Signature")),
    },
  };
}
