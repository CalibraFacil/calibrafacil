import type {
  LegalInvoiceStatus,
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

export type CfdiSigner = {
  certificateNumber: string;
  certificateBase64: string;
  sign(data: string): string;
  keyBase64: string;
  keyPassword: string;
};

export type DeliveryContext<
  TConfig extends EInvoiceConnectionConfig = EInvoiceConnectionConfig,
> = {
  fetch: DeliveryFetch;
  environment: EInvoiceDeliveryEnvironment;
  config: TConfig;
  secret: string | null;
  signer?: CfdiSigner | null;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
};

export type Clearance = {
  number: string | null;
  at: Date | null;
  receipt: string | null;
  verificationUrl: string | null;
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

export type LegalBuyer = {
  country: string | null;
  publicBody: boolean;
  person: boolean;
  vatNumber: string | null;
  fiscalCode: string | null;
  endpoint: string | null;
  subdivision: string | null;
};

export type LegalLine = {
  ratePercent: string;
  exemptionCode: string | null;
};

export type LegalDocumentInput = {
  issueDate: string;
  language: string | null;
  buyer: LegalBuyer;
  lines: LegalLine[];
  splitPayment: boolean;
  stampDutyCents: number;
  originalLegalNumber: string | null;
  originalIssueDate: string | null;
  notes: string | null;
};

export type LegalInvoiceReading = {
  number: string | null;
  status: LegalInvoiceStatus | null;
  code: string | null;
  detail: string | null;
  at: Date | null;
};

export type LegalFileKind = "pdf" | "xml";

export type LegalFile = {
  fileName: string;
  mimeType: string;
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
  syntax: "ubl" | "cii" | "factur-x" | "json" | "fa3" | "cfdi";
  recipient: RecipientIdentifier | null;
  processingRule: string | null;
  voucher: LexwareVoucherInput | null;
  accounting: AccountingDocumentInput | null;
  pdf: AttachedPdf | null;
  legal?: LegalDocumentInput | null;
};

export type SendResult = {
  reference: string;
  status: Extract<
    EInvoiceTransmissionStatus,
    "SUBMITTED" | "DELIVERED" | "CLEARED"
  >;
  providerStatus: string | null;
  contactId?: string;
  providerTaxCents?: number | null;
  warnings?: string[];
  legal?: LegalInvoiceReading;
  payloadAsSent?: string | null;
  clearance?: Clearance | null;
};

export type RemoteStatus = {
  status: EInvoiceTransmissionStatus | null;
  legal?: LegalInvoiceReading;
  providerTaxCents?: number | null;
  providerStatus: string | null;
  providerStatusCode: string | null;
  reason: string | null;
  at: Date | null;
  clearance?: Clearance | null;
};

export type CancellationRequest = {
  reason: string;
  replacement: string | null;
  clearanceNumber: string;
  receiverId: string;
  totalCents: number;
  seal: string;
};

export type CancellationResult = {
  status: Extract<EInvoiceTransmissionStatus, "CANCEL_REQUESTED" | "CANCELLED">;
  providerStatus: string | null;
  providerStatusCode: string | null;
  receipt: string | null;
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
