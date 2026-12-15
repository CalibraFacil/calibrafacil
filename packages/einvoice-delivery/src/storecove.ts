import type { StorecoveConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { isRecord } from "@calibra-facil/shared/record";
import {
  arrayField,
  dateField,
  providerRequest,
  recordField,
  requireSecret,
  stringField,
  type ProviderErrorReading,
} from "./http";
import { peppolResponse } from "./status";
import {
  DeliveryError,
  NO_CHANGE,
  type DeliveryAdapter,
  type DeliveryContext,
  type RecipientIdentifier,
  type RemoteStatus,
} from "./types";

export const STORECOVE_BASE_URL = "https://api.storecove.com/api/v2";

const STORECOVE_SCHEMES: Readonly<Record<string, string>> = {
  "0002": "FR:SIRENE",
  "0009": "FR:SIRET",
  "0007": "SE:ORGNR",
  "0037": "FI:OVT",
  "0060": "DUNS",
  "0088": "GLN",
  "0096": "DK:P",
  "0106": "NL:KVK",
  "0184": "DK:DIGST",
  "0190": "NL:OINO",
  "0192": "NO:ORG",
  "0204": "DE:LWID",
  "0208": "BE:EN",
  "0210": "IT:CF",
  "0211": "IT:IVA",
  "9906": "IT:VAT",
  "9914": "AT:VAT",
  "9915": "AT:GOV",
  "9920": "ES:VAT",
  "9925": "BE:VAT",
  "9930": "DE:VAT",
  "9944": "NL:VAT",
  "9957": "FR:VAT",
};

export function storecoveScheme(icd: string): string | null {
  return STORECOVE_SCHEMES[icd] ?? null;
}

type Context = DeliveryContext<StorecoveConnectionConfig>;

export function readStorecoveError(json: unknown): ProviderErrorReading {
  const entries = Array.isArray(json) ? json : arrayField(json, "errors");
  const [first] = entries;
  if (first) {
    return {
      providerCode: stringField(first, "source"),
      message: stringField(first, "details"),
    };
  }
  return {
    providerCode: stringField(json, "code") ?? stringField(json, "source"),
    message: stringField(json, "message") ?? stringField(json, "details"),
  };
}

async function call(
  context: Context,
  path: string,
  init: RequestInit = {},
  allow: readonly number[] = [],
) {
  return providerRequest(
    context.fetch,
    `${STORECOVE_BASE_URL}${path}`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${requireSecret(context.secret)}`,
        "content-type": "application/json",
        ...init.headers,
      },
    },
    readStorecoveError,
    { allow },
  );
}

function routingIdentifier(recipient: RecipientIdentifier) {
  const scheme = storecoveScheme(recipient.scheme);
  if (!scheme) {
    throw new DeliveryError({
      code: "recipient_missing",
      providerCode: recipient.scheme,
      message: `Storecove has no routing scheme for the identifier scheme ${recipient.scheme}.`,
    });
  }
  return { scheme, id: recipient.identifier };
}

export function readStorecoveWebhook(body: unknown): {
  reference: string | null;
  status: RemoteStatus;
} {
  const parsed =
    typeof body === "string"
      ? (() => {
          try {
            return JSON.parse(body);
          } catch {
            return null;
          }
        })()
      : body;
  const reference =
    stringField(parsed, "document_submission_guid") ??
    stringField(parsed, "guid");
  const event = stringField(parsed, "event")?.toLowerCase() ?? "";
  const responseCode =
    stringField(recordField(parsed, "body"), "responseCode") ??
    stringField(parsed, "response_code") ??
    stringField(parsed, "responseCode");
  if (responseCode) {
    const meaning = peppolResponse(responseCode);
    if (meaning) {
      return {
        reference,
        status: {
          status: meaning.status,
          providerStatus: meaning.label,
          providerStatusCode: responseCode.toUpperCase(),
          reason: stringField(parsed, "details") ?? null,
          at: dateField(parsed, "timestamp"),
        },
      };
    }
  }
  if (event === "succeeded" || event === "delivered") {
    return {
      reference,
      status: {
        status: "DELIVERED",
        providerStatus: event,
        providerStatusCode: event,
        reason: null,
        at: dateField(parsed, "timestamp"),
      },
    };
  }
  if (event === "failed") {
    return {
      reference,
      status: {
        status: "FAILED",
        providerStatus: event,
        providerStatusCode: event,
        reason:
          stringField(parsed, "details") ?? stringField(parsed, "message"),
        at: dateField(parsed, "timestamp"),
      },
    };
  }
  return { reference, status: NO_CHANGE };
}

export const storecoveAdapter: DeliveryAdapter<StorecoveConnectionConfig> = {
  provider: "storecove",
  async verify(context) {
    const response = await call(
      context,
      `/legal_entities/${encodeURIComponent(String(context.config.legalEntityId))}`,
    );
    return {
      accountName:
        stringField(response.json, "party_name") ??
        stringField(response.json, "partyName"),
    };
  },
  async lookup(context, recipient, kind) {
    const routing = routingIdentifier(recipient);
    const response = await call(context, "/discovery/receives", {
      method: "POST",
      body: JSON.stringify({
        documentTypes: [kind === "invoice" ? "invoice" : "creditnote"],
        network: "peppol",
        metaScheme: "iso6523-actorid-upis",
        scheme: routing.scheme.toLowerCase(),
        identifier: routing.id,
      }),
    });
    const ok = stringField(response.json, "code") === "OK";
    return { registered: ok, acceptsDocument: ok };
  },
  async send(context, document) {
    if (document.syntax !== "ubl") {
      throw new DeliveryError({
        code: "configuration",
        message: "Storecove receives the Peppol BIS Billing 3.0 UBL here.",
      });
    }
    if (!document.recipient) {
      throw new DeliveryError({
        code: "recipient_missing",
        message: "The document has no Peppol recipient.",
      });
    }
    const response = await call(context, "/document_submissions", {
      method: "POST",
      body: JSON.stringify({
        legalEntityId: context.config.legalEntityId,
        idempotencyGuid: document.trackingId,
        routing: { eIdentifiers: [routingIdentifier(document.recipient)] },
        document: {
          documentType: "invoice",
          rawDocumentData: {
            document: Buffer.from(document.payload, "utf8").toString("base64"),
            parse: true,
            parseStrategy: "ubl",
          },
        },
      }),
    });
    const reference = stringField(response.json, "guid");
    if (!reference) {
      throw new DeliveryError({
        code: "unknown",
        message: "Storecove accepted the document but returned no guid.",
      });
    }
    return { reference, status: "SUBMITTED", providerStatus: "submitted" };
  },
  async status(context, reference) {
    const response = await call(
      context,
      `/document_submissions/${encodeURIComponent(reference)}/evidence/sending`,
      {},
      [404],
    );
    if (response.status === 404 || !isRecord(response.json)) return NO_CHANGE;
    const evidence = recordField(response.json, "evidence");
    return {
      status: "DELIVERED",
      providerStatus: stringField(evidence, "receiving_accesspoint")
        ? `Delivered to ${stringField(evidence, "receiving_accesspoint")}`
        : "Delivered",
      providerStatusCode: stringField(response.json, "network") ?? "peppol",
      reason: null,
      at: dateField(evidence, "timestamp"),
    };
  },
  lifecycle() {
    return Promise.resolve(null);
  },
};
