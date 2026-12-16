import { z } from "zod";
import {
  formatCnpj,
  isValidCnpj,
  normalizeCnpj,
} from "@calibra-facil/shared/cnpj";
import { subdivisionFromBrazilianState } from "@calibra-facil/shared/country";

type CnpjAddress = {
  postalCode: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  locality: string | null;
  city: string | null;
  subdivision: string | null;
};

export type CnpjLookupResult = {
  cnpj: string;
  name: string;
  tradeName: string | null;
  email: string | null;
  phone: string | null;
  status: string | null;
  address: CnpjAddress;
};

export type CnpjLookupOutcome =
  | { status: "ok"; result: CnpjLookupResult }
  | { status: "not-found" }
  | { status: "invalid" }
  | { status: "error" };

const PROVIDER_TIMEOUT_MS = 4000;

function cleanText(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
}

function normalizeWhitespace(value: string | null | undefined): string | null {
  const collapsed = (value ?? "").replace(/\s+/g, " ").trim();
  return collapsed ? collapsed : null;
}

function joinStreet(
  type: string | null | undefined,
  street: string | null | undefined,
): string | null {
  const parts = [cleanText(type), cleanText(street)].filter(
    (part): part is string => part !== null,
  );
  return parts.length ? parts.join(" ") : null;
}

function formatCep(value: string | number | null | undefined): string | null {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length !== 8) return digits ? digits : null;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

function formatPhone(digits: string | null | undefined): string | null {
  const d = String(digits ?? "").replace(/\D/g, "");
  if (d.length < 10) return d ? d : null;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2, d.length === 10 ? 10 : 11);
  return rest.length === 9
    ? `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`
    : `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
}

const OpenCnpjSchema = z.looseObject({
  razao_social: z.string().optional(),
  nome_fantasia: z.string().optional(),
  situacao_cadastral: z.string().optional(),
  tipo_logradouro: z.string().optional(),
  logradouro: z.string().optional(),
  numero: z.string().optional(),
  complemento: z.string().optional(),
  bairro: z.string().optional(),
  cep: z.string().optional(),
  uf: z.string().optional(),
  municipio: z.string().optional(),
  email: z.string().nullish(),
  telefones: z
    .array(
      z.looseObject({
        ddd: z.string().optional(),
        numero: z.string().optional(),
        is_fax: z.boolean().optional(),
      }),
    )
    .optional(),
});

export function mapOpenCnpj(
  raw: unknown,
  cnpj14: string,
): CnpjLookupResult | null {
  const parsed = OpenCnpjSchema.safeParse(raw);
  if (!parsed.success) return null;
  const data = parsed.data;
  const name = cleanText(data.razao_social);
  if (!name) return null;

  const phones = data.telefones ?? [];
  const voice = phones.find((phone) => !phone.is_fax) ?? phones[0];
  const phoneDigits = voice ? `${voice.ddd ?? ""}${voice.numero ?? ""}` : null;

  return {
    cnpj: formatCnpj(cnpj14),
    name,
    tradeName: cleanText(data.nome_fantasia),
    email: cleanText(data.email),
    phone: formatPhone(phoneDigits),
    status: cleanText(data.situacao_cadastral),
    address: {
      postalCode: formatCep(data.cep),
      street: joinStreet(data.tipo_logradouro, data.logradouro),
      number: cleanText(data.numero),
      complement: normalizeWhitespace(data.complemento),
      locality: cleanText(data.bairro),
      city: cleanText(data.municipio),
      subdivision: subdivisionFromBrazilianState(cleanText(data.uf)),
    },
  };
}

const BrasilApiSchema = z.looseObject({
  razao_social: z.string().optional(),
  nome_fantasia: z.string().optional(),
  descricao_situacao_cadastral: z.string().optional(),
  descricao_tipo_de_logradouro: z.string().optional(),
  logradouro: z.string().optional(),
  numero: z.string().optional(),
  complemento: z.string().optional(),
  bairro: z.string().optional(),
  cep: z.union([z.string(), z.number()]).optional(),
  uf: z.string().optional(),
  municipio: z.string().optional(),
  email: z.string().nullish(),
  ddd_telefone_1: z.string().optional(),
});

export function mapBrasilApi(
  raw: unknown,
  cnpj14: string,
): CnpjLookupResult | null {
  const parsed = BrasilApiSchema.safeParse(raw);
  if (!parsed.success) return null;
  const data = parsed.data;
  const name = cleanText(data.razao_social);
  if (!name) return null;

  return {
    cnpj: formatCnpj(cnpj14),
    name,
    tradeName: cleanText(data.nome_fantasia),
    email: cleanText(data.email),
    phone: formatPhone(data.ddd_telefone_1),
    status: cleanText(data.descricao_situacao_cadastral),
    address: {
      postalCode: formatCep(data.cep),
      street: joinStreet(data.descricao_tipo_de_logradouro, data.logradouro),
      number: cleanText(data.numero),
      complement: normalizeWhitespace(data.complemento),
      locality: cleanText(data.bairro),
      city: cleanText(data.municipio),
      subdivision: subdivisionFromBrazilianState(cleanText(data.uf)),
    },
  };
}

type ProviderOutcome =
  | { status: "ok"; result: CnpjLookupResult }
  | { status: "not-found" }
  | { status: "error" };

async function tryProvider(
  url: string,
  map: (raw: unknown) => CnpjLookupResult | null,
): Promise<ProviderOutcome> {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      headers: { accept: "application/json" },
    });
    if (response.status === 404) return { status: "not-found" };
    if (!response.ok) return { status: "error" };
    const result = map(await response.json());
    return result ? { status: "ok", result } : { status: "not-found" };
  } catch {
    return { status: "error" };
  }
}

export async function fetchCnpjRegistration(
  rawCnpj: string,
): Promise<CnpjLookupOutcome> {
  const normalized = normalizeCnpj(rawCnpj);
  if (!isValidCnpj(normalized)) return { status: "invalid" };

  const primary = await tryProvider(
    `https://api.opencnpj.org/${normalized}`,
    (raw) => mapOpenCnpj(raw, normalized),
  );
  if (primary.status === "ok") return primary;

  const fallback = await tryProvider(
    `https://brasilapi.com.br/api/cnpj/v1/${normalized}`,
    (raw) => mapBrasilApi(raw, normalized),
  );
  if (fallback.status === "ok") return fallback;

  if (primary.status === "not-found" || fallback.status === "not-found") {
    return { status: "not-found" };
  }
  return { status: "error" };
}
