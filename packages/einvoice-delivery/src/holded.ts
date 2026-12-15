import { createHmac, timingSafeEqual } from "node:crypto";
import type { HoldedConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { isRecord } from "@calibra-facil/shared/record";
import {
  arrayField,
  providerRequest,
  requireSecret,
  stringField,
  type ProviderErrorReading,
  type ProviderResponse,
} from "./http";
import {
  DeliveryError,
  type AccountingDocumentInput,
  type DeliveryAdapter,
  type DeliveryContext,
  type DeliveryFetch,
  type DocumentKind,
  type LegalDocumentInput,
  type LegalFile,
  type LegalFileKind,
  type LegalInvoiceReading,
  type RemoteStatus,
} from "./types";

const HOLDED_BASE_URL = "https://api.holded.com/api/v2";

const HOLDED_WEBHOOK_EVENTS = [
  "invoice.approve",
  "invoice.update",
  "creditnote.approve",
  "creditnote.update",
] as const;

type Context = DeliveryContext<HoldedConnectionConfig>;

export type HoldedCredential = {
  apiKey: string;
  webhookSecret: string | null;
};

export function readHoldedCredential(secret: string | null): HoldedCredential {
  const raw = requireSecret(secret);
  if (raw.trim().startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      const apiKey = stringField(parsed, "apiKey");
      if (apiKey) {
        return {
          apiKey,
          webhookSecret: stringField(parsed, "webhookSecret"),
        };
      }
    } catch {
      return { apiKey: raw, webhookSecret: null };
    }
  }
  return { apiKey: raw, webhookSecret: null };
}

export function serializeHoldedCredential(
  credential: HoldedCredential,
): string {
  return JSON.stringify(credential);
}

function readError(json: unknown): ProviderErrorReading {
  return {
    providerCode: stringField(json, "title") ?? stringField(json, "type"),
    message: stringField(json, "detail") ?? stringField(json, "title"),
  };
}

