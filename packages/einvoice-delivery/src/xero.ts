import type { XeroConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import {
  arrayField,
  providerRequest,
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
import type { AccountingOption } from "./quickbooks";

const XERO_BASE_URL = "https://api.xero.com/api.xro/2.0";
const NAME_MAX = 255;

type Context = DeliveryContext<XeroConnectionConfig>;

function readXeroError(json: unknown): ProviderErrorReading {
  const messages = arrayField(json, "Elements").flatMap((element) =>
    arrayField(element, "ValidationErrors").flatMap((entry) => {
      const message = stringField(entry, "Message");
      return message ? [message] : [];
    }),
  );
  return {
    providerCode:
      stringField(json, "Type") ??
      stringField(json, "Title") ??
      stringField(json, "ErrorNumber"),
    message:
      messages.join("; ") ||
      stringField(json, "Detail") ||
      stringField(json, "Message"),
  };
}

async function call(
  context: Context,
  path: string,
  init: RequestInit & { idempotencyKey?: string } = {},
  options: { allow?: readonly number[] } = {},
) {
  const { idempotencyKey, ...rest } = init;
  return providerRequest(
    context.fetch,
    `${XERO_BASE_URL}${path}`,
    {
      ...rest,
      headers: {
        authorization: `Bearer ${requireSecret(context.secret)}`,
        "xero-tenant-id": context.config.tenantId,
        ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
        ...rest.headers,
      },
    },
    readXeroError,
    options,
  );
}

function amount(value: number): number {
  return Math.round(value) / 100;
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

function amountField(value: unknown, key: string): number | null {
  if (typeof value !== "object" || value === null) return null;
  return cents(Reflect.get(value, key));
}

export function xeroDate(value: string | null): Date | null {
  if (!value) return null;
  const legacy = /^\/Date\((-?\d+)([+-]\d{4})?\)\/$/.exec(value);
  const parsed = legacy ? new Date(Number(legacy[1])) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function whereString(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function xeroContactBody(
  customer: AccountingCustomer,
  currency: string,
) {
  const address = customer.address;
  const [line1, line2, line3, line4] = address.lines;
  return {
    Name: customer.name.trim().slice(0, NAME_MAX),
    ContactNumber: customer.key.slice(0, 50),
    DefaultCurrency: currency,
    ...(customer.email ? { EmailAddress: customer.email } : {}),
    ...(customer.taxNumber
      ? { TaxNumber: customer.taxNumber.slice(0, 50) }
      : {}),
    Addresses: [
      {
        AddressType: "POBOX",
        ...(line1 ? { AddressLine1: line1 } : {}),
        ...(line2 ? { AddressLine2: line2 } : {}),
        ...(line3 ? { AddressLine3: line3 } : {}),
        ...(line4 ? { AddressLine4: line4 } : {}),
        ...(address.city ? { City: address.city } : {}),
        ...(address.region ? { Region: address.region } : {}),
        ...(address.postalCode ? { PostalCode: address.postalCode } : {}),
        ...(address.country ? { Country: address.country } : {}),
      },
    ],
  };
}

function lineItems(
  config: XeroConnectionConfig,
  input: AccountingDocumentInput,
) {
  if (!config.accountCode) {
    throw new DeliveryError({
      code: "configuration",
      message: "No Xero revenue account is chosen for the invoice lines.",
    });
  }
  const accountCode = config.accountCode;
  return input.lines.map((line) => {
    if (!line.providerTaxCode) {
      throw new DeliveryError({
        code: "configuration",
        providerCode: line.taxKey,
        message: "No Xero tax rate is mapped for this tax treatment.",
      });
    }
    const exact =
      line.quantity > 0 &&
      Math.round(line.quantity * line.unitPriceCents) === line.amountCents;
    const net = line.amountCents - line.discountCents;
    return {
      Description: line.description.slice(0, 4000),
      Quantity: exact ? line.quantity : 1,
      UnitAmount: amount(exact ? line.unitPriceCents : line.amountCents),
      ...(line.discountCents > 0
        ? { DiscountAmount: amount(line.discountCents) }
        : {}),
      LineAmount: amount(net),
      AccountCode: accountCode,
      TaxType: line.providerTaxCode,
      TaxAmount: amount(line.taxCents),
    };
  });
}

export function xeroTransactionBody(
  config: XeroConnectionConfig,
  document: Pick<OutgoingDocument, "kind" | "number" | "issueDate">,
  input: AccountingDocumentInput,
  contactId: string,
) {
  const common = {
    Contact: { ContactID: contactId },
    Date: document.issueDate,
    CurrencyCode: input.currency,
    LineAmountTypes: "Exclusive",
    Status: config.invoiceStatus,
    ...(input.reference ? { Reference: input.reference.slice(0, 255) } : {}),
    LineItems: lineItems(config, input),
  };
  if (document.kind === "invoice") {
    return {
      Type: "ACCREC",
      InvoiceNumber: document.number,
      ...(input.dueDate ? { DueDate: input.dueDate } : {}),
      ...common,
    };
  }
  return {
    Type: "ACCRECCREDIT",
    CreditNoteNumber: document.number,
    ...common,
  };
}

function entityOf(kind: DocumentKind) {
  return kind === "invoice"
    ? { path: "/Invoices", list: "Invoices", id: "InvoiceID" }
    : { path: "/CreditNotes", list: "CreditNotes", id: "CreditNoteID" };
}

async function findContact(
  context: Context,
  customer: AccountingCustomer,
): Promise<string | null> {
  for (const where of [
    `ContactNumber==${whereString(customer.key.slice(0, 50))}`,
    `Name==${whereString(customer.name.trim().slice(0, NAME_MAX))}`,
  ]) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const response = await call(
      context,
      `/Contacts?where=${encodeURIComponent(where)}&summaryOnly=true`,
    );
    const found = arrayField(response.json, "Contacts").find(
      (contact) => stringField(contact, "ContactStatus") !== "ARCHIVED",
    );
    const id = stringField(found, "ContactID");
    if (id) return id;
  }
  return null;
}

async function ensureContact(
  context: Context,
  input: AccountingDocumentInput,
  trackingId: string,
): Promise<string> {
  if (input.contactId) return input.contactId;
  const existing = await findContact(context, input.customer);
  if (existing) return existing;
  const created = await call(context, "/Contacts", {
    method: "PUT",
    idempotencyKey: `${trackingId}-contact`,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      Contacts: [xeroContactBody(input.customer, input.currency)],
    }),
  });
  const [contact] = arrayField(created.json, "Contacts");
  const id = stringField(contact, "ContactID");
  if (!id) {
    throw new DeliveryError({
      code: "unknown",
      message: "Xero created the contact but returned no id.",
    });
  }
  return id;
}

const GONE = new Set(["VOIDED", "DELETED"]);

async function findTransaction(
  context: Context,
  kind: DocumentKind,
  number: string,
): Promise<unknown> {
  const { path, list } = entityOf(kind);
  const query =
    kind === "invoice"
      ? `InvoiceNumbers=${encodeURIComponent(number)}`
      : `where=${encodeURIComponent(`CreditNoteNumber==${whereString(number)}`)}`;
  const response = await call(context, `${path}?${query}`);
  return (
    arrayField(response.json, list).find(
      (entry) =>
        !GONE.has(stringField(entry, "Status") ?? "") &&
        stringField(entry, "Type") ===
          (kind === "invoice" ? "ACCREC" : "ACCRECCREDIT"),
    ) ?? null
  );
}

async function attachPdf(
  context: Context,
  kind: DocumentKind,
  id: string,
  pdf: NonNullable<OutgoingDocument["pdf"]>,
  trackingId: string,
): Promise<void> {
  const { path } = entityOf(kind);
  await call(
    context,
    `${path}/${encodeURIComponent(id)}/Attachments/${encodeURIComponent(pdf.fileName)}?IncludeOnline=true`,
    {
      method: "PUT",
      idempotencyKey: `${trackingId}-pdf`,
      headers: { "content-type": "application/pdf" },
      body: Uint8Array.from(pdf.bytes),
    },
  );
}

async function allocate(
  context: Context,
  creditNoteId: string,
  invoiceId: string,
  totalCents: number,
  issueDate: string,
  trackingId: string,
): Promise<boolean> {
  const response = await call(
    context,
    `/Invoices/${encodeURIComponent(invoiceId)}`,
  );
  const [invoice] = arrayField(response.json, "Invoices");
  const due = amountField(invoice, "AmountDue") ?? 0;
  if (stringField(invoice, "Status") !== "AUTHORISED" || due <= 0) {
    return false;
  }
  await call(
    context,
    `/CreditNotes/${encodeURIComponent(creditNoteId)}/Allocations`,
    {
      method: "PUT",
      idempotencyKey: `${trackingId}-allocation`,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        Allocations: [
          {
            Invoice: { InvoiceID: invoiceId },
            Amount: amount(Math.min(due, totalCents)),
            Date: issueDate,
          },
        ],
      }),
    },
  );
  return true;
}

