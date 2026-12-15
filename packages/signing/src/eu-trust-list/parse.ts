import { XMLParser } from "fast-xml-parser";

export const LOTL_URL = "https://ec.europa.eu/tools/lotl/eu-lotl.xml";

const TSL_XML_MIME = "application/vnd.etsi.tsl+xml";
const SERVICE_TYPE_CA_QC = "http://uri.etsi.org/TrstSvc/Svctype/CA/QC";
const STATUS_GRANTED =
  "http://uri.etsi.org/TrstSvc/TrustedList/Svcstatus/granted";
const ASI_PREFIX = "http://uri.etsi.org/TrstSvc/TrustedList/SvcInfoExt/";

export type QualifiedServiceUse =
  | "ForeSeals"
  | "ForeSignatures"
  | "ForWebSiteAuthentication";

export interface TrustedListPointer {
  territory: string;
  url: string;
  signerCertificates: string[];
}

export interface QualifiedCaService {
  territory: string;
  tspName: string;
  serviceName: string;
  statusStartingTime: string | null;
  uses: QualifiedServiceUse[];
  certificates: string[];
}

export interface ParsedTrustedList {
  territory: string;
  sequenceNumber: number | null;
  issuedAt: string | null;
  nextUpdate: string | null;
  pointers: TrustedListPointer[];
  services: QualifiedCaService[];
}

const ARRAY_TAGS = new Set([
  "OtherTSLPointer",
  "OtherInformation",
  "TrustServiceProvider",
  "TSPService",
  "ServiceDigitalIdentity",
  "DigitalId",
  "Extension",
  "Name",
  "URI",
  "X509Certificate",
]);

const parser = new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  textNodeName: "#text",
  parseTagValue: false,
  trimValues: true,
  processEntities: true,
  isArray: (name) => ARRAY_TAGS.has(name),
});

type Node = Record<string, unknown>;

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function child(node: unknown, key: string): unknown {
  return isNode(node) ? node[key] : undefined;
}

function children(node: unknown, key: string): unknown[] {
  const value = child(node, key);
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function text(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number") return String(value);
  if (isNode(value)) return text(value["#text"]);
  return null;
}

function englishName(node: unknown): string {
  const names = children(node, "Name");
  const english = names.find((name) => isNode(name) && name["@lang"] === "en");
  return text(english) ?? text(names[0]) ?? "";
}

function territoryCode(raw: string | null): string {
  const code = (raw ?? "").trim().toUpperCase();
  if (code === "UK") return "GB";
  if (code === "EL") return "GR";
  return code;
}

function compactBase64(value: string): string {
  return value.replace(/\s+/g, "");
}

function pointersOf(scheme: unknown): TrustedListPointer[] {
  const pointers: TrustedListPointer[] = [];
  for (const pointer of children(
    child(scheme, "PointersToOtherTSL"),
    "OtherTSLPointer",
  )) {
    const url = text(child(pointer, "TSLLocation"));
    if (!url) continue;
    let territory: string | null = null;
    let mime: string | null = null;
    for (const info of children(
      child(pointer, "AdditionalInformation"),
      "OtherInformation",
    )) {
      territory ??= text(child(info, "SchemeTerritory"));
      mime ??= text(child(info, "MimeType"));
    }
    if (mime !== TSL_XML_MIME || !territory) continue;
    pointers.push({
      territory: territoryCode(territory),
      url,
      signerCertificates: certificatesOf(
        child(pointer, "ServiceDigitalIdentities"),
      ),
    });
  }
  return pointers;
}

function usesOf(information: unknown): QualifiedServiceUse[] {
  const uses: QualifiedServiceUse[] = [];
  for (const extension of children(
    child(information, "ServiceInformationExtensions"),
    "Extension",
  )) {
    const additional = child(extension, "AdditionalServiceInformation");
    for (const uri of children(additional, "URI")) {
      const value = text(uri);
      if (!value?.startsWith(ASI_PREFIX)) continue;
      const use = value.slice(ASI_PREFIX.length);
      if (
        (use === "ForeSeals" ||
          use === "ForeSignatures" ||
          use === "ForWebSiteAuthentication") &&
        !uses.includes(use)
      ) {
        uses.push(use);
      }
    }
  }
  return uses;
}

function certificatesOf(information: unknown): string[] {
  const certificates: string[] = [];
  for (const identity of children(information, "ServiceDigitalIdentity")) {
    for (const digitalId of children(identity, "DigitalId")) {
      for (const certificate of children(digitalId, "X509Certificate")) {
        const value = text(certificate);
        if (value) certificates.push(compactBase64(value));
      }
    }
  }
  return certificates;
}

function servicesOf(root: unknown, territory: string): QualifiedCaService[] {
  const services: QualifiedCaService[] = [];
  for (const provider of children(
    child(root, "TrustServiceProviderList"),
    "TrustServiceProvider",
  )) {
    const tspName = englishName(
      child(child(provider, "TSPInformation"), "TSPName"),
    );
    for (const service of children(
      child(provider, "TSPServices"),
      "TSPService",
    )) {
      const information = child(service, "ServiceInformation");
      if (
        text(child(information, "ServiceTypeIdentifier")) !== SERVICE_TYPE_CA_QC
      ) {
        continue;
      }
      if (text(child(information, "ServiceStatus")) !== STATUS_GRANTED)
        continue;
      const certificates = certificatesOf(information);
      if (certificates.length === 0) continue;
      services.push({
        territory,
        tspName,
        serviceName: englishName(child(information, "ServiceName")),
        statusStartingTime: text(child(information, "StatusStartingTime")),
        uses: usesOf(information),
        certificates,
      });
    }
  }
  return services;
}

export function parseTrustedList(xml: string): ParsedTrustedList {
  const document: unknown = parser.parse(xml);
  const root = child(document, "TrustServiceStatusList");
  if (!isNode(root)) {
    throw new Error("Not an ETSI TS 119 612 trusted list");
  }
  const scheme = child(root, "SchemeInformation");
  const territory = territoryCode(text(child(scheme, "SchemeTerritory")));
  const sequence = Number(text(child(scheme, "TSLSequenceNumber")));
  return {
    territory,
    sequenceNumber: Number.isInteger(sequence) ? sequence : null,
    issuedAt: text(child(scheme, "ListIssueDateTime")),
    nextUpdate: text(child(child(scheme, "NextUpdate"), "dateTime")),
    pointers: pointersOf(scheme),
    services: servicesOf(root, territory),
  };
}
