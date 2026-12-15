import type { QuickBooksConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import {
  arrayField,
  multipartBody,
  providerRequest,
  recordField,
  requireSecret,
  stringField,
  type ProviderErrorReading,
} from "./http";
import {
  DeliveryError,
  NO_CHANGE,
  type AccountingCustomer,
  type AccountingDocumentInput,
  type DeliveryAdapter,
  type DeliveryContext,
  type DocumentKind,
  type OutgoingDocument,
  type RemoteStatus,
} from "./types";

const PRODUCTION_BASE_URL = "https://quickbooks.api.intuit.com";
const SANDBOX_BASE_URL = "https://sandbox-quickbooks.api.intuit.com";
export const QUICKBOOKS_MINOR_VERSION = "75";
const DOC_NUMBER_MAX = 21;
const DISPLAY_NAME_MAX = 100;

type Context = DeliveryContext<QuickBooksConnectionConfig>;

export type AccountingOption = { id: string; name: string };

function readQuickBooksError(json: unknown): ProviderErrorReading {
  const fault = recordField(json, "Fault") ?? recordField(json, "fault");
  const [error] = [
    ...arrayField(fault, "Error"),
    ...arrayField(fault, "error"),
  ];
  const message = [
    stringField(error, "Message") ?? stringField(error, "message"),
    stringField(error, "Detail") ?? stringField(error, "detail"),
  ]
    .filter((part): part is string => Boolean(part))
    .join(": ");
  return {
    providerCode: stringField(error, "code"),
    message: message || null,
  };
}

function baseUrl(context: Context): string {
  const root =
    context.environment === "sandbox" ? SANDBOX_BASE_URL : PRODUCTION_BASE_URL;
  return `${root}/v3/company/${encodeURIComponent(context.config.realmId)}`;
}

function url(
  context: Context,
  path: string,
  query: Record<string, string> = {},
): string {
  const target = new URL(`${baseUrl(context)}${path}`);
  target.searchParams.set("minorversion", QUICKBOOKS_MINOR_VERSION);
  for (const [key, value] of Object.entries(query)) {
    target.searchParams.set(key, value);
  }
  return target.toString();
}

async function call(context: Context, target: string, init: RequestInit = {}) {
  return providerRequest(
    context.fetch,
    target,
    {
      ...init,
      headers: {
        authorization: `Bearer ${requireSecret(context.secret)}`,
        ...init.headers,
      },
    },
    readQuickBooksError,
  );
}

function quoted(value: string): string {
  return `'${value.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
}

export async function quickbooksQuery(
  context: Context,
  statement: string,
  entity: string,
): Promise<unknown[]> {
  const response = await call(
    context,
    url(context, "/query", { query: statement }),
  );
  return arrayField(recordField(response.json, "QueryResponse"), entity);
}

function amount(cents: number): number {
  return Math.round(cents) / 100;
}

function cents(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value * 100);
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : null;
  }
  return null;
}

function numberField(value: unknown, key: string): number | null {
  if (typeof value !== "object" || value === null) return null;
  return cents(Reflect.get(value, key));
}

export function quickbooksDisplayName(customer: AccountingCustomer): string {
  return customer.name.trim().slice(0, DISPLAY_NAME_MAX);
}

export function quickbooksCustomerBody(
  customer: AccountingCustomer,
  currency: string,
) {
  const address = customer.address;
  const [line1, line2, line3] = address.lines;
  return {
    DisplayName: quickbooksDisplayName(customer),
    CompanyName: customer.name.trim().slice(0, DISPLAY_NAME_MAX),
    CurrencyRef: { value: currency },
    ...(customer.email
      ? { PrimaryEmailAddr: { Address: customer.email } }
      : {}),
    ...(customer.taxNumber
      ? { PrimaryTaxIdentifier: customer.taxNumber.slice(0, 20) }
      : {}),
    BillAddr: {
      ...(line1 ? { Line1: line1 } : {}),
      ...(line2 ? { Line2: line2 } : {}),
      ...(line3 ? { Line3: line3 } : {}),
      ...(address.city ? { City: address.city } : {}),
      ...(address.region ? { CountrySubDivisionCode: address.region } : {}),
      ...(address.postalCode ? { PostalCode: address.postalCode } : {}),
      ...(address.country ? { Country: address.country } : {}),
    },
  };
}

function isUnitedStates(config: QuickBooksConnectionConfig): boolean {
  return config.companyCountry === "US";
}

function lineTaxCode(
  config: QuickBooksConnectionConfig,
  line: AccountingDocumentInput["lines"][number],
): string {
  if (isUnitedStates(config)) return line.taxable ? "TAX" : "NON";
  if (!line.providerTaxCode) {
    throw new DeliveryError({
      code: "configuration",
      providerCode: line.taxKey,
      message: "No QuickBooks tax code is mapped for this tax treatment.",
    });
  }
  return line.providerTaxCode;
}

function quantityAndPrice(line: AccountingDocumentInput["lines"][number]) {
  if (
    line.quantity > 0 &&
    Math.round(line.quantity * line.unitPriceCents) === line.amountCents
  ) {
    return { Qty: line.quantity, UnitPrice: amount(line.unitPriceCents) };
  }
  return { Qty: 1, UnitPrice: amount(line.amountCents) };
}

export function quickbooksTransactionBody(
  config: QuickBooksConnectionConfig,
  document: Pick<OutgoingDocument, "kind" | "number" | "issueDate">,
  input: AccountingDocumentInput,
  customerId: string,
) {
  if (!config.itemId) {
    throw new DeliveryError({
      code: "configuration",
      message: "No QuickBooks service item is chosen for the invoice lines.",
    });
  }
  if (document.number.length > DOC_NUMBER_MAX) {
    throw new DeliveryError({
      code: "configuration",
      providerCode: "DocNumber",
      message: `QuickBooks keeps at most ${DOC_NUMBER_MAX} characters in the document number.`,
    });
  }
  const itemId = config.itemId;
  const lines: unknown[] = input.lines.map((line) => ({
    DetailType: "SalesItemLineDetail",
    Amount: amount(line.amountCents),
    Description: line.description.slice(0, 4000),
    SalesItemLineDetail: {
      ItemRef: { value: itemId },
      ...quantityAndPrice(line),
      TaxCodeRef: { value: lineTaxCode(config, line) },
    },
  }));
  if (input.discountCents > 0) {
    lines.push({
      DetailType: "DiscountLineDetail",
      Amount: amount(input.discountCents),
      DiscountLineDetail: { PercentBased: false },
    });
  }
  const us = isUnitedStates(config);
  const usTaxCode =
    us && config.salesTax === "codes"
      ? (input.lines.find((line) => line.taxable)?.providerTaxCode ?? null)
      : null;
  if (
    us &&
    config.salesTax === "codes" &&
    input.lines.some((l) => l.taxable) &&
    !usTaxCode
  ) {
    throw new DeliveryError({
      code: "configuration",
      message: "No QuickBooks sales tax code is mapped for this state.",
    });
  }
  return {
    DocNumber: document.number,
    TxnDate: document.issueDate,
    ...(document.kind === "invoice" && input.dueDate
      ? { DueDate: input.dueDate }
      : {}),
    CustomerRef: { value: customerId },
    CurrencyRef: { value: input.currency },
    ApplyTaxAfterDiscount: true,
    ...(us ? {} : { GlobalTaxCalculation: "TaxExcluded" }),
    ...(usTaxCode
      ? { TxnTaxDetail: { TxnTaxCodeRef: { value: usTaxCode } } }
      : {}),
    ...(input.customer.email
      ? { BillEmail: { Address: input.customer.email } }
      : {}),
    ...(privateNote(input) ? { PrivateNote: privateNote(input) } : {}),
    Line: lines,
  };
}

function privateNote(input: AccountingDocumentInput): string {
  return [input.memo, input.reference]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(" · ")
    .slice(0, 4000);
}

function entityOf(kind: DocumentKind): { path: string; name: string } {
  return kind === "invoice"
    ? { path: "/invoice", name: "Invoice" }
    : { path: "/creditmemo", name: "CreditMemo" };
}

async function findCustomer(
  context: Context,
  customer: AccountingCustomer,
): Promise<string | null> {
  const [found] = await quickbooksQuery(
    context,
    `select Id, DisplayName from Customer where DisplayName = ${quoted(quickbooksDisplayName(customer))}`,
    "Customer",
  );
  return stringField(found, "Id");
}

async function ensureCustomer(
  context: Context,
  input: AccountingDocumentInput,
  trackingId: string,
): Promise<string> {
  if (input.contactId) return input.contactId;
  const existing = await findCustomer(context, input.customer);
  if (existing) return existing;
  const created = await call(
    context,
    url(context, "/customer", { requestid: `${trackingId}-customer` }),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        quickbooksCustomerBody(input.customer, input.currency),
      ),
    },
  );
  const id = stringField(recordField(created.json, "Customer"), "Id");
  if (!id) {
    throw new DeliveryError({
      code: "unknown",
      message: "QuickBooks created the customer but returned no id.",
    });
  }
  return id;
}

async function attachPdf(
  context: Context,
  entity: string,
  id: string,
  pdf: NonNullable<OutgoingDocument["pdf"]>,
  trackingId: string,
): Promise<void> {
  const multipart = multipartBody(
    [
      {
        name: "file_metadata_01",
        contentType: "application/json",
        value: JSON.stringify({
          AttachableRef: [
            { EntityRef: { type: entity, value: id }, IncludeOnSend: true },
          ],
          FileName: pdf.fileName,
          ContentType: "application/pdf",
        }),
      },
      {
        name: "file_content_01",
        contentType: "application/pdf",
        fileName: pdf.fileName,
        value: pdf.bytes,
      },
    ],
    `----accounting${trackingId.replace(/[^A-Za-z0-9]/g, "").slice(0, 32)}`,
  );
  await call(
    context,
    url(context, "/upload", { requestid: `${trackingId}-pdf` }),
    {
      method: "POST",
      headers: { "content-type": multipart.contentType },
      body: multipart.body,
    },
  );
}

function taxOf(entity: unknown): number | null {
  return numberField(recordField(entity, "TxnTaxDetail"), "TotalTax");
}

async function findTransaction(
  context: Context,
  kind: DocumentKind,
  number: string,
): Promise<unknown> {
  const entity = entityOf(kind).name;
  const [found] = await quickbooksQuery(
    context,
    `select * from ${entity} where DocNumber = ${quoted(number)}`,
    entity,
  );
  return found ?? null;
}

export const quickbooksAdapter: DeliveryAdapter<QuickBooksConnectionConfig> = {
  provider: "quickbooks_online",
  async verify(context) {
    const response = await call(
      context,
      url(
        context,
        `/companyinfo/${encodeURIComponent(context.config.realmId)}`,
      ),
    );
    const info = recordField(response.json, "CompanyInfo");
    return {
      accountName:
        stringField(info, "CompanyName") ?? stringField(info, "LegalName"),
    };
  },
  lookup() {
    return Promise.resolve(null);
  },
  async send(context, document) {
    const input = document.accounting;
    if (!input || input.lines.length === 0) {
      throw new DeliveryError({
        code: "configuration",
        message: "The document has no lines to post.",
      });
    }
    const customerId = await ensureCustomer(
      context,
      input,
      document.trackingId,
    );
    const { path, name } = entityOf(document.kind);
    const existing = await findTransaction(
      context,
      document.kind,
      document.number,
    );
    const existingId = stringField(existing, "Id");
    if (existingId) {
      return {
        reference: existingId,
        status: "DELIVERED",
        providerStatus: "already_in_quickbooks",
        contactId: customerId,
        providerTaxCents: taxOf(existing),
      };
    }
    const body = quickbooksTransactionBody(
      context.config,
      document,
      input,
      customerId,
    );
    const created = await call(
      context,
      url(context, path, { requestid: document.trackingId }),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    const entity = recordField(created.json, name);
    const reference = stringField(entity, "Id");
    if (!reference) {
      throw new DeliveryError({
        code: "unknown",
        message: "QuickBooks created the document but returned no id.",
      });
    }
    let providerStatus = "created";
    if (context.config.attachPdf && document.pdf) {
      try {
        await attachPdf(
          context,
          name,
          reference,
          document.pdf,
          document.trackingId,
        );
      } catch (error) {
        providerStatus =
          error instanceof DeliveryError && error.providerCode
            ? `created_pdf_not_attached:${error.providerCode}`
            : "created_pdf_not_attached";
      }
    }
    return {
      reference,
      status: "DELIVERED",
      providerStatus,
      contactId: customerId,
      providerTaxCents: taxOf(entity),
    };
  },
  async status(context, reference, kind) {
    const { path, name } = entityOf(kind);
    let entity: Record<string, unknown> | null;
    try {
      const response = await call(
        context,
        url(context, `${path}/${encodeURIComponent(reference)}`),
      );
      entity = recordField(response.json, name);
    } catch (error) {
      if (error instanceof DeliveryError && error.providerCode === "610") {
        return {
          status: "REJECTED",
          providerStatus: "deleted",
          providerStatusCode: "610",
          reason: "deleted",
          at: null,
        };
      }
      throw error;
    }
    return quickbooksRemoteStatus(entity, kind);
  },
  lifecycle() {
    return Promise.resolve(null);
  },
};

export function quickbooksRemoteStatus(
  entity: Record<string, unknown> | null,
  kind: DocumentKind,
): RemoteStatus {
  const total = numberField(entity, "TotalAmt");
  const open =
    kind === "invoice"
      ? numberField(entity, "Balance")
      : numberField(entity, "RemainingCredit");
  const providerTaxCents = taxOf(entity);
  const updated = stringField(
    recordField(entity, "MetaData"),
    "LastUpdatedTime",
  );
  const at = updated ? new Date(updated) : null;
  const note = stringField(entity, "PrivateNote") ?? "";
  if (total === 0 && /voided/i.test(note)) {
    return {
      status: "REJECTED",
      providerStatus: "voided",
      providerStatusCode: "voided",
      reason: "voided",
      at,
      providerTaxCents,
    };
  }
  if (total !== null && total > 0 && open === 0) {
    const label = kind === "invoice" ? "paid" : "applied";
    return {
      status: "PAID",
      providerStatus: label,
      providerStatusCode: label,
      reason: null,
      at: at && !Number.isNaN(at.getTime()) ? at : null,
      providerTaxCents,
    };
  }
  const partial = total !== null && open !== null && open < total;
  return {
    ...NO_CHANGE,
    providerStatus: partial ? "partially_paid" : "open",
    providerStatusCode: partial ? "partially_paid" : "open",
    providerTaxCents,
  };
}

export async function listQuickBooksItems(
  context: Context,
): Promise<AccountingOption[]> {
  const rows = await quickbooksQuery(
    context,
    "select Id, Name, Type, Active from Item where Type = 'Service' and Active = true maxresults 1000",
    "Item",
  );
  return rows.flatMap((row) => {
    const id = stringField(row, "Id");
    const name = stringField(row, "Name");
    return id && name ? [{ id, name }] : [];
  });
}

export async function listQuickBooksTaxCodes(
  context: Context,
): Promise<AccountingOption[]> {
  const rows = await quickbooksQuery(
    context,
    "select Id, Name, Description, Active from TaxCode where Active = true maxresults 1000",
    "TaxCode",
  );
  return rows.flatMap((row) => {
    const id = stringField(row, "Id");
    const name = stringField(row, "Name");
    if (!id || !name) return [];
    const description = stringField(row, "Description");
    return [
      {
        id,
        name:
          description && description !== name
            ? `${name} · ${description}`
            : name,
      },
    ];
  });
}

function countryCode(value: string | null): string | null {
  if (!value) return null;
  const upper = value.trim().toUpperCase();
  if (upper === "UK" || upper === "UNITED KINGDOM") return "GB";
  if (upper === "USA" || upper === "UNITED STATES") return "US";
  if (upper === "CANADA") return "CA";
  if (upper === "IRELAND") return "IE";
  return /^[A-Z]{2}$/.test(upper) ? upper : null;
}

export async function quickbooksCompany(
  context: Context,
): Promise<{ name: string | null; country: string | null }> {
  const response = await call(
    context,
    url(context, `/companyinfo/${encodeURIComponent(context.config.realmId)}`),
  );
  const info = recordField(response.json, "CompanyInfo");
  const country = stringField(info, "Country");
  return {
    name: stringField(info, "CompanyName") ?? stringField(info, "LegalName"),
    country: countryCode(country),
  };
}

export async function quickbooksPaymentTargets(
  context: Context,
  paymentId: string,
): Promise<string[]> {
  const response = await call(
    context,
    url(context, `/payment/${encodeURIComponent(paymentId)}`),
  );
  const payment = recordField(response.json, "Payment");
  return arrayField(payment, "Line").flatMap((line) =>
    arrayField(line, "LinkedTxn").flatMap((linked) => {
      const id = stringField(linked, "TxnId");
      return id ? [id] : [];
    }),
  );
}
