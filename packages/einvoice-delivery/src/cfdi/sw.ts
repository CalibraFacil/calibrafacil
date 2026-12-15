import { cfdiVerificationUrl } from "@calibra-facil/shared/clearance";
import type { SwSapienConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { isRecord } from "@calibra-facil/shared/record";
import {
  multipartBody,
  providerRequest,
  recordField,
  requireSecret,
  stringField,
  type ProviderErrorReading,
} from "../http";
import {
  DeliveryError,
  NO_CHANGE,
  type CancellationRequest,
  type CancellationResult,
  type DeliveryAdapter,
  type DeliveryContext,
  type OutgoingDocument,
  type RemoteStatus,
  type SendResult,
} from "../types";
import { localTimestamp, signCfdi, zonedToUtc } from "./draft";
import type { CfdiDraft } from "./model";
import { querySatStatus, satExpression } from "./sat-status";

const SW_BASE_URLS = {
  sandbox: {
    services: "https://services.test.sw.com.mx",
    api: "https://api.test.sw.com.mx",
  },
  production: {
    services: "https://services.sw.com.mx",
    api: "https://api.sw.com.mx",
  },
} as const;

type Context = DeliveryContext<SwSapienConnectionConfig>;

const CERTIFICATE_CODES = new Set(["303", "304", "305", "306", "308"]);
const CREDENTIAL_CODES = new Set([
  "AU2000",
  "AU2002",
  "AU4000",
  "AU4101",
  "S2102",
]);

function readSwError(json: unknown, text: string): ProviderErrorReading {
  const message = stringField(json, "message") ?? text.slice(0, 300);
  const detail = stringField(json, "messageDetail");
  const code = /^\s*([A-Z0-9]+)\s+-\s+/.exec(message)?.[1] ?? null;
  return {
    providerCode: code,
    message: [message, detail].filter(Boolean).join(" — ") || null,
  };
}

function classify(error: unknown): never {
  if (error instanceof DeliveryError && error.providerCode) {
    const code = error.providerCode;
    if (CERTIFICATE_CODES.has(code)) {
      throw new DeliveryError({
        code: "certificate_invalid",
        providerCode: code,
        message: error.message,
        httpStatus: error.httpStatus,
      });
    }
    if (CREDENTIAL_CODES.has(code)) {
      throw new DeliveryError({
        code: "credentials_rejected",
        providerCode: code,
        message: error.message,
        httpStatus: error.httpStatus,
      });
    }
    if (code === "AU2001" || code === "S2000") {
      throw new DeliveryError({
        code: "configuration",
        providerCode: code,
        message: error.message,
        httpStatus: error.httpStatus,
      });
    }
  }
  throw error;
}

type SwSecret = { token: string } | { user: string; password: string };

function parseSecret(context: Context): SwSecret {
  const raw = requireSecret(context.secret);
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  const token = stringField(parsed, "token");
  const user = stringField(parsed, "user");
  const password =
    isRecord(parsed) && typeof parsed.password === "string"
      ? parsed.password
      : null;
  if (context.config.authMode === "user_password" && user && password) {
    return { user, password };
  }
  if (token) return { token };
  if (context.config.authMode === "token") return { token: raw.trim() };
  throw new DeliveryError({
    code: "configuration",
    message: "The SW Sapien credential is incomplete.",
  });
}

async function bearer(context: Context): Promise<string> {
  const secret = parseSecret(context);
  if ("token" in secret) return secret.token;
  const response = await providerRequest(
    context.fetch,
    `${SW_BASE_URLS[context.environment].services}/v2/security/authenticate`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ user: secret.user, password: secret.password }),
    },
    readSwError,
  ).catch(classify);
  const token = stringField(recordField(response.json, "data"), "token");
  if (!token) {
    throw new DeliveryError({
      code: "credentials_rejected",
      message: "SW Sapien returned no token.",
    });
  }
  return token;
}

