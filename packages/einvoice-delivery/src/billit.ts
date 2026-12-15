import type { BillitConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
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
  type RemoteStatus,
} from "./types";

export const BILLIT_BASE_URLS = {
  sandbox: "https://api.sandbox.billit.be",
  production: "https://api.billit.be",
} as const;

type Context = DeliveryContext<BillitConnectionConfig>;

function errorEntries(json: unknown): unknown[] {
  if (Array.isArray(json)) return json;
  const errors = arrayField(json, "errors");
  if (errors.length > 0) return errors;
  const upper = arrayField(json, "Errors");
  if (upper.length > 0) return upper;
  return isRecord(json) ? [json] : [];
}

export function readBillitError(json: unknown): ProviderErrorReading {
  const [first] = errorEntries(json);
  return {
    providerCode: stringField(first, "Code") ?? stringField(first, "code"),
    message:
      stringField(first, "Description") ??
      stringField(first, "description") ??
      stringField(first, "Message") ??
      stringField(first, "message"),
  };
}

function headers(context: Context): Record<string, string> {
  return {
    ApiKey: requireSecret(context.secret),
    PartyID: context.config.partyId,
    "content-type": "application/json",
  };
}

function baseUrl(context: Context): string {
  return BILLIT_BASE_URLS[context.environment];
}

async function call(
  context: Context,
  path: string,
  init: RequestInit = {},
  allow: readonly number[] = [],
) {
  try {
    return await providerRequest(
      context.fetch,
      `${baseUrl(context)}${path}`,
      { ...init, headers: { ...headers(context), ...init.headers } },
      readBillitError,
      { allow },
    );
  } catch (error) {
    if (
      error instanceof DeliveryError &&
      error.providerCode?.startsWith("TheCustomerDoesNotSupportPeppol")
    ) {
      throw new DeliveryError({
        code: "recipient_not_registered",
        providerCode: error.providerCode,
        message: error.message,
        httpStatus: error.httpStatus,
      });
    }
    throw error;
  }
}

export function billitReference(json: unknown, text: string): string | null {
  if (typeof json === "number" && Number.isFinite(json)) return String(json);
  for (const key of ["OrderID", "InboxItemID", "MessageID", "ID", "Id"]) {
    const value = stringField(json, key);
    if (value) return value;
  }
  const trimmed = text.trim().replace(/^"|"$/g, "");
  return /^[0-9A-Za-z-]{1,64}$/.test(trimmed) ? trimmed : null;
}

function incomingResponse(messages: unknown[]): RemoteStatus | null {
  const latest = messages
    .filter(
      (message) => stringField(message, "MessageDirection") === "Incoming",
    )
    .map((message) => ({
      description: stringField(message, "Description") ?? "",
      at: dateField(message, "CreationDate"),
    }))
    .filter((message) => message.description.length > 0)
    .reduce<{ description: string; at: Date | null } | null>(
      (newest, message) =>
        !newest || (message.at?.getTime() ?? 0) >= (newest.at?.getTime() ?? 0)
          ? message
          : newest,
      null,
    );
  if (!latest) return null;
  const separator = latest.description.indexOf(":");
  const code =
    separator > 0 ? latest.description.slice(0, separator).trim() : "";
  const meaning = code ? peppolResponse(code) : null;
  if (!meaning) return null;
  return {
    status: meaning.status,
    providerStatus: meaning.label,
    providerStatusCode: code.toUpperCase(),
    reason:
      meaning.status === "REJECTED" || meaning.status === "IN_REVIEW"
        ? latest.description.slice(separator + 1).trim() || null
        : null,
    at: latest.at,
  };
}

export function readBillitOrderStatus(json: unknown): RemoteStatus {
  const details = recordField(json, "CurrentDocumentDeliveryDetails");
  const response = incomingResponse(arrayField(json, "Messages"));
  const deliveryStatus = stringField(details, "DocumentDeliveryStatus");
  if (deliveryStatus === "Error") {
    return {
      status: "FAILED",
      providerStatus: "Error",
      providerStatusCode: stringField(details, "DocumentRefusedReasonTC"),
      reason: stringField(details, "DocumentRefusedInfo"),
      at: dateField(details, "DocumentRefusedDate"),
    };
  }
  if (response) return response;
  if (deliveryStatus === "Delivered") {
    return {
      status: "DELIVERED",
      providerStatus:
        stringField(details, "DocumentDeliveryInfo") ?? "Delivered",
      providerStatusCode: "Delivered",
      reason: null,
      at: dateField(details, "DocumentDeliveryDate"),
    };
  }
  if (deliveryStatus === "Pending") {
    return { ...NO_CHANGE, providerStatus: "Pending" };
  }
  return NO_CHANGE;
}

export const billitAdapter: DeliveryAdapter<BillitConnectionConfig> = {
  provider: "billit",
  async verify(context) {
    const response = await call(
      context,
      "/v1/account/accountInformation",
      {},
      [404],
    );
    if (response.status === 404) return { accountName: null };
    const companies = arrayField(response.json, "Companies");
    const own =
      companies.find(
        (company) => stringField(company, "PartyID") === context.config.partyId,
      ) ?? companies[0];
    return {
      accountName:
        stringField(own, "DisplayName") ??
        stringField(own, "Name") ??
        stringField(response.json, "DisplayName"),
    };
  },
  async lookup(context, recipient, kind) {
    const response = await call(
      context,
      `/v1/peppol/participantInformation/${encodeURIComponent(`${recipient.scheme}:${recipient.identifier}`)}`,
    );
    const registered =
      response.json !== null && isRecord(response.json)
        ? response.json.Registered === true
        : false;
    const types = arrayField(response.json, "DocumentTypes").filter(
      (entry): entry is string => typeof entry === "string",
    );
    const wanted = kind === "invoice" ? "Invoice" : "CreditNote";
    return {
      registered,
      acceptsDocument:
        registered && types.some((type) => type.endsWith(wanted)),
    };
  },
  async send(context, document) {
    if (document.syntax !== "ubl") {
      throw new DeliveryError({
        code: "configuration",
        message: "Billit sends Peppol BIS Billing 3.0 UBL only.",
      });
    }
    const response = await call(context, "/v1/peppol/sendxml", {
      method: "POST",
      headers: { "Idempotent-Key": document.trackingId },
      body: JSON.stringify({ XML: document.payload }),
    });
    const reference = billitReference(response.json, response.text);
    if (!reference) {
      throw new DeliveryError({
        code: "unknown",
        message: "Billit accepted the document but returned no identifier.",
      });
    }
    return { reference, status: "SUBMITTED", providerStatus: "Pending" };
  },
  async status(context, reference) {
    const response = await call(
      context,
      `/v1/orders/${encodeURIComponent(reference)}`,
    );
    return readBillitOrderStatus(response.json);
  },
  lifecycle() {
    return Promise.resolve(null);
  },
};
