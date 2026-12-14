import { request as httpsRequest } from "node:https";
import type { NfseEnvironment } from "@calibra-facil/schemas";
import type { NfseCredential } from "../credential";
import {
  NfseProviderError,
  type NfseDpsLookupOutcome,
  type NfseEventOutcome,
  type NfseEventsOutcome,
  type NfseFetchOutcome,
  type NfseIssueOutcome,
  type NfseProvider,
} from "../provider";
import {
  DUPLICATE_DPS_CODE,
  isRuleCode,
  NATIONAL_BASE_URLS,
  eventRequestBody,
  issueRequestBody,
  nationalPaths,
  parseJson,
  readAccessKey,
  readEventXml,
  readMessages,
  readNfseXml,
  readRemoteState,
} from "./wire";
import { trimTrailingSlashes } from "@calibra-facil/shared/public-urls";

export type NationalRequest = {
  method: "GET" | "POST" | "HEAD";
  url: string;
  body?: string;
  timeoutMs: number;
};

export type NationalResponse = { status: number; body: string };

export type TlsIdentity = Pick<
  NfseCredential,
  "certificatePem" | "privateKeyPem" | "chainPems"
>;

export type NationalTransport = (
  request: NationalRequest,
  identity: TlsIdentity,
) => Promise<NationalResponse>;

const MAX_RESPONSE_BYTES = 1024 * 1024;

const DEFAULT_TIMEOUT_MS = 30_000;

export function createHttpsTransport(
  options: { trustedRootsPem?: string } = {},
): NationalTransport {
  return (request, identity) =>
    new Promise<NationalResponse>((resolve, reject) => {
      const url = new URL(request.url);
      if (url.protocol !== "https:") {
        reject(
          new Error(
            `The national API is called over https only: ${url.protocol}`,
          ),
        );
        return;
      }
      const outgoing = httpsRequest(
        {
          method: request.method,
          hostname: url.hostname,
          port: url.port || 443,
          path: `${url.pathname}${url.search}`,
          cert: [identity.certificatePem, ...identity.chainPems].join("\n"),
          key: identity.privateKeyPem,
          ...(options.trustedRootsPem ? { ca: options.trustedRootsPem } : {}),
          headers: {
            accept: "application/json",
            ...(request.body === undefined
              ? {}
              : {
                  "content-type": "application/json",
                  "content-length": Buffer.byteLength(request.body),
                }),
          },
          timeout: request.timeoutMs,
        },
        (response) => {
          const chunks: Buffer[] = [];
          let size = 0;
          response.on("data", (chunk: Buffer) => {
            size += chunk.length;
            if (size > MAX_RESPONSE_BYTES) {
              outgoing.destroy(new Error("The response is larger than 1 MB"));
              return;
            }
            chunks.push(chunk);
          });
          response.on("end", () => {
            resolve({
              status: response.statusCode ?? 0,
              body: Buffer.concat(chunks).toString("utf8"),
            });
          });
          response.on("error", reject);
        },
      );
      outgoing.on("timeout", () => {
        outgoing.destroy(new Error(`No answer in ${request.timeoutMs} ms`));
      });
      outgoing.on("error", reject);
      if (request.body !== undefined) outgoing.write(request.body);
      outgoing.end();
    });
}

export const httpsTransport: NationalTransport = createHttpsTransport();

export type NationalProviderOptions = {
  credential: TlsIdentity;
  baseUrls?: Partial<Record<NfseEnvironment, string>>;
  transport?: NationalTransport;
  timeoutMs?: number;
};

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const SERVER_TRUST_CODES = new Set([
  "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "CERT_HAS_EXPIRED",
  "CERT_NOT_YET_VALID",
  "CERT_UNTRUSTED",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "HOSTNAME_MISMATCH",
]);

function errorCode(error: unknown): string {
  return typeof error === "object" && error !== null
    ? String(Reflect.get(error, "code") ?? "")
    : "";
}

function isServerTrustFailure(error: unknown): boolean {
  return SERVER_TRUST_CODES.has(errorCode(error));
}

function isCredentialFailure(error: unknown): boolean {
  if (isServerTrustFailure(error)) return false;
  const code = errorCode(error);
  return (
    /ALERT_(BAD_CERTIFICATE|UNSUPPORTED_CERTIFICATE|CERTIFICATE_REVOKED|CERTIFICATE_EXPIRED|CERTIFICATE_UNKNOWN|CERTIFICATE_REQUIRED|UNKNOWN_CA|ACCESS_DENIED)/i.test(
      code,
    ) ||
    /alert (bad certificate|unsupported certificate|certificate revoked|certificate expired|certificate unknown|certificate required|unknown ca|access denied)/i.test(
      describe(error),
    )
  );
}

