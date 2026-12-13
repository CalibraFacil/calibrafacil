/**
 * EVERYTHING about the national API that did not come from an official,
 * readable document lives in this one module.
 *
 * Official (Manual dos Contribuintes, APIs do Emissor Público Nacional, v1.0,
 * and the documentation pages of gov.br/nfse, read 2026-12-13): the routes
 * (`POST /nfse`, `GET /nfse/{chaveAcesso}`, `GET|HEAD /dps/{id}`,
 * `POST|GET /nfse/{chaveAcesso}/eventos`), that the exchange is JSON carrying
 * the fiscal XML compressed (GZip) and base64-encoded, and the addresses of
 * the documentation pages of each environment.
 *
 * NOT official, because the Swagger pages answer 403 without a client
 * certificate and no public manual prints them:
 *   - the base URLs: derived here from the official documentation addresses by
 *     dropping `/docs/index` (see {@link NATIONAL_BASE_URLS});
 *   - the JSON property names of requests and responses: taken from open-source
 *     clients (github.com/heviane/nfse-nacional-api,
 *     github.com/viniciusstosti/emissor-nfse-nacional, and others listed in
 *     docs/integrations/nfse-research.md);
 *   - the shape of an error list and of the events list.
 *
 * So the reader below is tolerant on purpose: it accepts a property under any
 * of the spellings seen, in any letter case, and never trusts a shape it did
 * not find. The fixtures under `fixtures/national/` are written from those
 * third-party sources, NOT recorded from the live API; `client.live.spec.ts`
 * is the test that will replace them with facts once produção restrita
 * credentials exist. Whatever turns out to differ is corrected here and
 * nowhere else.
 */
import { gunzipSync, gzipSync } from "node:zlib";
import type { NfseEnvironment } from "@calibra-facil/schemas";
import { isRecord } from "@calibra-facil/shared/record";
import type { NfseProviderMessage, NfseRemoteState } from "../provider";

/**
 * Where the Sefin Nacional API of layout v1.02 answers. Inferred from the
 * official documentation addresses (`.../v2/docs/index` in production,
 * `.../API/SefinNacional/docs/index` in produção restrita). An operator can
 * override either with `NFSE_NATIONAL_PRODUCTION_URL` /
 * `NFSE_NATIONAL_RESTRICTED_URL`.
 */
export const NATIONAL_BASE_URLS: Record<NfseEnvironment, string> = {
  production: "https://sefin.nfse.gov.br/v2",
  restricted_production:
    "https://sefin.producaorestrita.nfse.gov.br/API/SefinNacional",
};

export const nationalPaths = {
  nfse: () => "/nfse",
  nfseByKey: (accessKey: string) => `/nfse/${encodeURIComponent(accessKey)}`,
  dpsById: (dpsId: string) => `/dps/${encodeURIComponent(dpsId)}`,
  events: (accessKey: string) =>
    `/nfse/${encodeURIComponent(accessKey)}/eventos`,
};

/** The XML as the API carries it: GZip, then base64. */
export function packXml(xml: string): string {
  return gzipSync(Buffer.from(xml, "utf8")).toString("base64");
}

/** The inverse of {@link packXml}; null when the value is not one. */
export function unpackXml(value: string): string | null {
  try {
    const bytes = Buffer.from(value, "base64");
    // A GZip stream starts with 1f 8b.
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return null;
    return gunzipSync(bytes).toString("utf8");
  } catch {
    return null;
  }
}

/** The JSON a text holds, or null. */
export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** The value of the first of `names` the object has, compared without letter case. */
function pick(source: unknown, names: readonly string[]): unknown {
  if (!isRecord(source)) return undefined;
  const wanted = names.map((name) => name.toLowerCase());
  for (const [key, value] of Object.entries(source)) {
    if (wanted.includes(key.toLowerCase())) return value;
  }
  return undefined;
}

function pickText(source: unknown, names: readonly string[]): string | null {
  const value = pick(source, names);
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

// Property names seen in third-party clients, per meaning.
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

/** The body of `POST /nfse`. */
export function issueRequestBody(dpsXml: string): string {
  return JSON.stringify({ dpsXmlGZipB64: packXml(dpsXml) });
}

/** The body of `POST /nfse/{chave}/eventos`. */
export function eventRequestBody(eventXml: string): string {
  return JSON.stringify({ pedidoRegistroEventoXmlGZipB64: packXml(eventXml) });
}

/**
 * Rule E0014 of Anexo I (official): the DPS identity already produced a note.
 * The code is official; that it comes back in the error list is what the
 * third-party clients show.
 */
export const DUPLICATE_DPS_CODE = "E0014";

/** The XML of a registered event a success body carries, or null. */
export function readEventXml(body: unknown): string | null {
  const packed = pickText(body, EVENT_XML);
  if (!packed) return null;
  return packed.trimStart().startsWith("<") ? packed : unpackXml(packed);
}

/** The NFS-e XML a success body carries, or null. */
export function readNfseXml(body: unknown): string | null {
  const packed = pickText(body, NFSE_XML);
  if (!packed) return null;
  return packed.startsWith("<") ? packed : unpackXml(packed);
}

export function readAccessKey(body: unknown): string | null {
  return pickText(body, ACCESS_KEY);
}

/**
 * The messages of an error body. The manuals describe them as a code and a
 * description (`Codigo` + `Descricao`); a body that carries none yields an
 * empty list, and the caller reports the HTTP status instead.
 */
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
  // A single top-level message (`{ codigo, descricao }`).
  if (messages.length === 0) {
    const code = pickText(body, MESSAGE_CODE);
    const text = pickText(body, MESSAGE_TEXT);
    if (code || text) messages.push({ code: code ?? "", message: text ?? "" });
  }
  return messages;
}

/** Every string in a JSON value, at any depth. */
function strings(value: unknown, found: string[] = []): string[] {
  if (typeof value === "string") found.push(value);
  else if (Array.isArray(value)) for (const item of value) strings(item, found);
  else if (isRecord(value)) {
    for (const item of Object.values(value)) strings(item, found);
  }
  return found;
}

/**
 * Event codes that end a note (Anexo II, sheet "TIPO EVENTOS DE NFSe"): the
 * element of an event is named `e` + its code.
 */
const CANCELLATION_EVENTS = ["101101", "105104", "305101"];
const SUBSTITUTION_EVENTS = ["105102"];

/**
 * What the events of a note say about it. The shape of the list is not
 * documented, so every string of the body is looked at: as XML, or as packed
 * XML, for the element of a cancellation or substitution event.
 */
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
