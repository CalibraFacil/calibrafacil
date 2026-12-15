import { createPublicKey, verify } from "node:crypto";
import type {
  EInvoiceTransmissionStatus,
  FattureInCloudConnectionConfig,
  LegalInvoiceStatus,
  RemoteCompany,
} from "@calibra-facil/shared/einvoice-delivery";
import { isRecord } from "@calibra-facil/shared/record";
import {
  arrayField,
  DELIVERY_USER_AGENT,
  providerRequest,
  recordField,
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
  type LegalBuyer,
  type LegalDocumentInput,
  type LegalFile,
  type LegalFileKind,
  type LegalInvoiceReading,
  type RemoteStatus,
} from "./types";

const FATTURE_IN_CLOUD_BASE_URL = "https://api-v2.fattureincloud.it";

export const FATTURE_IN_CLOUD_SCOPES = [
  "entity.clients:a",
  "issued_documents.invoices:a",
  "issued_documents.credit_notes:a",
  "settings:r",
] as const;

const FATTURE_IN_CLOUD_WEBHOOK_TYPES = [
  "it.fattureincloud.webhooks.issued_documents.e_invoices.status_update",
  "it.fattureincloud.webhooks.issued_documents.invoices.update",
  "it.fattureincloud.webhooks.issued_documents.credit_notes.update",
] as const;

const FATTURE_IN_CLOUD_WEBHOOK_KEY = [
  "-----BEGIN PUBLIC KEY-----",
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE/RoHIjgY7hfXfY5p/Jy+K/FguMZ4",
  "3TvZ9t4eN7+kxQ0MJzKtowv4CcYTFqrBm7hMB5ZWKnqLz24D6lQjSL0Ysw==",
  "-----END PUBLIC KEY-----",
].join("\n");

const WEBHOOK_ISSUER = "https://api-v2.fattureincloud.it";

type Context = DeliveryContext<FattureInCloudConnectionConfig>;

function readError(json: unknown): ProviderErrorReading {
  const error = recordField(json, "error");
  const validation = recordField(error, "validation_result");
  const firstField = validation ? Object.keys(validation)[0] : undefined;
  const validationMessage = firstField
    ? `${firstField}: ${String(validation?.[firstField])}`
    : null;
  return {
    providerCode:
      stringField(error, "code") ??
      stringField(json, "error") ??
      (firstField ? `validation:${firstField}` : null),
    message:
      validationMessage ??
      stringField(error, "message") ??
      stringField(json, "error_description"),
  };
}

