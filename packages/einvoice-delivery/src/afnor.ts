import { createHash } from "node:crypto";
import {
  PENNYLANE_FLOW_BASE_URL,
  type AfnorPaConnectionConfig,
  type PennylaneConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import { isRecord } from "@calibra-facil/shared/record";
import { readCdarLifecycle } from "./cdar";
import {
  arrayField,
  dateField,
  multipartBody,
  payloadBytes,
  providerRequest,
  recordField,
  requireSecret,
  stringField,
  trimSlash,
  type ProviderErrorReading,
} from "./http";
import {
  DeliveryError,
  NO_CHANGE,
  type DeliveryAdapter,
  type DeliveryContext,
  type LifecycleEvent,
  type OutgoingDocument,
} from "./types";

type AfnorConfig = AfnorPaConnectionConfig | PennylaneConnectionConfig;
type Context = DeliveryContext<AfnorConfig>;

export function readAfnorError(json: unknown): ProviderErrorReading {
  return {
    providerCode: stringField(json, "errorCode"),
    message: stringField(json, "errorMessage") ?? stringField(json, "details"),
  };
}

function baseUrlOf(config: AfnorConfig): string {
  return config.provider === "pennylane"
    ? PENNYLANE_FLOW_BASE_URL
    : trimSlash(config.baseUrl);
}

type ClientCredentials = { clientId: string; clientSecret: string };

export function parseClientCredentials(secret: string): ClientCredentials {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(secret);
  } catch {
    parsed = null;
  }
  const clientId = stringField(parsed, "clientId");
  const clientSecret = stringField(parsed, "clientSecret");
  if (!clientId || !clientSecret) {
    throw new DeliveryError({
      code: "configuration",
      message: "The stored OAuth client credentials are incomplete.",
    });
  }
  return { clientId, clientSecret };
}

async function accessToken(context: Context): Promise<string> {
  const secret = requireSecret(context.secret);
  const config = context.config;
  if (config.provider === "pennylane" || config.authMode === "token") {
    return secret;
  }
  if (!config.tokenUrl) {
    throw new DeliveryError({
      code: "configuration",
      message: "The platform's token URL is missing.",
    });
  }
  const credentials = parseClientCredentials(secret);
  const response = await providerRequest(
    context.fetch,
    config.tokenUrl,
    {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
      }).toString(),
    },
    (json) => ({
      providerCode: stringField(json, "error"),
      message: stringField(json, "error_description"),
    }),
  );
  const token = stringField(response.json, "access_token");
  if (!token) {
    throw new DeliveryError({
      code: "credentials_rejected",
      message: "The platform returned no access token.",
    });
  }
  return token;
}

async function call(
  context: Context,
  path: string,
  init: RequestInit = {},
  token?: string,
) {
  const bearer = token ?? (await accessToken(context));
  return providerRequest(
    context.fetch,
    `${baseUrlOf(context.config)}${path}`,
    {
      ...init,
      headers: { authorization: `Bearer ${bearer}`, ...init.headers },
    },
    readAfnorError,
  );
}

export function afnorFlowSyntax(
  document: Pick<OutgoingDocument, "syntax">,
): "UBL" | "CII" | "Factur-X" {
  if (document.syntax === "ubl") return "UBL";
  if (document.syntax === "cii") return "CII";
  if (document.syntax === "factur-x") return "Factur-X";
  throw new DeliveryError({
    code: "configuration",
    message: "An approved platform receives UBL, CII or Factur-X.",
  });
}

function boundary(trackingId: string): string {
  return `----einvoice${trackingId.replace(/[^A-Za-z0-9]/g, "").slice(0, 32)}`;
}

function acknowledgementStatus(json: unknown) {
  const acknowledgement = recordField(json, "acknowledgement");
  const status = stringField(acknowledgement, "status");
  const details = arrayField(acknowledgement, "details");
  const first =
    details.find((detail) => stringField(detail, "level") !== "Warning") ??
    details[0];
  return {
    status,
    reasonCode: stringField(first, "reasonCode"),
    reasonMessage: stringField(first, "reasonMessage"),
  };
}

export const afnorFlowAdapter: DeliveryAdapter<AfnorConfig> = {
  provider: "afnor_pa",
  async verify(context) {
    await call(context, "/flows/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        where: { updatedAfter: new Date().toISOString() },
        limit: 1,
      }),
    });
    return {
      accountName:
        context.config.provider === "afnor_pa"
          ? context.config.platformName
          : null,
    };
  },
  lookup() {
    return Promise.resolve(null);
  },
  async send(context, document) {
    const flowSyntax = afnorFlowSyntax(document);
    const bytes = payloadBytes(document.payload, document.syntax);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const flowInfo = {
      trackingId: document.trackingId,
      name: document.fileName,
      flowSyntax,
      sha256,
      ...(document.processingRule
        ? { processingRule: document.processingRule }
        : {}),
    };
    const multipart = multipartBody(
      [
        {
          name: "flowInfo",
          contentType: "application/json",
          value: JSON.stringify(flowInfo),
        },
        {
          name: "file",
          contentType: document.mimeType,
          fileName: document.fileName,
          value: bytes,
        },
      ],
      boundary(document.trackingId),
    );
    const response = await call(context, "/flows", {
      method: "POST",
      headers: {
        "content-type": multipart.contentType,
        "request-id": document.trackingId,
      },
      body: multipart.body,
    });
    const reference = stringField(response.json, "flowId");
    if (!reference) {
      throw new DeliveryError({
        code: "unknown",
        message: "The platform accepted the flow but returned no flowId.",
      });
    }
    return { reference, status: "SUBMITTED", providerStatus: "Pending" };
  },
  async status(context, reference) {
    const response = await call(
      context,
      `/flows/${encodeURIComponent(reference)}?docType=Metadata`,
    );
    const ack = acknowledgementStatus(response.json);
    if (ack.status === "Ok") {
      return {
        status: "DELIVERED",
        providerStatus: "Déposée",
        providerStatusCode: "200",
        reason: null,
        at: dateField(response.json, "updatedAt"),
      };
    }
    if (ack.status === "Error") {
      return {
        status: "FAILED",
        providerStatus: "Error",
        providerStatusCode: ack.reasonCode,
        reason: ack.reasonMessage,
        at: dateField(response.json, "updatedAt"),
      };
    }
    return { ...NO_CHANGE, providerStatus: ack.status ?? "Pending" };
  },
  async lifecycle(context, cursor) {
    const token = await accessToken(context);
    const response = await call(
      context,
      "/flows/search",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          where: {
            flowType: ["CustomerInvoiceLC"],
            flowDirection: ["In"],
            ...(cursor ? { updatedAfter: cursor } : {}),
          },
          limit: 100,
        }),
      },
      token,
    );
    const results = arrayField(response.json, "results").filter(isRecord);
    const events: LifecycleEvent[] = [];
    let latest = cursor;
    for (const result of results) {
      const flowId = stringField(result, "flowId");
      const updatedAt = stringField(result, "updatedAt");
      if (updatedAt && (!latest || updatedAt > latest)) latest = updatedAt;
      if (!flowId) continue;
      // oxlint-disable-next-line eslint/no-await-in-loop
      const file = await call(
        context,
        `/flows/${encodeURIComponent(flowId)}?docType=Original`,
        { headers: { accept: "application/xml" } },
        token,
      );
      events.push(...readCdarLifecycle(file.text));
    }
    return { events, cursor: latest };
  },
};
