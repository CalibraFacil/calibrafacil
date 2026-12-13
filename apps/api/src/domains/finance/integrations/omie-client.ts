import {
  isRecord,
  toRecord,
  toRecordArray,
} from "@calibra-facil/shared/record";
import { OMIE_API_BASE_URL } from "@calibra-facil/shared";

/**
 * The transport to Omie's API (https://app.omie.com.br/api/v1/<resource>/).
 *
 * Every call is a POST of `{call, app_key, app_secret, param: [ {…} ]}`; the
 * credentials travel in the body. Omie answers a failure with a SOAP-style
 * fault (`faultstring`, `faultcode`), usually as HTTP 500, and limits each
 * IP + app key + method to 240 calls a minute and 4 at once, refuses a
 * repeated identical call inside 60 s ("consumo redundante") and blocks the
 * method for 30 minutes (HTTP 425) after ten failing calls. So the client:
 *  - runs one call at a time per app key in this process, `minIntervalMs`
 *    apart (`OmiePacer`);
 *  - retries only what Omie says will pass later (rate limit, instability),
 *    twice, with backoff;
 *  - classifies every failure (`OmieApiError.kind`) so the caller can stop a
 *    run on a block or a refused credential instead of feeding the block.
 * See docs/integrations/omie.md.
 */

const OMIE_MIN_REQUEST_INTERVAL_MS = 350;
const OMIE_REQUEST_TIMEOUT_MS = 30_000;
const OMIE_RETRY_DELAYS_MS = [2_000, 5_000] as const;

export type OmieErrorKind =
  | "auth"
  | "rate_limited"
  | "redundant"
  | "blocked"
  | "addon_missing"
  | "not_found"
  | "duplicate"
  | "validation"
  | "unavailable";

export class OmieApiError extends Error {
  readonly kind: OmieErrorKind;
  readonly status: number;
  readonly faultCode: string | null;
  readonly retryable: boolean;
  readonly code: string;