async function request(
  fetcher: DeliveryFetch,
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<ProviderResponse> {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${token}`);
  if (init.body) headers.set("content-type", "application/json");
  const response = await providerRequest(
    fetcher,
    `${FATTURE_IN_CLOUD_BASE_URL}${path}`,
    { ...init, headers },
    readError,
    { allow: [403] },
  );
  if (response.status === 403) {
    const reading = readError(response.json);
    const quota = response.headers.get("retry-after") !== null;
    throw new DeliveryError({
      code: quota ? "rate_limited" : "credentials_rejected",
      providerCode: reading.providerCode ?? "HTTP 403",
      message: reading.message ?? "Forbidden",
      httpStatus: 403,
    });
  }
  return response;
}

function call(context: Context, path: string, init: RequestInit = {}) {
  return request(context.fetch, requireSecret(context.secret), path, init);
}

function company(context: Context): string {
  return `/c/${encodeURIComponent(context.config.companyId)}`;
}

function idOf(value: unknown): string | null {
  return stringField(value, "id");
}

function euros(amount: number): number {
  return Math.round(amount) / 100;
}

function cents(value: unknown, key: string): number | null {
  if (!isRecord(value)) return null;
  const raw = value[key];
  const parsed = typeof raw === "number" ? raw : Number(raw);
  return Number.isFinite(parsed) && raw !== null && raw !== ""
    ? Math.round(parsed * 100)
    : null;
}

function fattureInCloudMarker(trackingId: string): string {
  return `CF ${trackingId}`;
}

function documentType(kind: DocumentKind): "invoice" | "credit_note" {
  return kind === "invoice" ? "invoice" : "credit_note";
}

const SDI_CODE = /^[A-Z0-9]{6,7}$/;

export function fattureInCloudRecipient(buyer: LegalBuyer): {
  eiCode: string;
  pec: string | null;
} {
  const endpoint = buyer.endpoint?.trim() ?? "";
  if (endpoint.includes("@")) return { eiCode: "0000000", pec: endpoint };
  const code = endpoint.toUpperCase();
  if (SDI_CODE.test(code)) return { eiCode: code, pec: null };
  return { eiCode: buyer.country === "IT" ? "0000000" : "XXXXXXX", pec: null };
}

function clientType(buyer: LegalBuyer): "company" | "person" | "pa" {
  if (buyer.publicBody) return "pa";
  return buyer.person ? "person" : "company";
}

function fattureInCloudClientBody(
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
): Record<string, unknown> {
  const recipient = fattureInCloudRecipient(legal.buyer);
  const address = input.customer.address;
  return {
    name: input.customer.name,
    type: clientType(legal.buyer),
    vat_number: legal.buyer.vatNumber ?? "",
    tax_code: legal.buyer.fiscalCode ?? "",
    address_street: address.lines.join(", "),
    address_postal_code: address.postalCode ?? "",
    address_city: address.city ?? "",
    address_province:
      legal.buyer.country === "IT" ? (address.region ?? "") : "",
    country_iso: legal.buyer.country ?? address.country ?? "",
    email: input.customer.email ?? "",
    certified_email: recipient.pec ?? "",
    ei_code: recipient.eiCode,
    e_invoice: true,
  };
}

function lineNetPrice(line: AccountingDocumentInput["lines"][number]) {
  const quantity = line.quantity > 0 ? line.quantity : 1;
  return Math.round((line.amountCents / quantity) * 1_000_000) / 100_000_000;
}

function lineDiscount(line: AccountingDocumentInput["lines"][number]) {
  if (line.discountCents <= 0 || line.amountCents <= 0) return 0;
  return Math.round((line.discountCents / line.amountCents) * 1e8) / 1e6;
}

export function fattureInCloudDocumentBody(
  context: Pick<Context, "config">,
  kind: DocumentKind,
  number: string,
  trackingId: string,
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
  clientId: string,
): Record<string, unknown> {
  const recipient = fattureInCloudRecipient(legal.buyer);
  const client = fattureInCloudClientBody(input, legal);
  const eiData: Record<string, unknown> = {
    payment_method: context.config.paymentMethod,
  };
  if (kind === "credit_note" && legal.originalLegalNumber) {
    eiData.invoice_number = legal.originalLegalNumber;
    if (legal.originalIssueDate) eiData.invoice_date = legal.originalIssueDate;
  }
  const data: Record<string, unknown> = {
    type: documentType(kind),
    entity: {
      ...client,
      id: Number(clientId),
      country: legal.buyer.country === "IT" ? "Italia" : "",
      ei_code: recipient.eiCode,
    },
    date: legal.issueDate,
    currency: { id: input.currency },
    subject: fattureInCloudMarker(trackingId),
    visible_subject: number,
    notes: legal.notes ?? "",
    items_list: input.lines.map((line) => ({
      name: line.description.slice(0, 500),
      qty: line.quantity > 0 ? line.quantity : 1,
      net_price: lineNetPrice(line),
      discount: lineDiscount(line),
      vat: { id: Number(line.providerTaxCode) },
    })),
    payments_list: [
      {
        amount: euros(input.totalCents + legal.stampDutyCents),
        due_date: input.dueDate ?? legal.issueDate,
        status: "not_paid",
      },
    ],
    e_invoice: true,
    ei_data: eiData,
    use_split_payment: legal.splitPayment,
  };
  if (legal.stampDutyCents > 0) data.stamp_duty = euros(legal.stampDutyCents);
  return { data, options: { fix_payments: true } };
}

type Mapped = {
  status: EInvoiceTransmissionStatus;
  legal: LegalInvoiceStatus;
  code: string | null;
};

const EI_STATUS: Readonly<Record<string, Mapped>> = {
  not_sent: { status: "SUBMITTED", legal: "draft", code: null },
  attempt: { status: "SUBMITTED", legal: "pending", code: null },
  pending: { status: "SUBMITTED", legal: "pending", code: null },
  processing: { status: "SUBMITTED", legal: "pending", code: null },
  missing: { status: "SUBMITTED", legal: "pending", code: null },
  sent: { status: "DELIVERED", legal: "delivered", code: "RC" },
  not_delivered: { status: "DELIVERED", legal: "not_delivered", code: "MC" },
  discarded: { status: "FAILED", legal: "discarded", code: "NS" },
  error: { status: "FAILED", legal: "error", code: null },
  accepted: { status: "ACCEPTED", legal: "accepted", code: "EC01" },
  manual_accepted: { status: "ACCEPTED", legal: "accepted", code: "EC01" },
  rejected: { status: "REJECTED", legal: "refused", code: "EC02" },
  manual_rejected: { status: "REJECTED", legal: "refused", code: "EC02" },
  no_response: { status: "DELIVERED", legal: "deemed_accepted", code: "DT" },
};

function fattureInCloudLegalNumber(document: unknown): string | null {
  const number = stringField(document, "number");
  if (!number) return null;
  return `${number}${stringField(document, "numeration") ?? ""}`;
}

function allPaid(document: unknown): boolean {
  const payments = arrayField(document, "payments_list");
  return (
    payments.length > 0 &&
    payments.every((payment) => stringField(payment, "status") === "paid")
  );
}

export function fattureInCloudRemoteStatus(
  document: unknown,
  kind: DocumentKind,
  reason: string | null = null,
): RemoteStatus {
  const eiStatus = stringField(document, "ei_status") ?? "not_sent";
  const mapped = EI_STATUS[eiStatus] ?? {
    status: null,
    legal: null,
    code: null,
  };
  const paid =
    kind === "invoice" &&
    allPaid(document) &&
    (mapped.status === "DELIVERED" || mapped.status === "ACCEPTED");
  const updated = stringField(document, "updated_at");
  const at = updated ? new Date(updated.replace(" ", "T")) : null;
  const when = at && !Number.isNaN(at.getTime()) ? at : null;
  const legal: LegalInvoiceReading = {
    number: fattureInCloudLegalNumber(document),
    status: mapped.legal,
    code: mapped.code,
    detail: reason,
    at: when,
  };
  return {
    status: paid ? "PAID" : mapped.status,
    providerStatus: paid ? "paid" : `sdi:${eiStatus}`,
    providerStatusCode: mapped.code,
    providerTaxCents: cents(document, "amount_vat"),
    reason,
    at: when,
    legal,
  };
}

async function getDocument(context: Context, id: string): Promise<unknown> {
  const response = await call(
    context,
    `${company(context)}/issued_documents/${encodeURIComponent(id)}?fieldset=detailed`,
  );
  return recordField(response.json, "data");
}

function quotedFilter(value: string): string {
  return `'${value.replace(/'/g, "")}'`;
}

