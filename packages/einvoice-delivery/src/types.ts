import type {
  EInvoiceConnectionConfig,
  EInvoiceDeliveryEnvironment,
  EInvoiceDeliveryErrorCode,
  EInvoiceDeliveryProvider,
  EInvoiceTransmissionStatus,
} from "@calibra-facil/shared/einvoice-delivery";
import { isRetryableEInvoiceDeliveryError } from "@calibra-facil/shared/einvoice-delivery";

export type DeliveryFetch = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

export type DeliveryContext<
  TConfig extends EInvoiceConnectionConfig = EInvoiceConnectionConfig,
> = {
  fetch: DeliveryFetch;
  environment: EInvoiceDeliveryEnvironment;
  config: TConfig;
  secret: string | null;
};

export type RecipientIdentifier = {
  scheme: string;
  identifier: string;
};

export type DocumentKind = "invoice" | "credit_note";

export type LexwareVoucherLine = {
  ratePercent: number;
  netCents: number;
  taxCents: number;
  categoryId: string;
};

export type LexwareVoucherInput = {
  lines: readonly LexwareVoucherLine[];
  dueDate: string | null;
  deliveryDate: string | null;
  remark: string;
};

export type AccountingAddress = {
  lines: string[];
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
};

export type AccountingCustomer = {
  key: string;
  name: string;
  email: string | null;
  taxNumber: string | null;
  address: AccountingAddress;
};

export type AccountingLine = {
  description: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  discountCents: number;
  taxCents: number;
  taxKey: string;
  taxable: boolean;
  providerTaxCode: string | null;
};

export type AccountingDocumentInput = {
  customer: AccountingCustomer;
  contactId: string | null;
  currency: string;
  dueDate: string | null;
  reference: string | null;
  memo: string | null;
  lines: AccountingLine[];
  discountCents: number;
  taxCents: number;
  totalCents: number;
  originalInvoiceId: string | null;
};

export type AttachedPdf = {
  fileName: string;
  bytes: Uint8Array;
};

export type OutgoingDocument = {
  kind: DocumentKind;
  number: string;
  issueDate: string;
  trackingId: string;
  fileName: string;
  mimeType: string;
  payload: string;
  syntax: "ubl" | "cii" | "factur-x" | "json";
  recipient: RecipientIdentifier | null;
  processingRule: string | null;
  voucher: LexwareVoucherInput | null;
  accounting: AccountingDocumentInput | null;
  pdf: AttachedPdf | null;
};

export type SendResult = {
  reference: string;
  status: Extract<EInvoiceTransmissionStatus, "SUBMITTED" | "DELIVERED">;
  providerStatus: string | null;
  contactId?: string;
  providerTaxCents?: number | null;
  warnings?: string[];
};

export type RemoteStatus = {
  status: EInvoiceTransmissionStatus | null;
  providerTaxCents?: number | null;
  providerStatus: string | null;
  providerStatusCode: string | null;
  reason: string | null;
  at: Date | null;
};

export type LookupResult = {
  registered: boolean;
  acceptsDocument: boolean;
};

export type VerifyResult = {
  accountName: string | null;
};

export type LifecycleEvent = {
  documentNumber: string;
  statusCode: string;
  status: EInvoiceTransmissionStatus | null;
  providerStatus: string;
  reason: string | null;
  at: Date | null;
};

export type LifecyclePage = {
  events: LifecycleEvent[];
  cursor: string | null;
};

export interface DeliveryAdapter<
  TConfig extends EInvoiceConnectionConfig = EInvoiceConnectionConfig,
> {
  readonly provider: EInvoiceDeliveryProvider;
  verify(context: DeliveryContext<TConfig>): Promise<VerifyResult>;
  lookup(
    context: DeliveryContext<TConfig>,
    recipient: RecipientIdentifier,
    kind: DocumentKind,
  ): Promise<LookupResult | null>;
  send(
    context: DeliveryContext<TConfig>,
    document: OutgoingDocument,
  ): Promise<SendResult>;
  status(
    context: DeliveryContext<TConfig>,
    reference: string,
    kind: DocumentKind,
  ): Promise<RemoteStatus>;
  lifecycle(
    context: DeliveryContext<TConfig>,
    cursor: string | null,
  ): Promise<LifecyclePage | null>;
}

export class DeliveryError extends Error {
  readonly code: EInvoiceDeliveryErrorCode;
  readonly providerCode: string | null;
  readonly httpStatus: number | null;

  constructor(input: {
    code: EInvoiceDeliveryErrorCode;
    message: string;
    providerCode?: string | null;
    httpStatus?: number | null;
  }) {
    super(input.message);
    this.name = "DeliveryError";
    this.code = input.code;
    this.providerCode = input.providerCode ?? null;
    this.httpStatus = input.httpStatus ?? null;
  }

  get retryable(): boolean {
    return isRetryableEInvoiceDeliveryError(this.code);
  }
}

export function isDeliveryError(error: unknown): error is DeliveryError {
  return error instanceof DeliveryError;
}

export const NO_CHANGE: RemoteStatus = {
  status: null,
  providerStatus: null,
  providerStatusCode: null,
  reason: null,
  at: null,
};
