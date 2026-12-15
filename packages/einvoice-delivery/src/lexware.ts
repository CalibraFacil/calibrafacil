import type { LexwareConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import {
  arrayField,
  dateField,
  multipartBody,
  payloadBytes,
  providerRequest,
  requireSecret,
  stringField,
  type ProviderErrorReading,
} from "./http";
import {
  DeliveryError,
  NO_CHANGE,
  type DeliveryAdapter,
  type DeliveryContext,
  type LexwareVoucherInput,
  type OutgoingDocument,
} from "./types";

export const LEXWARE_BASE_URL = "https://api.lexware.io";

type Context = DeliveryContext<LexwareConnectionConfig>;

export function readLexwareError(json: unknown): ProviderErrorReading {
  const [issue] = arrayField(json, "IssueList");
  if (issue) {
    const source = stringField(issue, "source");
    const key = stringField(issue, "i18nKey");
    return {
      providerCode: key,
      message: source ? `${key ?? "error"} (${source})` : key,
    };
  }
  const [detail] = arrayField(json, "details");
  return {
    providerCode:
      stringField(detail, "violation") ?? stringField(json, "error"),
    message:
      (detail
        ? `${stringField(detail, "field") ?? ""} ${stringField(detail, "message") ?? ""}`.trim()
        : null) ?? stringField(json, "message"),
  };
}

async function call(context: Context, path: string, init: RequestInit = {}) {
  return providerRequest(
    context.fetch,
    `${LEXWARE_BASE_URL}${path}`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${requireSecret(context.secret)}`,
        ...init.headers,
      },
    },
    readLexwareError,
  );
}

function amount(cents: number): number {
  return Math.round(cents) / 100;
}

export function lexwareVoucherBody(
  document: Pick<OutgoingDocument, "kind" | "number" | "issueDate">,
  voucher: LexwareVoucherInput,
) {
  const items = voucher.lines.map((line) => ({
    amount: amount(line.netCents),
    taxAmount: amount(line.taxCents),
    taxRatePercent: line.ratePercent,
    categoryId: line.categoryId,
  }));
  const totalTaxCents = voucher.lines.reduce(
    (sum, line) => sum + line.taxCents,
    0,
  );
  const totalGrossCents = voucher.lines.reduce(
    (sum, line) => sum + line.netCents + line.taxCents,
    0,
  );
  return {
    type: document.kind === "invoice" ? "salesinvoice" : "salescreditnote",
    voucherNumber: document.number,
    voucherDate: document.issueDate,
    ...(voucher.deliveryDate ? { shippingDate: voucher.deliveryDate } : {}),
    ...(voucher.dueDate ? { dueDate: voucher.dueDate } : {}),
    totalGrossAmount: amount(totalGrossCents),
    totalTaxAmount: amount(totalTaxCents),
    taxType: "net",
    useCollectiveContact: true,
    remark: voucher.remark.slice(0, 1000),
    voucherItems: items,
  };
}

export const lexwareAdapter: DeliveryAdapter<LexwareConnectionConfig> = {
  provider: "lexware_office",
  async verify(context) {
    const response = await call(context, "/v1/profile");
    return { accountName: stringField(response.json, "companyName") };
  },
  lookup() {
    return Promise.resolve(null);
  },
  async send(context, document) {
    if (!document.voucher || document.voucher.lines.length === 0) {
      throw new DeliveryError({
        code: "configuration",
        message: "The voucher has no lines.",
      });
    }
    const created = await call(context, "/v1/vouchers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(lexwareVoucherBody(document, document.voucher)),
    });
    const reference = stringField(created.json, "id");
    if (!reference) {
      throw new DeliveryError({
        code: "unknown",
        message: "Lexware Office created the voucher but returned no id.",
      });
    }
    if (context.config.attachEInvoice && document.syntax !== "json") {
      const multipart = multipartBody(
        [
          {
            name: "file",
            contentType: document.mimeType,
            fileName: document.fileName,
            value: payloadBytes(document.payload, document.syntax),
          },
        ],
        `----einvoice${reference.replace(/[^A-Za-z0-9]/g, "").slice(0, 32)}`,
      );
      await call(
        context,
        `/v1/vouchers/${encodeURIComponent(reference)}/files`,
        {
          method: "POST",
          headers: { "content-type": multipart.contentType },
          body: multipart.body,
        },
      );
    }
    return { reference, status: "DELIVERED", providerStatus: "open" };
  },
  async status(context, reference) {
    const response = await call(
      context,
      `/v1/payments/${encodeURIComponent(reference)}`,
    );
    const voucherStatus = stringField(response.json, "voucherStatus");
    if (voucherStatus === "paid" || voucherStatus === "paidoff") {
      return {
        status: "PAID",
        providerStatus: voucherStatus,
        providerStatusCode: voucherStatus,
        reason: null,
        at: dateField(response.json, "paidDate"),
      };
    }
    if (voucherStatus === "voided") {
      return {
        status: "REJECTED",
        providerStatus: voucherStatus,
        providerStatusCode: voucherStatus,
        reason: "voided",
        at: null,
      };
    }
    return { ...NO_CHANGE, providerStatus: voucherStatus };
  },
  lifecycle() {
    return Promise.resolve(null);
  },
};

export async function listLexwareCategories(
  context: Context,
): Promise<{ id: string; name: string; groupName: string | null }[]> {
  const response = await call(context, "/v1/posting-categories");
  const entries = Array.isArray(response.json) ? response.json : [];
  return entries.flatMap((entry) => {
    const id = stringField(entry, "id");
    const name = stringField(entry, "name");
    if (!id || !name || stringField(entry, "type") !== "income") return [];
    return [{ id, name, groupName: stringField(entry, "groupName") }];
  });
}
