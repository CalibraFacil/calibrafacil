import { gunzipSync, gzipSync } from "node:zlib";
import type { NfseEnvironment } from "@calibra-facil/schemas";
import { isRecord } from "@calibra-facil/shared/record";
import type { NfseProviderMessage, NfseRemoteState } from "../provider";

export const NATIONAL_BASE_URLS: Record<NfseEnvironment, string> = {
  production: "https://sefin.nfse.gov.br/v2",
  restricted_production:
    "https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional",
};

export const MAX_UNPACKED_BYTES = 4 * 512 * 1024;

export const nationalPaths = {
  nfse: () => "/nfse",
  nfseByKey: (accessKey: string) => `/nfse/${encodeURIComponent(accessKey)}`,
  dpsById: (dpsId: string) => `/dps/${encodeURIComponent(dpsId)}`,
  events: (accessKey: string) =>
    `/nfse/${encodeURIComponent(accessKey)}/eventos`,
};

export function packXml(xml: string): string {
  return gzipSync(Buffer.from(xml, "utf8")).toString("base64");
}

export function unpackXml(value: string): string | null {
  try {
    const bytes = Buffer.from(value, "base64");
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return null;
    return gunzipSync(bytes, {
      maxOutputLength: MAX_UNPACKED_BYTES,
    }).toString("utf8");
  } catch {
    return null;
  }
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function pick(source: unknown, names: readonly string[]): unknown {
  if (!isRecord(source)) return undefined;
  const wanted = new Set(names.map((name) => name.toLowerCase()));
  for (const [key, value] of Object.entries(source)) {
    if (wanted.has(key.toLowerCase())) return value;
  }
  return undefined;
}

function pickText(source: unknown, names: readonly string[]): string | null {
  const value = pick(source, names);
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

const NFSE_XML = ["nfseXmlGZipB64", "nfseXmlGZipBase64", "nfseXml"];
const ACCESS_KEY = ["chaveAcesso", "chNFSe", "chave"];
const ERRORS = ["erros", "erro", "errors"];
const MESSAGE_CODE = ["codigo", "code"];
const MESSAGE_TEXT = ["descricao", "mensagem", "message"];
const MESSAGE_DETAIL = ["complemento", "detalhe"];
const EVENT_XML = [
  "eventoXmlGZipB64",
  "eventoXmlGZipBase64",
  "arquivoXml",
  "xml",
];

export function issueRequestBody(dpsXml: string): string {
  return JSON.stringify({ dpsXmlGZipB64: packXml(dpsXml) });
}

export function eventRequestBody(eventXml: string): string {
  return JSON.stringify({ pedidoRegistroEventoXmlGZipB64: packXml(eventXml) });
}

export const DUPLICATE_DPS_CODE = "E0014";

const RULE_CODE = /^E\d{3,4}$/;

export function isRuleCode(code: string): boolean {
  return RULE_CODE.test(code);
}

export function readEventXml(body: unknown): string | null {
  const packed = pickText(body, EVENT_XML);
  if (!packed) return null;
  return packed.trimStart().startsWith("<") ? packed : unpackXml(packed);
}

export function readNfseXml(body: unknown): string | null {
  const packed = pickText(body, NFSE_XML);
  if (!packed) return null;
  return packed.startsWith("<") ? packed : unpackXml(packed);
}

export function readAccessKey(body: unknown): string | null {
  return pickText(body, ACCESS_KEY);
}

export function readMessages(body: unknown): NfseProviderMessage[] {
  const list = pick(body, ERRORS);
  const entries = Array.isArray(list) ? list : isRecord(list) ? [list] : [];
  const messages: NfseProviderMessage[] = [];
  for (const entry of entries) {
    const code = pickText(entry, MESSAGE_CODE);
    const text = pickText(entry, MESSAGE_TEXT);
    const detail = pickText(entry, MESSAGE_DETAIL);
    if (!code && !text) continue;
    messages.push({
      code: code ?? "",
      message: [text, detail].filter(Boolean).join(" "),
    });
  }
  if (messages.length === 0) {
    const code = pickText(body, MESSAGE_CODE);
    const text = pickText(body, MESSAGE_TEXT);
    if (code || text) messages.push({ code: code ?? "", message: text ?? "" });
  }
  return messages;
}

function strings(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string") found.push(value);
  else if (Array.isArray(value)) for (const item of value) strings(item, found);
  else if (isRecord(value)) {
    for (const item of Object.values(value)) strings(item, found);
  }
  return found;
}

const CANCELLATION_EVENTS = ["101101", "105104", "305101"];
const SUBSTITUTION_EVENTS = ["105102"];

export function readRemoteState(body: unknown): NfseRemoteState {
  const documents = [
    ...strings(pick(body, EVENT_XML) ?? null),
    ...strings(body),
  ].map((value) =>
    value.trimStart().startsWith("<") ? value : unpackXml(value),
  );
  const has = (codes: readonly string[]) =>
    documents.some(
      (xml) =>
        xml !== null &&
        codes.some((code) => new RegExp(`<e${code}[\\s>/]`).test(xml)),
    );
  if (has(SUBSTITUTION_EVENTS)) return "substituted";
  if (has(CANCELLATION_EVENTS)) return "canceled";
  return "authorized";
}