async function holdedRequest(
  fetcher: DeliveryFetch,
  apiKey: string,
  path: string,
  init: RequestInit = {},
): Promise<ProviderResponse> {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${apiKey}`);
  if (init.body) headers.set("content-type", "application/json");
  const response = await providerRequest(
    fetcher,
    `${HOLDED_BASE_URL}${path}`,
    { ...init, headers },
    readError,
    { allow: [402] },
  );
  if (response.status === 402) {
    throw new DeliveryError({
      code: "document_rejected",
      providerCode: "plan_limit",
      message:
        readError(response.json).message ??
        "The Holded plan reached its yearly invoice limit.",
      httpStatus: 402,
    });
  }
  return response;
}

function call(context: Context, path: string, init: RequestInit = {}) {
  return holdedRequest(
    context.fetch,
    readHoldedCredential(context.secret).apiKey,
    path,
    init,
  );
}

function collection(kind: DocumentKind): string {
  return kind === "invoice" ? "/invoices" : "/credit-notes";
}

function seriesType(kind: DocumentKind): string {
  return kind === "invoice" ? "invoice" : "creditnote";
}

function cents(value: unknown, key: string): number | null {
  const raw = stringField(value, key);
  if (raw === null) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : null;
}

function holdedMarker(trackingId: string): string {
  return `CF:${trackingId}`;
}

function taxOperation(
  legal: LegalDocumentInput,
  input: AccountingDocumentInput,
) {
  if (input.lines.every((line) => line.taxKey.includes(":reverse_charge:"))) {
    return "intra";
  }
  if (input.lines.every((line) => line.taxKey.includes(":exempt:"))) {
    return "exento";
  }
  return legal.buyer.country && legal.buyer.country !== "ES" ? null : "general";
}

export function holdedContactBody(
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
): Record<string, unknown> {
  const address = input.customer.address;
  const operation = taxOperation(legal, input);
  return {
    name: input.customer.name,
    code: legal.buyer.vatNumber ?? legal.buyer.fiscalCode,
    vat_number: legal.buyer.vatNumber,
    custom_id: input.customer.key,
    is_person: legal.buyer.person,
    email: input.customer.email,
    type: "client",
    ...(operation ? { tax_operation: operation } : {}),
    bill_address: {
      address: address.lines.join(", ") || null,
      city: address.city,
      postal_code: address.postalCode,
      province: address.region,
      country_code: legal.buyer.country ?? address.country,
    },
  };
}

function unitPrice(line: AccountingDocumentInput["lines"][number]): string {
  const quantity = line.quantity > 0 ? line.quantity : 1;
  return (Math.round((line.amountCents / quantity) * 10_000) / 1_000_000)
    .toFixed(6)
    .replace(/0+$/, "")
    .replace(/\.$/, "");
}

function discountPercent(line: AccountingDocumentInput["lines"][number]) {
  if (line.discountCents <= 0 || line.amountCents <= 0) return 0;
  return Math.round((line.discountCents / line.amountCents) * 1e8) / 1e6;
}

export function holdedDocumentBody(
  config: HoldedConnectionConfig,
  kind: DocumentKind,
  number: string,
  trackingId: string,
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
  contactId: string,
): Record<string, unknown> {
  const description =
    kind === "credit_note" && legal.originalLegalNumber
      ? `${number} · ${legal.originalLegalNumber}`
      : number;
  const seriesId =
    kind === "invoice" ? config.invoiceSeriesId : config.creditNoteSeriesId;
  return {
    contact_id: contactId,
    contact_name: input.customer.name,
    date: legal.issueDate,
    due_date: kind === "invoice" ? input.dueDate : null,
    description,
    notes: holdedMarker(trackingId),
    currency: input.currency,
    ...(legal.language ? { language: legal.language } : {}),
    ...(seriesId ? { number_line_id: seriesId } : {}),
    items: input.lines.map((line) => ({
      name: line.description.slice(0, 500),
      type: "service",
      units: line.quantity > 0 ? line.quantity : 1,
      price: unitPrice(line),
      discount: discountPercent(line),
      taxes: line.providerTaxCode ? [line.providerTaxCode] : [],
    })),
  };
}

export function holdedRemoteStatus(
  document: unknown,
  kind: DocumentKind,
  verifactu: boolean | null = null,
): RemoteStatus {
  const draft = isRecord(document) && document.draft === true;
  const approvedAt = stringField(document, "approved_at");
  const status = stringField(document, "status");
  const issued = !draft && approvedAt !== null;
  const at = approvedAt ? new Date(approvedAt) : null;
  const when = at && !Number.isNaN(at.getTime()) ? at : null;
  const cancelled = status === "cancelled";
  const paid = kind === "invoice" && issued && status === "completed";
  const legal: LegalInvoiceReading = {
    number: issued ? stringField(document, "document_number") : null,
    status: cancelled ? "cancelled" : issued ? "issued" : "draft",
    code: null,
    detail:
      verifactu === null
        ? null
        : verifactu
          ? "verifactu"
          : "verifactu_excluded",
    at: when,
  };
  return {
    status: cancelled
      ? issued
        ? "REJECTED"
        : null
      : paid
        ? "PAID"
        : issued
          ? "DELIVERED"
          : "SUBMITTED",
    providerStatus: draft
      ? "draft"
      : cancelled
        ? "cancelled"
        : paid
          ? "paid"
          : status === "partial"
            ? "partially_paid"
            : "approved",
    providerStatusCode: status,
    providerTaxCents: cents(document, "tax"),
    reason: null,
    at: when,
    legal,
  };
}

async function getDocument(
  context: Context,
  kind: DocumentKind,
  id: string,
): Promise<unknown> {
  const response = await call(
    context,
    `${collection(kind)}/${encodeURIComponent(id)}`,
  );
  return response.json;
}

async function findContact(
  context: Context,
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
): Promise<string | null> {
  const filters: [string, string][] = [["custom_id", input.customer.key]];
  const code = legal.buyer.vatNumber ?? legal.buyer.fiscalCode;
  if (code) filters.push(["code", code]);
  for (const [key, value] of filters) {
    const query = new URLSearchParams({ [key]: value, limit: "5" });
    // oxlint-disable-next-line eslint/no-await-in-loop
    const response = await call(context, `/contacts?${query.toString()}`);
    const id = stringField(arrayField(response.json, "items")[0], "id");
    if (id) return id;
  }
  return null;
}

async function ensureContact(
  context: Context,
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
): Promise<string> {
  if (input.contactId) return input.contactId;
  const found = await findContact(context, input, legal);
  if (found) return found;
  const created = await call(context, "/contacts", {
    method: "POST",
    body: JSON.stringify(holdedContactBody(input, legal)),
  });
  const id = stringField(created.json, "id");
  if (!id) {
    throw new DeliveryError({
      code: "unknown",
      message: "Holded created the contact but returned no id.",
    });
  }
  return id;
}

async function findExisting(
  context: Context,
  kind: DocumentKind,
  contactId: string,
  issueDate: string,
  trackingId: string,
): Promise<string | null> {
  const query = new URLSearchParams({
    contact_id: contactId,
    start_date: `${issueDate}T00:00:00Z`,
    end_date: `${issueDate}T23:59:59Z`,
    limit: "50",
  });
  const response = await call(
    context,
    `${collection(kind)}?${query.toString()}`,
  );
  const marker = holdedMarker(trackingId);
  const match = arrayField(response.json, "items").find((item) =>
    (stringField(item, "notes") ?? "").includes(marker),
  );
  return stringField(match, "id");
}

async function seriesReportsToVerifactu(
  context: Context,
  kind: DocumentKind,
): Promise<boolean | null> {
  const seriesId =
    kind === "invoice"
      ? context.config.invoiceSeriesId
      : context.config.creditNoteSeriesId;
  if (!seriesId) return null;
  try {
    const response = await call(
      context,
      `/numbering-series/${seriesType(kind)}`,
    );
    const series = arrayField(response.json, "items").find(
      (item) => stringField(item, "id") === seriesId,
    );
    if (!isRecord(series)) return null;
    return series.verifactu_excluded !== true;
  } catch {
    return null;
  }
}

function requireInputs(document: {
  accounting: AccountingDocumentInput | null;
  legal?: LegalDocumentInput | null;
}) {
  const input = document.accounting;
  const legal = document.legal;
  if (!input || !legal || input.lines.length === 0) {
    throw new DeliveryError({
      code: "configuration",
      message: "The document has no lines to issue.",
    });
  }
  return { input, legal };
}

export const holdedAdapter: DeliveryAdapter<HoldedConnectionConfig> = {
  provider: "holded",
  async verify(context) {
    await call(context, "/numbering-series/invoice");
    return { accountName: null };
  },
  lookup() {
    return Promise.resolve(null);
  },
  async send(context, document) {
    const { input, legal } = requireInputs(document);
    const contactId = await ensureContact(context, input, legal);
    let id = await findExisting(
      context,
      document.kind,
      contactId,
      legal.issueDate,
      document.trackingId,
    );
    if (!id) {
      const created = await call(context, collection(document.kind), {
        method: "POST",
        body: JSON.stringify(
          holdedDocumentBody(
            context.config,
            document.kind,
            document.number,
            document.trackingId,
            input,
            legal,
            contactId,
          ),
        ),
      });
      id = stringField(created.json, "id");
    }
    if (!id) {
      throw new DeliveryError({
        code: "unknown",
        message: "Holded created the document but returned no id.",
      });
    }
    let current = await getDocument(context, document.kind, id);
    const draft = isRecord(current) && current.draft === true;
    if (draft && context.config.approveDocuments) {
      await call(
        context,
        `${collection(document.kind)}/${encodeURIComponent(id)}/approve`,
        { method: "POST" },
      );
      current = await getDocument(context, document.kind, id);
    }
    const remote = holdedRemoteStatus(
      current,
      document.kind,
      await seriesReportsToVerifactu(context, document.kind),
    );
    return {
      reference: id,
      status: remote.status === "SUBMITTED" ? "SUBMITTED" : "DELIVERED",
      providerStatus: remote.providerStatus,
      providerTaxCents: remote.providerTaxCents ?? null,
      contactId,
      ...(remote.legal ? { legal: remote.legal } : {}),
    };
  },
  async status(context, reference, kind) {
    const current = await getDocument(context, kind, reference);
    return holdedRemoteStatus(
      current,
      kind,
      await seriesReportsToVerifactu(context, kind),
    );
  },
  lifecycle() {
    return Promise.resolve(null);
  },
};

export async function holdedLegalFile(
  context: Context,
  reference: string,
  kind: DocumentKind,
  file: LegalFileKind,
): Promise<LegalFile | null> {
  if (file !== "pdf") return null;
  const current = await getDocument(context, kind, reference);
  const apiKey = readHoldedCredential(context.secret).apiKey;
  let response: Response;
  try {
    response = await context.fetch(
      `${HOLDED_BASE_URL}${collection(kind)}/${encodeURIComponent(reference)}/pdf`,
      {
        headers: {
          authorization: `Bearer ${apiKey}`,
          accept: "application/pdf",
        },
      },
    );
  } catch (error) {
    throw new DeliveryError({
      code: "network",
      message: error instanceof Error ? error.message : String(error),
    });
  }
  if (!response.ok) {
    throw new DeliveryError({
      code:
        response.status === 401 || response.status === 403
          ? "credentials_rejected"
          : response.status >= 500
            ? "provider_unavailable"
            : "not_found",
      providerCode: `HTTP ${response.status}`,
      message: "The document file could not be downloaded.",
      httpStatus: response.status,
    });
  }
  const name = (stringField(current, "document_number") ?? reference).replace(
    /[^A-Za-z0-9._-]/g,
    "_",
  );
  return {
    fileName: `${name}.pdf`,
    mimeType: "application/pdf",
    bytes: new Uint8Array(await response.arrayBuffer()),
  };
}

type HoldedOption = { id: string; name: string };

export type HoldedOptions = {
  invoiceSeries: HoldedOption[];
  creditNoteSeries: HoldedOption[];
  taxes: (HoldedOption & { ratePercent: string | null })[];
};

function seriesOptions(response: ProviderResponse): HoldedOption[] {
  return arrayField(response.json, "items").flatMap((item) => {
    const id = stringField(item, "id");
    if (!id) return [];
    const excluded = isRecord(item) && item.verifactu_excluded === true;
    const name = [stringField(item, "name"), stringField(item, "format")]
      .filter(Boolean)
      .join(" · ");
    return [{ id, name: excluded ? `${name} · no VERI*FACTU` : name }];
  });
}

export async function listHoldedOptions(
  context: Context,
): Promise<HoldedOptions> {
  const [invoices, credits, taxes] = await Promise.all([
    call(context, "/numbering-series/invoice"),
    call(context, "/numbering-series/creditnote"),
    call(context, "/taxes"),
  ]);
  return {
    invoiceSeries: seriesOptions(invoices),
    creditNoteSeries: seriesOptions(credits),
    taxes: arrayField(taxes.json, "items").flatMap((item) => {
      const id = stringField(item, "id");
      if (!id || (isRecord(item) && item.status === false)) return [];
      const rate = stringField(item, "amount");
      return [
        {
          id,
          name: [stringField(item, "name"), rate ? `${rate}%` : null]
            .filter(Boolean)
            .join(" · "),
          ratePercent: rate,
        },
      ];
    }),
  };
}

export async function createHoldedWebhook(
  context: Context,
  url: string,
): Promise<{ id: string; secret: string } | null> {
  const response = await call(context, "/webhooks", {
    method: "POST",
    body: JSON.stringify({
      url,
      events: HOLDED_WEBHOOK_EVENTS,
      version: "v1",
      description: "Calibration invoices",
    }),
  });
  const id = stringField(response.json, "id");
  const secret = stringField(response.json, "secret");
  return id && secret ? { id, secret } : null;
}

export async function deleteHoldedWebhook(
  context: Context,
  webhookId: string,
): Promise<void> {
  await call(context, `/webhooks/${encodeURIComponent(webhookId)}`, {
    method: "DELETE",
  });
}

export function verifyHoldedSignature(
  secret: string,
  body: string,
  signature: string | null | undefined,
): boolean {
  const received = (signature ?? "").trim().replace(/^sha256=/, "");
  if (!/^[0-9a-f]{64}$/i.test(received)) return false;
  const expected = createHmac("sha256", secret).update(body).digest();
  const given = Buffer.from(received, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function readHoldedWebhook(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    return (
      stringField(parsed, "id") ??
      stringField(isRecord(parsed) ? parsed.data : null, "id")
    );
  } catch {
    return null;
  }
}