function isCfdiDraft(value: unknown): value is CfdiDraft {
  return (
    isRecord(value) &&
    (value.kind === "I" || value.kind === "E" || value.kind === "P") &&
    Array.isArray(value.concepts) &&
    isRecord(value.issuer) &&
    isRecord(value.receiver)
  );
}

function draftOf(document: OutgoingDocument): CfdiDraft {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(document.payload);
  } catch {
    parsed = null;
  }
  if (!isCfdiDraft(parsed)) {
    throw new DeliveryError({
      code: "configuration",
      message: "The CFDI draft is unreadable.",
    });
  }
  return parsed;
}

function stampedClearance(
  context: Context,
  draft: CfdiDraft,
  data: Record<string, unknown> | null,
  sello: string,
) {
  const uuid = stringField(data, "uuid");
  const cfdi = stringField(data, "cfdi");
  const stampedAt = stringField(data, "fechaTimbrado");
  if (!uuid) {
    throw new DeliveryError({
      code: "unknown",
      message: "SW Sapien stamped no UUID.",
    });
  }
  const seal = stringField(data, "selloCFDI") ?? sello;
  return {
    uuid: uuid.toUpperCase(),
    clearance: {
      number: uuid.toUpperCase(),
      at: stampedAt ? zonedToUtc(stampedAt, context.config.timeZone) : null,
      receipt: cfdi,
      verificationUrl: cfdiVerificationUrl({
        uuid,
        issuerRfc: draft.issuer.rfc,
        receiverRfc: draft.receiver.rfc,
        totalCents: draft.kind === "P" ? 0 : draft.totalCents,
        seal,
      }),
    },
  };
}

async function send(
  context: Context,
  document: OutgoingDocument,
): Promise<SendResult> {
  const signer = context.signer;
  if (!signer) {
    throw new DeliveryError({
      code: "certificate_invalid",
      message: "The unit has no seal certificate (CSD).",
    });
  }
  const draft = draftOf(document);
  const now = (context.now ?? (() => new Date()))();
  const signed = signCfdi(
    draft,
    signer,
    localTimestamp(new Date(now.getTime() - 60_000), context.config.timeZone),
  );
  const token = await bearer(context);
  const boundary = `----cf${now.getTime().toString(36)}`;
  const body = multipartBody(
    [
      {
        name: "xml",
        contentType: "text/xml",
        fileName: document.fileName,
        value: signed.xml,
      },
    ],
    boundary,
  );
  const response = await providerRequest(
    context.fetch,
    `${SW_BASE_URLS[context.environment].services}/cfdi33/stamp/v4`,
    {
      method: "POST",
      headers: {
        authorization: `bearer ${token}`,
        "content-type": body.contentType,
      },
      body: body.body,
    },
    readSwError,
    { allow: [400] },
  ).catch(classify);
  const data = recordField(response.json, "data");
  const reading = readSwError(response.json, response.text);
  const previous = reading.providerCode === "307" && data !== null;
  if (response.status === 400 && !previous) {
    classify(
      new DeliveryError({
        code: "document_rejected",
        providerCode: reading.providerCode ?? "HTTP 400",
        message: reading.message ?? "SW Sapien refused the CFDI.",
        httpStatus: 400,
      }),
    );
  }
  const stamped = stampedClearance(context, draft, data, signed.sello);
  return {
    reference: stamped.uuid,
    status: "CLEARED",
    providerStatus: previous ? "Timbre previo" : "Timbrado",
    payloadAsSent: signed.xml,
    clearance: stamped.clearance,
  };
}