  constructor(params: {
    kind: OmieErrorKind;
    status: number;
    message: string;
    faultCode?: string | null;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = "OmieApiError";
    this.kind = params.kind;
    this.status = params.status;
    this.faultCode = params.faultCode ?? null;
    this.retryable = params.retryable ?? false;
    // The sync item's `last_error_code` (sync-run.ts reads `code`).
    this.code = `OMIE_${params.kind.toUpperCase()}`;
  }
}

export function isOmieApiError(error: unknown): error is OmieApiError {
  return error instanceof OmieApiError;
}

/** A failure that must stop the whole run (or poll), not just one record. */
export function isOmieRunStoppingError(error: unknown) {
  return (
    isOmieApiError(error) &&
    (error.kind === "auth" ||
      error.kind === "blocked" ||
      error.kind === "addon_missing")
  );
}

function stripErrorPrefix(message: string) {
  return message.replace(/^\s*ERROR:\s*/i, "").trim();
}

function normalizeForMatch(message: string) {
  return message.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * What a failed Omie answer means. `status` is the HTTP status, `body` the
 * parsed body (a fault object, text or null).
 */
export function classifyOmieFailure(params: {
  status: number;
  body: unknown;
}): OmieApiError {
  const record = toRecord(params.body);
  const faultString =
    typeof record.faultstring === "string" ? record.faultstring : null;
  const faultCode =
    typeof record.faultcode === "string" ? record.faultcode : null;
  const text =
    faultString ??
    (typeof params.body === "string" && params.body.trim()
      ? params.body.trim().slice(0, 500)
      : null);
  const message = text ? stripErrorPrefix(text) : null;
  const match = normalizeForMatch(`${message ?? ""} ${faultCode ?? ""}`);

  if (params.status === 425 || /bloquead|consumo indevido/.test(match)) {
    return new OmieApiError({
      kind: "blocked",
      status: params.status,
      faultCode,
      message: `O Omie bloqueou temporariamente as chamadas deste aplicativo (até 30 minutos): ${message ?? "consumo indevido"}`,
    });
  }
  if (/redundan/.test(match)) {
    return new OmieApiError({
      kind: "redundant",
      status: params.status,
      faultCode,
      message:
        `O Omie recusou uma chamada repetida em menos de 60 segundos; ela será refeita na próxima execução. ${message ?? ""}`.trim(),
    });
  }
  if (
    params.status === 429 ||
    /too many requests|aguarde|limite de (requisic|consumo)/.test(match)
  ) {
    return new OmieApiError({
      kind: "rate_limited",
      status: params.status,
      faultCode,
      retryable: true,
      message: `Limite de chamadas do Omie atingido: ${message ?? "too many requests"}`,
    });
  }
  if (params.status === 406 || params.status === 204) {
    return new OmieApiError({
      kind: "addon_missing",
      status: params.status,
      faultCode,
      message:
        "A API do Omie não está contratada ou ativa para este aplicativo. Ative o add-on de API no Omie.",
    });
  }
  if (
    params.status === 401 ||
    params.status === 403 ||
    /app_?key|app_?secret|chave de acesso|aplicativo (nao|inexistente|invalido)/.test(
      match,
    )
  ) {
    return new OmieApiError({
      kind: "auth",
      status: params.status,
      faultCode,
      message: `O Omie recusou a app key / app secret: ${message ?? "credenciais inválidas"}`,
    });
  }
  if (/ja (cadastrad|existe)/.test(match)) {
    return new OmieApiError({
      kind: "duplicate",
      status: params.status,
      faultCode,
      message: message ?? "Registro já cadastrado no Omie",
    });
  }
  if (/nao (cadastrad|encontrad|existe|localizad)/.test(match)) {
    return new OmieApiError({
      kind: "not_found",
      status: params.status,
      faultCode,
      message: message ?? "Registro não encontrado no Omie",
    });
  }
  if (message) {
    const byeBye = /proto_byebye/.test(match);
    // A fault with a message is Omie's answer about the data; a 5xx without
    // one is instability (retry). PROTO_BYEBYE may have been partially
    // processed: never blindly resent.
    if (byeBye) {
      return new OmieApiError({
        kind: "unavailable",
        status: params.status,
        faultCode,
        message: `O Omie interrompeu a chamada (PROTO_BYEBYE); confira o registro no Omie antes de reenviar. ${message}`,
      });
    }
    return new OmieApiError({
      kind: "validation",
      status: params.status,
      faultCode,
      message,
    });
  }
  return new OmieApiError({
    kind: "unavailable",
    status: params.status,
    faultCode,
    retryable: params.status >= 500 || params.status === 0,
    message: `O Omie respondeu ${params.status} sem detalhes`,
  });
}

/**
 * One call at a time per key (an Omie app key), at least `minIntervalMs`
 * apart. Shared by every client of the process, so two runs of the same lab do
 * not double the rate.
 */
export class OmiePacer {
  private readonly chains = new Map<string, Promise<void>>();
  private readonly lastCallAt = new Map<string, number>();

  constructor(
    private readonly options: {
      now?: () => number;
      sleep?: (ms: number) => Promise<void>;
    } = {},
  ) {}

  private now() {
    return this.options.now ? this.options.now() : Date.now();
  }

  private sleep(ms: number) {
    return this.options.sleep
      ? this.options.sleep(ms)
      : new Promise<void>((resolve) => setTimeout(resolve, ms));
  }

  async run<T>(
    key: string,
    minIntervalMs: number,
    task: () => Promise<T>,
  ): Promise<T> {
    const previous = this.chains.get(key) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    this.chains.set(key, chained);

    await previous;
    try {
      const last = this.lastCallAt.get(key);
      if (last !== undefined) {
        const wait = last + minIntervalMs - this.now();
        if (wait > 0) await this.sleep(wait);
      }
      this.lastCallAt.set(key, this.now());
      return await task();
    } finally {
      release();
      if (this.chains.get(key) === chained) this.chains.delete(key);
    }
  }
}

const sharedPacer = new OmiePacer();

export type OmieCredentials = { appKey: string; appSecret: string };

export type OmieClientOptions = OmieCredentials & {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  minRequestIntervalMs?: number;
  pacer?: OmiePacer;
  sleep?: (ms: number) => Promise<void>;
  retryDelaysMs?: readonly number[];
};

type OmiePage<T> = {
  page: number;
  totalPages: number;
  totalRecords: number;
  items: T[];
};

function readNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (
    typeof value === "string" &&
    value.trim() &&
    Number.isFinite(Number(value))
  ) {
    return Number(value);
  }
  return null;
}

/** Omie's own id of a write answer, as text (`codigo_*_omie`, `nCod*`). */
export function readOmieId(record: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = readNumber(record[key]);
    if (value !== null && value > 0) return String(Math.trunc(value));
  }
  return null;
}