async function findByMarker(
  context: Context,
  kind: DocumentKind,
  trackingId: string,
): Promise<unknown> {
  const query = new URLSearchParams({
    type: documentType(kind),
    q: `subject = ${quotedFilter(fattureInCloudMarker(trackingId))}`,
    fieldset: "detailed",
    per_page: "5",
  });
  const response = await call(
    context,
    `${company(context)}/issued_documents?${query.toString()}`,
  );
  const [first] = arrayField(response.json, "data");
  return first ?? null;
}

async function findClient(
  context: Context,
  legal: LegalDocumentInput,
): Promise<string | null> {
  const filters = [
    legal.buyer.vatNumber
      ? `vat_number = ${quotedFilter(legal.buyer.vatNumber)}`
      : null,
    legal.buyer.fiscalCode
      ? `tax_code = ${quotedFilter(legal.buyer.fiscalCode)}`
      : null,
  ].filter((filter): filter is string => filter !== null);
  for (const filter of filters) {
    const query = new URLSearchParams({ q: filter, per_page: "5" });
    // oxlint-disable-next-line eslint/no-await-in-loop
    const response = await call(
      context,
      `${company(context)}/entities/clients?${query.toString()}`,
    );
    const [first] = arrayField(response.json, "data");
    const id = idOf(first);
    if (id) return id;
  }
  return null;
}

async function ensureClient(
  context: Context,
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
): Promise<string> {
  if (input.contactId) return input.contactId;
  const found = await findClient(context, legal);
  if (found) return found;
  const created = await call(context, `${company(context)}/entities/clients`, {
    method: "POST",
    body: JSON.stringify({ data: fattureInCloudClientBody(input, legal) }),
  });
  const id = idOf(recordField(created.json, "data"));
  if (!id) {
    throw new DeliveryError({
      code: "unknown",
      message: "Fatture in Cloud created the client but returned no id.",
    });
  }
  return id;
}

const SENDABLE = new Set(["not_sent", "discarded", "error"]);

async function sendToSdi(context: Context, id: string): Promise<void> {
  await call(
    context,
    `${company(context)}/issued_documents/${encodeURIComponent(id)}/e_invoice/send`,
    { method: "POST", body: JSON.stringify({ data: {} }) },
  );
}