async function status(
  context: Context,
  verificationUrl: string | null,
): Promise<RemoteStatus> {
  const expression = verificationUrl ? satExpression(verificationUrl) : null;
  if (!expression) return NO_CHANGE;
  const sat = await querySatStatus(context.fetch, expression);
  const label = [sat.state, sat.cancellable, sat.cancellationStatus]
    .filter(Boolean)
    .join(" · ");
  if (sat.state === "Cancelado") {
    return {
      status: "CANCELLED",
      providerStatus: label,
      providerStatusCode: sat.state,
      reason: sat.cancellationStatus || null,
      at: null,
    };
  }
  if (sat.cancellationStatus === "Solicitud rechazada") {
    return {
      status: "CLEARED",
      providerStatus: label,
      providerStatusCode: sat.cancellationStatus,
      reason: "El receptor rechazó la cancelación.",
      at: null,
    };
  }
  return {
    ...NO_CHANGE,
    providerStatus: label || null,
    providerStatusCode: sat.code || null,
  };
}

function acuseStatus(acuse: string): string | null {
  return /<EstatusUUID>([^<]+)<\/EstatusUUID>/.exec(acuse)?.[1]?.trim() ?? null;
}

const ACUSE_TEXT: Readonly<Record<string, string>> = {
  "201": "Solicitud de cancelación recibida",
  "202": "Previamente cancelado",
  "203": "No corresponde el RFC del emisor",
  "205": "UUID no existe",
};

export async function cancel(
  context: Context,
  request: CancellationRequest,
): Promise<CancellationResult> {
  const signer = context.signer;
  if (!signer) {
    throw new DeliveryError({
      code: "certificate_invalid",
      message: "The unit has no seal certificate (CSD).",
    });
  }
  const token = await bearer(context);
  const response = await providerRequest(
    context.fetch,
    `${SW_BASE_URLS[context.environment].services}/cfdi33/cancel/csd`,
    {
      method: "POST",
      headers: {
        authorization: `bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        uuid: request.clearanceNumber.toLowerCase(),
        password: signer.keyPassword,
        rfc: context.config.rfc,
        motivo: request.reason,
        ...(request.replacement
          ? { folioSustitucion: request.replacement.toLowerCase() }
          : {}),
        b64Cer: signer.certificateBase64,
        b64Key: signer.keyBase64,
      }),
    },
    readSwError,
  ).catch((error: unknown) => {
    if (error instanceof DeliveryError && error.code === "document_rejected") {
      throw new DeliveryError({
        code: "cancellation_rejected",
        providerCode: error.providerCode,
        message: error.message,
        httpStatus: error.httpStatus,
      });
    }
    return classify(error);
  });
  const acuse = stringField(recordField(response.json, "data"), "acuse") ?? "";
  const code = acuseStatus(acuse);
  if (code === "201" || code === "202") {
    return {
      status: code === "202" ? "CANCELLED" : "CANCEL_REQUESTED",
      providerStatus: ACUSE_TEXT[code] ?? code,
      providerStatusCode: code,
      receipt: acuse,
    };
  }
  throw new DeliveryError({
    code: "cancellation_rejected",
    providerCode: code ? `EstatusUUID ${code}` : null,
    message:
      (code ? ACUSE_TEXT[code] : null) ??
      "The SAT did not accept the cancellation.",
  });
}

export const swSapienAdapter: DeliveryAdapter<SwSapienConnectionConfig> = {
  provider: "sw_sapien",
  async verify(context) {
    const token = await bearer(context);
    const response = await providerRequest(
      context.fetch,
      `${SW_BASE_URLS[context.environment].api}/management/v2/api/users/balance`,
      { method: "GET", headers: { authorization: `bearer ${token}` } },
      readSwError,
    ).catch(classify);
    const data = recordField(response.json, "data");
    const unlimited = isRecord(data) && data.isUnlimited === true;
    const balance = stringField(data, "stampsBalance");
    return {
      accountName: `${context.config.rfc} · ${unlimited ? "∞" : (balance ?? "?")}`,
    };
  },
  lookup: () => Promise.resolve(null),
  send,
  status: (context, reference) => status(context, reference),
  lifecycle: () => Promise.resolve(null),
};