/** A write answer's status: "0" is success; anything else carries the reason. */
function assertWriteSucceeded(answer: Record<string, unknown>) {
  const status =
    answer.codigo_status ?? answer.cCodStatus ?? answer.status ?? null;
  if (status === null || status === undefined || String(status) === "0") {
    return;
  }
  const description =
    answer.descricao_status ?? answer.cDescStatus ?? answer.descricao ?? null;
  throw classifyOmieFailure({
    status: 200,
    body: {
      faultstring:
        typeof description === "string" && description.trim()
          ? description
          : `Omie respondeu status ${String(status)}`,
    },
  });
}

function readPage<T>(
  answer: Record<string, unknown>,
  arrayKey: string,
  map: (item: Record<string, unknown>) => T,
): OmiePage<T> {
  return {
    page: readNumber(answer.pagina ?? answer.nPagina) ?? 1,
    totalPages: readNumber(answer.total_de_paginas ?? answer.nTotPaginas) ?? 1,
    totalRecords:
      readNumber(answer.total_de_registros ?? answer.nTotRegistros) ?? 0,
    items: toRecordArray(answer[arrayKey]).map(map),
  };
}

export class OmieClient {
  private readonly appKey: string;
  private readonly appSecret: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly minIntervalMs: number;
  private readonly pacer: OmiePacer;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly retryDelaysMs: readonly number[];

  constructor(options: OmieClientOptions) {
    this.appKey = options.appKey;
    this.appSecret = options.appSecret;
    this.baseUrl = (options.baseUrl ?? OMIE_API_BASE_URL).replace(/\/+$/, "");
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.minIntervalMs =
      options.minRequestIntervalMs ?? OMIE_MIN_REQUEST_INTERVAL_MS;
    this.pacer = options.pacer ?? sharedPacer;
    this.sleep =
      options.sleep ??
      ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    this.retryDelaysMs = options.retryDelaysMs ?? OMIE_RETRY_DELAYS_MS;
  }

