import type {
  MoloniConnectionConfig,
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

const MOLONI_BASE_URL = "https://api.moloni.pt/v1";
export const MOLONI_AUTHORIZE_URL = "https://www.moloni.pt/ac/root/oauth/";
export const MOLONI_GRANT_URL = "https://api.moloni.pt/v1/grant/";

type Context = DeliveryContext<MoloniConnectionConfig>;

type MoloniOption = { id: string; name: string };

function readError(json: unknown): ProviderErrorReading {
  return {
    providerCode: stringField(json, "error"),
    message: stringField(json, "error_description"),
  };
}

const ERROR_CODE = /^\d+(\s|$)/;

function isErrorEntry(entry: unknown): boolean {
  if (typeof entry === "string") return ERROR_CODE.test(entry);
  if (!isRecord(entry)) return false;
  const code = stringField(entry, "code");
  return (
    code !== null &&
    ERROR_CODE.test(code) &&
    Object.keys(entry).every((key) => key === "code" || key === "description")
  );
}

function validationErrors(json: unknown): string[] {
  if (!Array.isArray(json) || json.length === 0) return [];
  if (!json.every(isErrorEntry)) return [];
  return json.map((entry) =>
    typeof entry === "string"
      ? entry
      : [stringField(entry, "code"), stringField(entry, "description")]
          .filter(Boolean)
          .join(" · "),
  );
}

async function moloniRequest(
  fetcher: DeliveryFetch,
  token: string,
  endpoint: string,
  body: Record<string, unknown>,
): Promise<unknown> {
  const url = new URL(`${MOLONI_BASE_URL}/${endpoint}/`);
  url.searchParams.set("access_token", token);
  url.searchParams.set("json", "true");
  url.searchParams.set("human_errors", "true");
  let response;
  try {
    response = await providerRequest(
      fetcher,
      url.toString(),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
      readError,
    );
  } catch (error) {
    if (
      error instanceof DeliveryError &&
      (error.providerCode === "invalid_grant" ||
        error.providerCode === "invalid_token" ||
        error.providerCode === "invalid_client")
    ) {
      throw new DeliveryError({
        code: "credentials_rejected",
        providerCode: error.providerCode,
        message: error.message,
        httpStatus: error.httpStatus,
      });
    }
    throw error;
  }
  const errors = validationErrors(response.json);
  if (errors.length > 0) {
    throw new DeliveryError({
      code: "document_rejected",
      providerCode: errors[0]?.split(" · ")[0] ?? "validation",
      message: errors.join("; "),
    });
  }
  if (isRecord(response.json) && response.json.valid === 0) {
    throw new DeliveryError({
      code: "document_rejected",
      providerCode: "valid:0",
      message: "Moloni refused the request.",
    });
  }
  return response.json;
}

function call(context: Context, endpoint: string, body = {}) {
  return moloniRequest(context.fetch, requireSecret(context.secret), endpoint, {
    company_id: Number(context.config.companyId),
    ...body,
  });
}

function euros(amount: number): number {
  return Math.round(amount) / 100;
}

function cents(value: unknown, key: string): number | null {
  if (!isRecord(value)) return null;
  const parsed = Number(value[key]);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : null;
}

function entryId(value: unknown, key: string): string | null {
  return stringField(value, key);
}

export async function listMoloniCompanies(
  fetcher: DeliveryFetch,
  accessToken: string,
): Promise<RemoteCompany[]> {
  const json = await moloniRequest(
    fetcher,
    accessToken,
    "companies/getAll",
    {},
  );
  return (Array.isArray(json) ? json : []).flatMap((entry) => {
    const id = entryId(entry, "company_id");
    return id ? [{ id, name: stringField(entry, "name") ?? id }] : [];
  });
}

function endpointOf(kind: DocumentKind): string {
  return kind === "invoice" ? "invoices" : "creditNotes";
}

export function moloniLegalNumber(document: unknown): string | null {
  const number = stringField(document, "number");
  if (!number) return null;
  const set = stringField(recordField(document, "document_set"), "name");
  const type = stringField(recordField(document, "document_type"), "saft_code");
  const series = set ? `${set}/${number}` : number;
  return type ? `${type} ${series}` : series;
}

export function moloniRemoteStatus(
  document: unknown,
  kind: DocumentKind,
): RemoteStatus {
  const status = stringField(document, "status");
  const total = cents(document, "net_value") ?? 0;
  const reconciled = cents(document, "reconciled_value") ?? 0;
  const atcud = stringField(document, "atcud");
  const legal: LegalInvoiceReading = {
    number: moloniLegalNumber(document),
    status: status === "1" ? "issued" : status === "0" ? "draft" : null,
    code: null,
    detail: atcud ? `ATCUD ${atcud}` : null,
    at: null,
  };
  const paid =
    kind === "invoice" && status === "1" && total > 0 && reconciled >= total;
  return {
    status:
      status === "1"
        ? paid
          ? "PAID"
          : "DELIVERED"
        : status === "0"
          ? "SUBMITTED"
          : null,
    providerStatus: paid
      ? "paid"
      : status === "1"
        ? "closed"
        : status === "0"
          ? "draft"
          : status,
    providerStatusCode: status,
    providerTaxCents: cents(document, "taxes_value"),
    reason: null,
    at: null,
    legal,
  };
}

async function getDocument(context: Context, id: string): Promise<unknown> {
  return call(context, "documents/getOne", { document_id: Number(id) });
}

async function findExisting(
  context: Context,
  kind: DocumentKind,
  number: string,
): Promise<string | null> {
  const json = await call(context, `${endpointOf(kind)}/getOne`, {
    our_reference: number,
  });
  const found = Array.isArray(json) ? json[0] : json;
  return entryId(found, "document_id");
}

async function lookupId(
  context: Context,
  endpoint: string,
  idKey: string,
  match: (entry: unknown) => boolean,
): Promise<string | null> {
  const json = await moloniRequest(
    context.fetch,
    requireSecret(context.secret),
    endpoint,
    {},
  );
  const entry = (Array.isArray(json) ? json : []).find(match);
  return entry ? entryId(entry, idKey) : null;
}

export function moloniCustomerCode(key: string): string {
  return `CF${key.replace(/[^A-Za-z0-9]/g, "").slice(0, 18)}`.toUpperCase();
}

function customerVat(legal: LegalDocumentInput): string | null {
  const raw = legal.buyer.vatNumber ?? legal.buyer.fiscalCode;
  if (!raw) return null;
  const compact = raw.replace(/\s+/g, "").toUpperCase();
  return legal.buyer.country === "PT" ? compact.replace(/^PT/, "") : compact;
}

async function ensureCustomer(
  context: Context,
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
): Promise<string> {
  if (input.contactId) return input.contactId;
  const vat = customerVat(legal);
  if (!vat) {
    throw new DeliveryError({
      code: "recipient_missing",
      message: "The customer has no tax number for Moloni.",
    });
  }
  const found = await call(context, "customers/getByVat", { vat });
  const existing = entryId(
    Array.isArray(found) ? found[0] : null,
    "customer_id",
  );
  if (existing) return existing;
  const country = (legal.buyer.country ?? "PT").toUpperCase();
  const countryId = await lookupId(
    context,
    "countries/getAll",
    "country_id",
    (entry) => stringField(entry, "iso_3166_1")?.toUpperCase() === country,
  );
  const languageCode = country === "PT" ? "pt" : "en";
  const languageId = await lookupId(
    context,
    "languages/getAll",
    "language_id",
    (entry) => stringField(entry, "code")?.toLowerCase() === languageCode,
  );
  const address = input.customer.address;
  const created = await call(context, "customers/insert", {
    vat,
    number: moloniCustomerCode(input.customer.key),
    name: input.customer.name,
    language_id: Number(languageId ?? 1),
    address: address.lines.join(", ") || "-",
    zip_code: address.postalCode ?? "",
    city: address.city ?? "-",
    country_id: Number(countryId ?? 1),
    email: input.customer.email ?? "",
    maturity_date_id: Number(context.config.maturityDateId ?? 0),
    payment_method_id: Number(context.config.paymentMethodId ?? 0),
    salesman_id: 0,
    payment_day: 0,
    discount: 0,
    credit_limit: 0,
    delivery_method_id: 0,
  });
  const id = entryId(created, "customer_id");
  if (!id) {
    throw new DeliveryError({
      code: "unknown",
      message: "Moloni created the customer but returned no id.",
    });
  }
  return id;
}

function unitPrice(line: AccountingDocumentInput["lines"][number]): number {
  const quantity = line.quantity > 0 ? line.quantity : 1;
  return Math.round((line.amountCents / quantity) * 10_000) / 1_000_000;
}

function discountPercent(line: AccountingDocumentInput["lines"][number]) {
  if (line.discountCents <= 0 || line.amountCents <= 0) return 0;
  return Math.round((line.discountCents / line.amountCents) * 1e8) / 1e6;
}

async function originalLines(
  context: Context,
  originalId: string,
): Promise<string[]> {
  const original = await getDocument(context, originalId);
  return arrayField(original, "products").map(
    (product) => stringField(product, "document_product_id") ?? "",
  );
}

export function matchOriginalLines(
  original: readonly string[],
  count: number,
): string[] {
  const known = original.filter((id) => id !== "");
  const single = known.length === 1 ? known[0] : undefined;
  const matched = Array.from({ length: count }, (_, index) =>
    original.length === count ? (original[index] ?? "") : (single ?? ""),
  );
  if (matched.some((id) => id === "")) {
    throw new DeliveryError({
      code: "configuration",
      providerCode: "lines_unmatched",
      message:
        "The credit note lines could not be matched to the invoice lines in Moloni.",
    });
  }
  return matched;
}

export function moloniDocumentBody(
  config: MoloniConnectionConfig,
  kind: DocumentKind,
  number: string,
  input: AccountingDocumentInput,
  legal: LegalDocumentInput,
  customerId: string,
  relatedLineIds: readonly string[] = [],
): Record<string, unknown> {
  const products = input.lines.map((line, index) => {
    const extra = legal.lines[index];
    const product: Record<string, unknown> = {
      product_id: Number(config.productId),
      name: line.description.slice(0, 255),
      qty: line.quantity > 0 ? line.quantity : 1,
      price: unitPrice(line),
      discount: discountPercent(line),
      order: index + 1,
      taxes:
        line.taxable && line.providerTaxCode
          ? [
              {
                tax_id: Number(line.providerTaxCode),
                order: 1,
                cumulative: 0,
              },
            ]
          : [],
    };
    if (!line.taxable) product.exemption_reason = extra?.exemptionCode ?? "";
    if (kind === "credit_note") {
      product.related_id = Number(relatedLineIds[index] ?? 0);
    }
    return product;
  });
  const body: Record<string, unknown> = {
    date: legal.issueDate,
    document_set_id: Number(
      kind === "invoice" ? config.invoiceSetId : config.creditNoteSetId,
    ),
    customer_id: Number(customerId),
    our_reference: number,
    products,
    notes: legal.notes ?? "",
    status: config.closeDocuments ? 1 : 0,
  };
  if (kind === "invoice") {
    body.expiration_date = input.dueDate ?? legal.issueDate;
    if (config.maturityDateId) {
      body.maturity_date_id = Number(config.maturityDateId);
    }
  }
  if (kind === "credit_note" && input.originalInvoiceId) {
    body.associated_documents = [
      {
        associated_id: Number(input.originalInvoiceId),
        value: euros(input.totalCents),
      },
    ];
  }
  return body;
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

export const moloniAdapter: DeliveryAdapter<MoloniConnectionConfig> = {
  provider: "moloni",
  async verify(context) {
    const companies = await listMoloniCompanies(
      context.fetch,
      requireSecret(context.secret),
    );
    const own = companies.find(
      (entry) => entry.id === context.config.companyId,
    );
    if (!own) {
      throw new DeliveryError({
        code: "configuration",
        message: "The Moloni company is no longer available to this user.",
      });
    }
    return { accountName: own.name };
  },
  lookup() {
    return Promise.resolve(null);
  },
  async send(context, document) {
    const { input, legal } = requireInputs(document);
    let id = await findExisting(context, document.kind, document.number);
    let customerId = input.contactId;
    if (!id) {
      customerId = await ensureCustomer(context, input, legal);
      let related: string[] = [];
      if (document.kind === "credit_note") {
        if (!input.originalInvoiceId) {
          throw new DeliveryError({
            code: "configuration",
            providerCode: "original_missing",
            message: "The original invoice was not issued in Moloni.",
          });
        }
        related = matchOriginalLines(
          await originalLines(context, input.originalInvoiceId),
          input.lines.length,
        );
      }
      const created = await call(
        context,
        `${endpointOf(document.kind)}/insert`,
        moloniDocumentBody(
          context.config,
          document.kind,
          document.number,
          input,
          legal,
          customerId,
          related,
        ),
      );
      id = entryId(created, "document_id");
    }
    if (!id) {
      throw new DeliveryError({
        code: "unknown",
        message: "Moloni created the document but returned no id.",
      });
    }
    const current = await getDocument(context, id);
    const remote = moloniRemoteStatus(current, document.kind);
    const contact = stringField(current, "customer_id") ?? customerId;
    return {
      reference: id,
      status: remote.status === "SUBMITTED" ? "SUBMITTED" : "DELIVERED",
      providerStatus: remote.providerStatus,
      providerTaxCents: remote.providerTaxCents ?? null,
      ...(contact ? { contactId: contact } : {}),
      ...(remote.legal ? { legal: remote.legal } : {}),
    };
  },
  async status(context, reference, kind) {
    return moloniRemoteStatus(await getDocument(context, reference), kind);
  },
  lifecycle() {
    return Promise.resolve(null);
  },
};

export async function moloniLegalFile(
  context: Context,
  reference: string,
  kind: LegalFileKind,
): Promise<LegalFile | null> {
  if (kind !== "pdf") return null;
  const current = await getDocument(context, reference);
  const link = await call(context, "documents/getPDFLink", {
    document_id: Number(reference),
    signed: 1,
  });
  const url = stringField(link, "url");
  if (!url) return null;
  let response: Response;
  try {
    response = await context.fetch(url, {
      headers: { "user-agent": DELIVERY_USER_AGENT },
    });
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
  const name = (moloniLegalNumber(current) ?? reference).replace(
    /[^A-Za-z0-9._-]/g,
    "_",
  );
  return {
    fileName: `${name}.pdf`,
    mimeType: "application/pdf",
    bytes: new Uint8Array(await response.arrayBuffer()),
  };
}

export type MoloniOptions = {
  documentSets: MoloniOption[];
  taxes: (MoloniOption & { ratePercent: string | null })[];
  exemptions: MoloniOption[];
  maturityDates: MoloniOption[];
  paymentMethods: MoloniOption[];
};

function options(
  json: unknown,
  idKey: string,
  name: (entry: unknown) => string | null,
): MoloniOption[] {
  return (Array.isArray(json) ? json : []).flatMap((entry) => {
    const id = entryId(entry, idKey);
    return id ? [{ id, name: name(entry) ?? id }] : [];
  });
}

export async function listMoloniOptions(
  context: Context,
): Promise<MoloniOptions> {
  const [sets, taxes, exemptions, maturities, methods] = await Promise.all([
    call(context, "documentSets/getAll"),
    call(context, "taxes/getAll"),
    moloniRequest(
      context.fetch,
      requireSecret(context.secret),
      "taxExemptions/getAll",
      {},
    ),
    call(context, "maturityDates/getAll"),
    call(context, "paymentMethods/getAll"),
  ]);
  return {
    documentSets: options(sets, "document_set_id", (entry) =>
      stringField(entry, "name"),
    ),
    taxes: (Array.isArray(taxes) ? taxes : []).flatMap((entry) => {
      const id = entryId(entry, "tax_id");
      if (!id) return [];
      const rate = stringField(entry, "value");
      const zone = stringField(entry, "fiscal_zone");
      return [
        {
          id,
          name: [stringField(entry, "name"), rate ? `${rate}%` : null, zone]
            .filter(Boolean)
            .join(" · "),
          ratePercent: rate,
        },
      ];
    }),
    exemptions: options(exemptions, "code", (entry) =>
      [stringField(entry, "code"), stringField(entry, "name")]
        .filter(Boolean)
        .join(" · "),
    ),
    maturityDates: options(maturities, "maturity_date_id", (entry) =>
      stringField(entry, "name"),
    ),
    paymentMethods: options(methods, "payment_method_id", (entry) =>
      stringField(entry, "name"),
    ),
  };
}

export async function findMoloniProduct(
  context: Context,
  reference: string,
): Promise<string | null> {
  const json = await call(context, "products/getByReference", {
    reference,
    exact: 1,
  });
  return entryId(Array.isArray(json) ? json[0] : json, "product_id");
}