export function createNationalNfseProvider(
  options: NationalProviderOptions,
): NfseProvider {
  const transport = options.transport ?? httpsTransport;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const baseUrl = (environment: NfseEnvironment) =>
    trimTrailingSlashes(
      options.baseUrls?.[environment] ?? NATIONAL_BASE_URLS[environment],
    );

  async function call(
    environment: NfseEnvironment,
    method: NationalRequest["method"],
    path: string,
    body?: string,
  ): Promise<{ status: number; json: unknown; text: string }> {
    let response: NationalResponse;
    try {
      response = await transport(
        { method, url: `${baseUrl(environment)}${path}`, body, timeoutMs },
        options.credential,
      );
    } catch (error) {
      const credential = isCredentialFailure(error);
      if (isServerTrustFailure(error)) {
        throw new NfseProviderError({
          failure: "server_trust",
          retryable: true,
          message: `O certificado do servidor do sistema nacional não pôde ser validado (${errorCode(error)}): ${describe(error)}. É um problema do servidor ou das raízes confiáveis desta instalação, não do certificado do laboratório.`,
          cause: error,
        });
      }
      throw new NfseProviderError({
        failure: credential ? "credential" : "transport",
        retryable: !credential,
        message: credential
          ? `O sistema nacional não aceitou o certificado na conexão: ${describe(error)}`
          : `Não foi possível falar com o sistema nacional da NFS-e: ${describe(error)}`,
        cause: error,
      });
    }
    return {
      status: response.status,
      json: parseJson(response.body),
      text: response.body,
    };
  }

  function failure(
    answer: { status: number; json: unknown },
    doing: string,
  ): NfseProviderError {
    const messages = readMessages(answer.json);
    const said = messages
      .map((message) =>
        [message.code, message.message].filter(Boolean).join(": "),
      )
      .join("; ");
    const suffix = said ? ` (${said})` : "";
    if (answer.status === 401 || answer.status === 403) {
      return new NfseProviderError({
        failure: "credential",
        retryable: false,
        status: answer.status,
        messages,
        message: `O sistema nacional recusou o certificado ao ${doing}: HTTP ${answer.status}${suffix}`,
      });
    }
    if (answer.status === 429 || answer.status >= 500) {
      return new NfseProviderError({
        failure: "unavailable",
        retryable: true,
        status: answer.status,
        messages,
        message: `O sistema nacional está indisponível ao ${doing}: HTTP ${answer.status}${suffix}`,
      });
    }
    return new NfseProviderError({
      failure: "unexpected_response",
      retryable: false,
      status: answer.status,
      messages,
      message: `Resposta inesperada do sistema nacional ao ${doing}: HTTP ${answer.status}${suffix}`,
    });
  }

  function refusalOf(answer: { status: number; json: unknown }) {
    if (answer.status < 400 || answer.status >= 500) return null;
    if (answer.status === 401 || answer.status === 403) return null;
    if (answer.status === 429) return null;
    const messages = readMessages(answer.json);
    return messages.some((message) => isRuleCode(message.code))
      ? messages
      : null;
  }

  return {
    id: "national",

    async issue({ environment, dpsXml }): Promise<NfseIssueOutcome> {
      const answer = await call(
        environment,
        "POST",
        nationalPaths.nfse(),
        issueRequestBody(dpsXml),
      );
      if (answer.status >= 200 && answer.status < 300) {
        const nfseXml = readNfseXml(answer.json);
        if (!nfseXml) throw failure(answer, "ler a NFS-e autorizada");
        return { kind: "authorized", nfseXml };
      }
      const messages = refusalOf(answer);
      if (!messages) throw failure(answer, "enviar a DPS");
      return messages.some((message) => message.code === DUPLICATE_DPS_CODE)
        ? { kind: "duplicate", messages }
        : { kind: "rejected", messages };
    },

    async findByDpsId({ environment, dpsId }): Promise<NfseDpsLookupOutcome> {
      const answer = await call(
        environment,
        "GET",
        nationalPaths.dpsById(dpsId),
      );
      if (answer.status === 404) return { kind: "not_found" };
      if (answer.status < 200 || answer.status >= 300) {
        throw failure(answer, "consultar a DPS");
      }
      const accessKey = readAccessKey(answer.json);
      if (!accessKey) throw failure(answer, "ler a chave de acesso da DPS");
      return { kind: "found", accessKey };
    },

    async registerEvent({
      environment,
      accessKey,
      eventXml,
    }): Promise<NfseEventOutcome> {
      const answer = await call(
        environment,
        "POST",
        nationalPaths.events(accessKey),
        eventRequestBody(eventXml),
      );
      if (answer.status >= 200 && answer.status < 300) {
        return { kind: "registered", eventXml: readEventXml(answer.json) };
      }
      const messages = refusalOf(answer);
      if (!messages) throw failure(answer, "registrar o evento da NFS-e");
      return { kind: "rejected", messages };
    },

    async fetchByAccessKey({
      environment,
      accessKey,
    }): Promise<NfseFetchOutcome> {
      const answer = await call(
        environment,
        "GET",
        nationalPaths.nfseByKey(accessKey),
      );
      if (answer.status === 404) return { kind: "not_found" };
      if (answer.status < 200 || answer.status >= 300) {
        throw failure(answer, "consultar a NFS-e");
      }
      const nfseXml =
        readNfseXml(answer.json) ??
        (answer.text.trimStart().startsWith("<") ? answer.text : null);
      if (!nfseXml) throw failure(answer, "ler a NFS-e consultada");
      return { kind: "found", nfseXml };
    },

    async fetchRemoteState({
      environment,
      accessKey,
    }): Promise<NfseEventsOutcome> {
      let answer: Awaited<ReturnType<typeof call>>;
      try {
        answer = await call(
          environment,
          "GET",
          nationalPaths.events(accessKey),
        );
      } catch (error) {
        return { kind: "unknown", reason: describe(error) };
      }
      if (answer.status === 404) return { kind: "known", state: "authorized" };
      if (answer.status < 200 || answer.status >= 300 || answer.json === null) {
        return {
          kind: "unknown",
          reason: `HTTP ${answer.status} ao consultar os eventos da NFS-e`,
        };
      }
      return { kind: "known", state: readRemoteState(answer.json) };
    },
  };
}