function failureCode(error: unknown): string {
  return error instanceof DeliveryError && error.providerCode
    ? error.providerCode
    : "error";
}

export const xeroAdapter: DeliveryAdapter<XeroConnectionConfig> = {
  provider: "xero",
  async verify(context) {
    const response = await call(context, "/Organisation");
    const [organisation] = arrayField(response.json, "Organisations");
    return { accountName: stringField(organisation, "Name") };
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
    const contactId = await ensureContact(context, input, document.trackingId);
    const { path, list, id } = entityOf(document.kind);
    const existing = await findTransaction(
      context,
      document.kind,
      document.number,
    );
    const existingId = stringField(existing, id);
    if (existingId) {
      return {
        reference: existingId,
        status: "DELIVERED",
        providerStatus: "already_in_xero",
        contactId,
        providerTaxCents: amountField(existing, "TotalTax"),
      };
    }
    const body = xeroTransactionBody(
      context.config,
      document,
      input,
      contactId,
    );
    const created = await call(context, path, {
      method: "PUT",
      idempotencyKey: document.trackingId,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ [list]: [body] }),
    });
    const [entity] = arrayField(created.json, list);
    const reference = stringField(entity, id);
    if (!reference) {
      throw new DeliveryError({
        code: "unknown",
        message: "Xero created the document but returned no id.",
      });
    }
    const notes: string[] = [];
    if (context.config.attachPdf && document.pdf) {
      try {
        await attachPdf(
          context,
          document.kind,
          reference,
          document.pdf,
          document.trackingId,
        );
      } catch (error) {
        notes.push(`pdf_not_attached:${failureCode(error)}`);
      }
    }
    if (
      document.kind === "credit_note" &&
      context.config.allocateCreditNotes &&
      context.config.invoiceStatus === "AUTHORISED" &&
      input.originalInvoiceId
    ) {
      try {
        const allocated = await allocate(
          context,
          reference,
          input.originalInvoiceId,
          input.totalCents,
          document.issueDate,
          document.trackingId,
        );
        if (allocated) notes.push("allocated");
      } catch (error) {
        notes.push(`not_allocated:${failureCode(error)}`);
      }
    }
    return {
      reference,
      status: "DELIVERED",
      providerStatus: [
        stringField(entity, "Status") ?? "created",
        ...notes,
      ].join(" · "),
      contactId,
      providerTaxCents: amountField(entity, "TotalTax"),
    };
  },
  async status(context, reference, kind) {
    const { path, list } = entityOf(kind);
    const response = await call(
      context,
      `${path}/${encodeURIComponent(reference)}`,
      {},
      { allow: [404] },
    );
    if (response.status === 404) {
      return {
        status: "REJECTED",
        providerStatus: "DELETED",
        providerStatusCode: "404",
        reason: "deleted",
        at: null,
      };
    }
    const [entity] = arrayField(response.json, list);
    return xeroRemoteStatus(entity ?? null, kind);
  },
  lifecycle() {
    return Promise.resolve(null);
  },
};

