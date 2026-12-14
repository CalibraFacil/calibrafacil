import { XMLParser } from "fast-xml-parser";
import { decimalToCents } from "./money";
import { xmlNode, xmlText, type ParsedNfse } from "./nfse-xml";

export const DPS_MISMATCHES = [
  "dps_unreadable",
  "provider",
  "customer",
  "amount",
  "issued_at",
] as const;
export type DpsMismatch = (typeof DPS_MISMATCHES)[number];

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseTagValue: false,
  parseAttributeValue: false,
  removeNSPrefix: true,
  trimValues: true,
});

function idOf(node: unknown): string | null {
  return xmlText(node, "CNPJ") ?? xmlText(node, "CPF") ?? xmlText(node, "NIF");
}

function instantOf(value: string | null): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

export function compareNoteWithDps(
  note: ParsedNfse,
  dpsXml: string,
): DpsMismatch[] {
  let dps: unknown;
  try {
    dps = xmlNode(parser.parse(dpsXml), "DPS", "infDPS");
  } catch {
    return ["dps_unreadable"];
  }
  const provider = idOf(xmlNode(dps, "prest"));
  const amount = decimalToCents(xmlText(dps, "valores", "vServPrest", "vServ"));
  const issuedAt = instantOf(xmlText(dps, "dhEmi"));
  if (!provider || amount === null || issuedAt === null) {
    return ["dps_unreadable"];
  }
  const customer = idOf(xmlNode(dps, "toma"));

  const mismatches: DpsMismatch[] = [];
  if ((note.dps.providerId ?? note.emitter.id) !== provider) {
    mismatches.push("provider");
  }
  if ((note.customer.id ?? null) !== customer) mismatches.push("customer");
  if (note.amounts.serviceCents !== amount) mismatches.push("amount");
  if (instantOf(note.dps.issuedAt) !== issuedAt) mismatches.push("issued_at");
  return mismatches;
}