async function errorReason(
  context: Context,
  id: string,
): Promise<string | null> {
  try {
    const response = await call(
      context,
      `${company(context)}/issued_documents/${encodeURIComponent(id)}/e_invoice/error_reason`,
    );
    const data = recordField(response.json, "data");
    const reason = stringField(data, "reason");
    const solution = stringField(data, "solution");
    const code = stringField(data, "code");
    const text = [code, reason, solution].filter(Boolean).join(" · ");
    return text || null;
  } catch {
    return null;
  }
}

function requireInputs(document: {
  accounting: AccountingDocumentInput | null;
  legal?: LegalDocumentInput | null;
}): { input: AccountingDocumentInput; legal: LegalDocumentInput } {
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

export const fattureInCloudAdapter: DeliveryAdapter<FattureInCloudConnectionConfig> =
  {
    provider: "fatture_in_cloud",
    async verify(context) {
      const response = await call(context, `${company(context)}/company/info`);
      const data = recordField(response.json, "data");
      return { accountName: stringField(data, "name") };
    },
    lookup() {
      return Promise.resolve(null);
    },
    async send(context, document) {
      const { input, legal } = requireInputs(document);
      let existing = await findByMarker(
        context,
        document.kind,
        document.trackingId,
      );
      let id = idOf(existing);
      if (!id) {
        const clientId = await ensureClient(context, input, legal);
        const created = await call(
          context,
          `${company(context)}/issued_documents`,
          {
            method: "POST",
            body: JSON.stringify(
              fattureInCloudDocumentBody(
                context,
                document.kind,
                document.number,
                document.trackingId,
                input,
                legal,
                clientId,
              ),
            ),
          },
        );
        existing = recordField(created.json, "data");
        id = idOf(existing);
      }
      if (!id) {
        throw new DeliveryError({
          code: "unknown",
          message: "Fatture in Cloud created the document but returned no id.",
        });
      }
      const eiStatus = stringField(existing, "ei_status") ?? "not_sent";
      if (context.config.sendToSdi && SENDABLE.has(eiStatus)) {
        await sendToSdi(context, id);
      }
      const current = await getDocument(context, id);
      const remote = fattureInCloudRemoteStatus(current, document.kind);
      const contactId = idOf(recordField(current, "entity")) ?? undefined;
      return {
        reference: id,
        status: remote.status === "DELIVERED" ? "DELIVERED" : "SUBMITTED",
        providerStatus: remote.providerStatus,
        providerTaxCents: remote.providerTaxCents ?? null,
        ...(contactId ? { contactId } : {}),
        ...(remote.legal ? { legal: remote.legal } : {}),
      };
    },
    async status(context, reference, kind) {
      const current = await getDocument(context, reference);
      const eiStatus = stringField(current, "ei_status");
      const reason =
        eiStatus === "discarded" ||
        eiStatus === "error" ||
        eiStatus === "rejected"
          ? await errorReason(context, reference)
          : null;
      return fattureInCloudRemoteStatus(current, kind, reason);
    },
    lifecycle() {
      return Promise.resolve(null);
    },
  };

function sameHost(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === "fattureincloud.it" || host.endsWith(".fattureincloud.it");
  } catch {
    return false;
  }
}

async function download(context: Context, url: string): Promise<Uint8Array> {
  const headers = new Headers({ "user-agent": DELIVERY_USER_AGENT });
  if (sameHost(url)) {
    headers.set("authorization", `Bearer ${requireSecret(context.secret)}`);
  }
  let response: Response;
  try {
    response = await context.fetch(url, { headers });
  } catch (error) {
    throw new DeliveryError({
      code: "network",
      message: error instanceof Error ? error.message : String(error),
    });
  }
  if (!response.ok) {
    throw new DeliveryError({
      code: response.status >= 500 ? "provider_unavailable" : "not_found",
      providerCode: `HTTP ${response.status}`,
      message: "The document file could not be downloaded.",
      httpStatus: response.status,
    });
  }
  return new Uint8Array(await response.arrayBuffer());
}

export async function fattureInCloudLegalFile(
  context: Context,
  reference: string,
  kind: LegalFileKind,
): Promise<LegalFile | null> {
  const current = await getDocument(context, reference);
  const name = (fattureInCloudLegalNumber(current) ?? reference).replace(
    /[^A-Za-z0-9._-]/g,
    "_",
  );
  if (kind === "xml") {
    const response = await call(
      context,
      `${company(context)}/issued_documents/${encodeURIComponent(reference)}/e_invoice/xml`,
      { headers: { accept: "text/xml" } },
    );
    return {
      fileName: `${name}.xml`,
      mimeType: "application/xml",
      bytes: new TextEncoder().encode(response.text),
    };
  }
  const url = stringField(current, "url");
  if (!url) return null;
  return {
    fileName: `${name}.pdf`,
    mimeType: "application/pdf",
    bytes: await download(context, url),
  };
}