export function xeroRemoteStatus(
  entity: unknown,
  kind: DocumentKind,
): RemoteStatus {
  const status = stringField(entity, "Status");
  const providerTaxCents = amountField(entity, "TotalTax");
  const updated = xeroDate(stringField(entity, "UpdatedDateUTC"));
  if (status === "VOIDED" || status === "DELETED") {
    return {
      status: "REJECTED",
      providerStatus: status,
      providerStatusCode: status,
      reason: status.toLowerCase(),
      at: updated,
      providerTaxCents,
    };
  }
  if (status === "PAID") {
    return {
      status: "PAID",
      providerStatus: status,
      providerStatusCode: status,
      reason: null,
      at: xeroDate(stringField(entity, "FullyPaidOnDate")) ?? updated ?? null,
      providerTaxCents,
    };
  }
  const paid =
    kind === "invoice"
      ? (amountField(entity, "AmountPaid") ?? 0) +
        (amountField(entity, "AmountCredited") ?? 0)
      : (amountField(entity, "Total") ?? 0) -
        (amountField(entity, "RemainingCredit") ?? 0);
  const partial = status === "AUTHORISED" && paid > 0;
  return {
    ...NO_CHANGE,
    providerStatus: partial ? "PARTIALLY_PAID" : status,
    providerStatusCode: partial ? "PARTIALLY_PAID" : status,
    providerTaxCents,
  };
}

export async function xeroOrganisation(
  context: Context,
): Promise<{ name: string | null; country: string | null }> {
  const response = await call(context, "/Organisation");
  const [organisation] = arrayField(response.json, "Organisations");
  return {
    name: stringField(organisation, "Name"),
    country: stringField(organisation, "CountryCode"),
  };
}

export async function listXeroAccounts(
  context: Context,
): Promise<AccountingOption[]> {
  const where = 'Class=="REVENUE"&&Status=="ACTIVE"';
  const response = await call(
    context,
    `/Accounts?where=${encodeURIComponent(where)}`,
  );
  return arrayField(response.json, "Accounts").flatMap((account) => {
    const code = stringField(account, "Code");
    const name = stringField(account, "Name");
    return code && name ? [{ id: code, name: `${code} · ${name}` }] : [];
  });
}

export async function listXeroTaxRates(
  context: Context,
): Promise<AccountingOption[]> {
  const where = 'Status=="ACTIVE"&&CanApplyToRevenue==true';
  const response = await call(
    context,
    `/TaxRates?where=${encodeURIComponent(where)}`,
  );
  return arrayField(response.json, "TaxRates").flatMap((rate) => {
    const id = stringField(rate, "TaxType");
    const name = stringField(rate, "Name");
    if (!id || !name) return [];
    const effective = stringField(rate, "EffectiveRate");
    return [{ id, name: effective ? `${name} (${effective}%)` : name }];
  });
}