  /** One Omie method call; resolves to the answer object. */
  async call(
    resource: string,
    method: string,
    param: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    const url = `${this.baseUrl}/${resource.replace(/^\/+|\/+$/g, "")}/`;
    const body = JSON.stringify({
      call: method,
      app_key: this.appKey,
      app_secret: this.appSecret,
      param: [param],
    });

    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.pacer.run(this.appKey, this.minIntervalMs, () =>
          this.send(url, body),
        );
      } catch (error) {
        const delay = this.retryDelaysMs[attempt];
        if (isOmieApiError(error) && error.retryable && delay !== undefined) {
          await this.sleep(delay);
          continue;
        }
        throw error;
      }
    }
  }

  private async send(url: string, body: string) {
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body,
        signal: AbortSignal.timeout(OMIE_REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      throw new OmieApiError({
        kind: "unavailable",
        status: 0,
        retryable: true,
        message: `Falha de rede ao chamar o Omie: ${error instanceof Error ? error.message : String(error)}`,
      });
    }

    const text = await response.text().catch(() => "");
    let parsed: unknown = text;
    if (text.trim().startsWith("{") || text.trim().startsWith("[")) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    if (!response.ok || (isRecord(parsed) && "faultstring" in parsed)) {
      throw classifyOmieFailure({ status: response.status, body: parsed });
    }
    if (!isRecord(parsed)) {
      throw classifyOmieFailure({
        status: response.status === 200 ? 502 : response.status,
        body: null,
      });
    }
    return parsed;
  }

  // -- geral/empresas ------------------------------------------------------

  async listCompanies() {
    const answer = await this.call("geral/empresas", "ListarEmpresas", {
      pagina: 1,
      registros_por_pagina: 50,
    });
    return readPage(answer, "empresas_cadastro", (item) => ({
      id: readOmieId(item, "codigo_empresa"),
      name:
        (typeof item.razao_social === "string" && item.razao_social) ||
        (typeof item.nome_fantasia === "string" && item.nome_fantasia) ||
        null,
      cnpj: typeof item.cnpj === "string" ? item.cnpj : null,
    }));
  }

  // -- geral/clientes ------------------------------------------------------

  async upsertCustomer(cliente: Record<string, unknown>) {
    const answer = await this.call("geral/clientes", "UpsertCliente", cliente);
    assertWriteSucceeded(answer);
    return {
      id: readOmieId(answer, "codigo_cliente_omie"),
      integrationCode:
        typeof answer.codigo_cliente_integracao === "string"
          ? answer.codigo_cliente_integracao
          : null,
    };
  }

  // -- servicos/servico ----------------------------------------------------

  async upsertService(servico: Record<string, unknown>) {
    const answer = await this.call(
      "servicos/servico",
      "UpsertCadastroServico",
      servico,
    );
    assertWriteSucceeded(answer);
    return { id: readOmieId(answer, "nCodServ") };
  }

  // -- servicos/os ---------------------------------------------------------

  async createServiceOrder(os: Record<string, unknown>) {
    const answer = await this.call("servicos/os", "IncluirOS", os);
    assertWriteSucceeded(answer);
    return {
      id: readOmieId(answer, "nCodOS"),
      number: typeof answer.cNumOS === "string" ? answer.cNumOS : null,
    };
  }

  async getServiceOrderByIntegrationCode(integrationCode: string) {
    const answer = await this.call("servicos/os", "ConsultarOS", {
      cCodIntOS: integrationCode,
    });
    const header = toRecord(answer.Cabecalho);
    return {
      id: readOmieId(header, "nCodOS"),
      number: typeof header.cNumOS === "string" ? header.cNumOS : null,
    };
  }

  // -- financas/contareceber -----------------------------------------------

  async upsertReceivable(lancamento: Record<string, unknown>) {
    const answer = await this.call(
      "financas/contareceber",
      "UpsertContaReceber",
      lancamento,
    );
    assertWriteSucceeded(answer);
    return { id: readOmieId(answer, "codigo_lancamento_omie") };
  }

  async getReceivableByIntegrationCode(integrationCode: string) {
    return this.call("financas/contareceber", "ConsultarContaReceber", {
      codigo_lancamento_integracao: integrationCode,
    });
  }

  async listReceivables(params: {
    page: number;
    pageSize: number;
    changedFrom: string;
    changedTo: string;
  }) {
    const answer = await this.call(
      "financas/contareceber",
      "ListarContasReceber",
      {
        pagina: params.page,
        registros_por_pagina: Math.min(Math.max(params.pageSize, 1), 100),
        apenas_importado_api: "N",
        filtrar_por_data_de: params.changedFrom,
        filtrar_por_data_ate: params.changedTo,
        filtrar_apenas_alteracao: "S",
      },
    );
    return readPage(answer, "conta_receber_cadastro", (item) => item);
  }

  // -- reference data ------------------------------------------------------

  async listRevenueCategories() {
    const answer = await this.call("geral/categorias", "ListarCategorias", {
      pagina: 1,
      registros_por_pagina: 100,
      filtrar_apenas_ativo: "S",
      filtrar_por_tipo: "R",
    });
    return readPage(answer, "categoria_cadastro", (item) => item);
  }

  async listAccounts() {
    const answer = await this.call(
      "geral/contacorrente",
      "ListarContasCorrentes",
      { pagina: 1, registros_por_pagina: 100, filtrar_apenas_ativo: "S" },
    );
    return readPage(answer, "ListarContasCorrentes", (item) => item);
  }
}