export async function listFattureInCloudCompanies(
  fetcher: DeliveryFetch,
  accessToken: string,
): Promise<RemoteCompany[]> {
  const response = await request(fetcher, accessToken, "/user/companies");
  const companies = arrayField(recordField(response.json, "data"), "companies");
  return companies.flatMap((entry) => {
    const id = idOf(entry);
    if (!id) return [];
    return [{ id, name: stringField(entry, "name") ?? id }];
  });
}

export type FattureInCloudVatType = {
  id: string;
  name: string;
  ratePercent: string | null;
  nature: string | null;
};

export async function listFattureInCloudVatTypes(
  context: Context,
): Promise<FattureInCloudVatType[]> {
  const response = await call(context, `${company(context)}/info/vat_types`);
  return arrayField(response.json, "data").flatMap((entry) => {
    const id = idOf(entry);
    if (!id || (isRecord(entry) && entry.is_disabled === true)) return [];
    const rate = stringField(entry, "value");
    const nature = stringField(entry, "ei_type");
    const description = stringField(entry, "description");
    return [
      {
        id,
        name: [rate ? `${rate}%` : null, nature, description]
          .filter(Boolean)
          .join(" · "),
        ratePercent: rate,
        nature,
      },
    ];
  });
}

export async function createFattureInCloudSubscription(
  context: Context,
  sink: string,
): Promise<string | null> {
  const response = await call(context, `${company(context)}/subscriptions`, {
    method: "POST",
    body: JSON.stringify({
      data: {
        sink,
        types: FATTURE_IN_CLOUD_WEBHOOK_TYPES,
        verification_method: "header",
        config: { mapping: "binary" },
      },
    }),
  });
  return idOf(recordField(response.json, "data"));
}

export async function deleteFattureInCloudSubscription(
  context: Context,
  subscriptionId: string,
): Promise<void> {
  await call(
    context,
    `${company(context)}/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "DELETE" },
  );
}

export type FattureInCloudClaims = {
  id: string;
  subject: string;
  audience: string[];
};

function decodeSegment(segment: string): unknown {
  try {
    return JSON.parse(Buffer.from(segment, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

export function verifyFattureInCloudToken(
  authorization: string | null | undefined,
  audience: string,
  now: Date = new Date(),
  publicKey: string = FATTURE_IN_CLOUD_WEBHOOK_KEY,
): FattureInCloudClaims | null {
  const token = authorization?.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;
  const [header, payload, signature] = token.split(".");
  if (!header || !payload || !signature) return null;
  const head = decodeSegment(header);
  if (!isRecord(head) || head.alg !== "ES256") return null;
  let valid = false;
  try {
    valid = verify(
      "sha256",
      Buffer.from(`${header}.${payload}`),
      { key: createPublicKey(publicKey), dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "base64url"),
    );
  } catch {
    return null;
  }
  if (!valid) return null;
  const claims = decodeSegment(payload);
  if (!isRecord(claims) || claims.iss !== WEBHOOK_ISSUER) return null;
  const exp = typeof claims.exp === "number" ? claims.exp : 0;
  if (exp * 1000 <= now.getTime()) return null;
  const audiences = Array.isArray(claims.aud)
    ? claims.aud.filter((value): value is string => typeof value === "string")
    : typeof claims.aud === "string"
      ? [claims.aud]
      : [];
  if (!audiences.includes(audience)) return null;
  const subject = typeof claims.sub === "string" ? claims.sub : "";
  const id = typeof claims.jti === "string" ? claims.jti : "";
  return { id, subject, audience: audiences };
}

export type FattureInCloudNotice = {
  companyId: string;
  type: string;
  ids: string[];
};

export function readFattureInCloudWebhook(input: {
  body: string;
  type: string | null | undefined;
  subject: string | null | undefined;
}): FattureInCloudNotice | null {
  let parsed: unknown = null;
  try {
    parsed = input.body.trim() ? JSON.parse(input.body) : null;
  } catch {
    return null;
  }
  const type = input.type ?? stringField(parsed, "type");
  const subject = input.subject ?? stringField(parsed, "subject");
  const companyId = subject?.startsWith("company:")
    ? subject.slice("company:".length)
    : null;
  if (!type || !companyId) return null;
  const ids = arrayField(recordField(parsed, "data"), "ids").flatMap((id) =>
    typeof id === "number" || typeof id === "string" ? [String(id)] : [],
  );
  return { companyId, type, ids };
}
