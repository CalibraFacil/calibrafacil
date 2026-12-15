import type {
  EInvoiceChannelBlock,
  EInvoiceChannelOptionDto,
} from "@calibra-facil/contracts/einvoice-delivery";
import {
  EMAIL_ENDPOINT_SCHEME,
  buildEInvoice,
  einvoiceFileName,
  einvoiceMimeType,
  isLeitwegId,
  serializeEInvoice,
  type EInvoice,
  type EInvoiceFormat,
  type EInvoiceSource,
} from "@calibra-facil/einvoice";
import {
  buildCfdiDraft,
  buildFa3,
  type LexwareVoucherInput,
  type LexwareVoucherLine,
  type OutgoingDocument,
} from "@calibra-facil/einvoice-delivery";
import type { CfdiSendOptions } from "@calibra-facil/shared/clearance";
import {
  EINVOICE_DELIVERY_CHANNELS,
  einvoiceDeliveryChannelOf,
  einvoiceDeliveryProvidersForCountry,
  isConnectFirstProvider,
  type LegalInvoiceConnectionConfig,
  type EInvoiceConnectionConfig,
  type EInvoiceDeliveryChannel,
  type EInvoiceDeliveryEnvironment,
  type EInvoiceDeliveryProvider,
  type LexwareConnectionConfig,
  type SwSapienConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import type { BillingPartySnapshot } from "@calibra-facil/shared/tax";
import { planAccounting, type AccountingConfig } from "./accounting-plan";
import { LEGAL_FORMATS, planLegalInvoice } from "./legal-plan";

export type SubjectKind = "invoice" | "credit_note";

export type OriginalClearance = {
  number: string | null;
  open: boolean;
};

export type DeliverySubject = {
  kind: SubjectKind;
  id: number;
  unitId: number;
  issued: boolean;
  number: string;
  issueDate: string;
  dueDate: string | null;
  currency: string;
  source: EInvoiceSource;
  sellerCountry: string | null;
  customerName: string;
  customerKey: string;
  taxJurisdiction: string | null;
  taxCents: number;
  customerId: number | null;
  correctionReason: string | null;
  originals: Partial<Record<"ksef" | "cfdi", OriginalClearance>>;
};

export type PlannedConnection = {
  id: string;
  provider: EInvoiceDeliveryProvider;
  channel: EInvoiceDeliveryChannel;
  environment: EInvoiceDeliveryEnvironment;
  status: string;
  config: EInvoiceConnectionConfig;
  hasCertificate: boolean;
};

const CLEARANCE_SYSTEM_NAME = "CalibraFácil";

const CFDI_VALIDATION_OPTIONS: CfdiSendOptions = {
  kind: "cfdi",
  receiverTaxRegime: "601",
  use: "G03",
  paymentMethod: "PUE",
  paymentForm: "03",
};

export type PlannedPayload = Omit<OutgoingDocument, "trackingId" | "pdf"> & {
  format: string;
};

export type ChannelPlan = {
  option: EInvoiceChannelOptionDto;
  payload: PlannedPayload | null;
};

type Built = { invoice: EInvoice; problems: string[] };

function build(source: EInvoiceSource, format: EInvoiceFormat): Built | null {
  const built = buildEInvoice(source, format, { allowProblems: true });
  if (!built.invoice) return null;
  return {
    invoice: built.invoice,
    problems: built.problems
      .filter((entry) => entry.code !== "format_not_offered")
      .map((entry) =>
        entry.line === null ? entry.code : `${entry.code}:${entry.line}`,
      ),
  };
}

function hasIdentifier(party: BillingPartySnapshot, schemes: string[]) {
  return party.identifiers.some(
    (identifier) =>
      schemes.includes(identifier.scheme) && identifier.value.trim() !== "",
  );
}

export function frenchProcessingRule(
  subject: Pick<DeliverySubject, "source">,
): string {
  const buyer = subject.source.buyer;
  if (buyer.kind === "person") return "B2C";
  if (buyer.country !== "FR") return "B2BInt";
  if (buyer.kind === "public_body") return "B2G";
  return "B2B";
}

export function isPublicBuyer(subject: Pick<DeliverySubject, "source">) {
  return (
    subject.source.buyer.kind === "public_body" ||
    isLeitwegId(subject.source.buyerReference)
  );
}

function emptyOption(
  channel: EInvoiceDeliveryChannel,
  connection: PlannedConnection | null,
): EInvoiceChannelOptionDto {
  return {
    channel,
    provider: connection?.provider ?? null,
    connectionId: connection?.id ?? null,
    environment: connection?.environment ?? null,
    format: null,
    processingRule: null,
    recipientScheme: null,
    recipientIdentifier: null,
    block: null,
    problems: [],
  };
}

function blocked(
  option: EInvoiceChannelOptionDto,
  block: EInvoiceChannelBlock,
  problems: string[] = [],
): ChannelPlan {
  return { option: { ...option, block, problems }, payload: null };
}

function xmlPayload(
  subject: DeliverySubject,
  format: EInvoiceFormat,
  invoice: EInvoice,
  syntax: "ubl" | "cii",
) {
  return {
    kind: subject.kind,
    number: subject.number,
    issueDate: subject.issueDate,
    fileName: einvoiceFileName(format, subject.number),
    mimeType: einvoiceMimeType(format),
    payload: serializeEInvoice(invoice, format),
    syntax,
    format,
    accounting: null,
  };
}

function planPeppol(
  subject: DeliverySubject,
  option: EInvoiceChannelOptionDto,
): ChannelPlan {
  const built = build(subject.source, "peppol-bis");
  const withFormat = { ...option, format: "peppol-bis" };
  if (!built) return blocked(withFormat, "document_invalid");
  if (built.problems.length > 0) {
    return blocked(withFormat, "document_invalid", built.problems);
  }
  const address = built.invoice.buyer.electronicAddress;
  if (!address?.scheme || address.scheme === EMAIL_ENDPOINT_SCHEME) {
    return blocked(withFormat, "recipient_missing");
  }
  const recipient = { scheme: address.scheme, identifier: address.value };
  return {
    option: {
      ...withFormat,
      recipientScheme: recipient.scheme,
      recipientIdentifier: recipient.identifier,
    },
    payload: {
      ...xmlPayload(subject, "peppol-bis", built.invoice, "ubl"),
      recipient,
      processingRule: null,
      voucher: null,
    },
  };
}

function planFrenchPlatform(
  subject: DeliverySubject,
  option: EInvoiceChannelOptionDto,
): ChannelPlan {
  const processingRule = frenchProcessingRule(subject);
  const withFormat = { ...option, format: "en16931-cii", processingRule };
  if (
    processingRule === "B2B" &&
    !hasIdentifier(subject.source.buyer, ["FR_SIREN", "FR_SIRET"])
  ) {
    return blocked(withFormat, "recipient_missing");
  }
  const built = build(subject.source, "en16931-cii");
  if (!built) return blocked(withFormat, "document_invalid");
  if (built.problems.length > 0) {
    return blocked(withFormat, "document_invalid", built.problems);
  }
  return {
    option: withFormat,
    payload: {
      ...xmlPayload(subject, "en16931-cii", built.invoice, "cii"),
      recipient: null,
      processingRule,
      voucher: null,
    },
  };
}

function lexwareCategory(
  config: LexwareConnectionConfig,
  category: string,
  ratePercent: number,
): string | null {
  if (category === "AE") return config.categories.reverseCharge;
  if (category === "E") return config.categories.exempt;
  if (category === "O" || category === "Z") return config.categories.export;
  return ratePercent > 0
    ? config.categories.domestic
    : config.categories.export;
}

function lexwareVoucher(
  subject: Pick<
    DeliverySubject,
    "source" | "dueDate" | "customerName" | "number"
  >,
  invoice: EInvoice,
  config: LexwareConnectionConfig,
): LexwareVoucherInput | null {
  const lines: LexwareVoucherLine[] = [];
  for (const breakdown of invoice.vatBreakdown) {
    const ratePercent = Number(breakdown.ratePercent ?? "0");
    const categoryId = lexwareCategory(config, breakdown.category, ratePercent);
    if (!categoryId) return null;
    lines.push({
      ratePercent,
      netCents: breakdown.taxableCents,
      taxCents: breakdown.taxCents,
      categoryId,
    });
  }
  return {
    lines,
    dueDate: subject.dueDate,
    deliveryDate: subject.source.deliveryDate,
    remark: `${subject.number} · ${subject.customerName}`,
  };
}

function planLexware(
  subject: DeliverySubject,
  option: EInvoiceChannelOptionDto,
  config: LexwareConnectionConfig,
): ChannelPlan {
  if (subject.currency !== "EUR") {
    return blocked(option, "currency_not_supported");
  }
  const attachFormat: EInvoiceFormat = "xrechnung-ubl";
  const built = build(subject.source, attachFormat);
  if (!built) return blocked(option, "document_invalid");
  const voucher = lexwareVoucher(subject, built.invoice, config);
  if (!voucher) return blocked(option, "category_missing");
  const attach = config.attachEInvoice && built.problems.length === 0;
  const xml = xmlPayload(subject, attachFormat, built.invoice, "ubl");
  return {
    option: { ...option, format: attach ? attachFormat : "lexware-voucher" },
    payload: attach
      ? { ...xml, recipient: null, processingRule: null, voucher }
      : {
          ...xml,
          fileName: `${xml.fileName}.json`,
          mimeType: "application/json",
          payload: JSON.stringify(voucher),
          syntax: "json",
          format: "lexware-voucher",
          recipient: null,
          processingRule: null,
          voucher,
        },
  };
}

export const ACCOUNTING_FORMATS = {
  quickbooks_online: "quickbooks-json",
  xero: "xero-json",
} as const;

function planBookkeeping(
  subject: DeliverySubject,
  option: EInvoiceChannelOptionDto,
  config: AccountingConfig,
): ChannelPlan {
  const format = ACCOUNTING_FORMATS[config.provider];
  const withFormat = { ...option, format };
  const planned = planAccounting(subject, config);
  if (planned.missing.length > 0) {
    return blocked(withFormat, "mapping_missing", planned.missing);
  }
  return {
    option: withFormat,
    payload: {
      kind: subject.kind,
      number: subject.number,
      issueDate: subject.issueDate,
      fileName: `${subject.number}.${format}`,
      mimeType: "application/json",
      payload: JSON.stringify(planned.input),
      syntax: "json",
      format,
      recipient: null,
      processingRule: null,
      voucher: null,
      accounting: planned.input,
    },
  };
}

function planLegal(
  subject: DeliverySubject,
  option: EInvoiceChannelOptionDto,
  config: LegalInvoiceConnectionConfig,
): ChannelPlan {
  const format = LEGAL_FORMATS[config.provider];
  const withFormat = { ...option, format };
  const planned = planLegalInvoice(subject, config);
  if (!planned.ok) return blocked(withFormat, planned.block, planned.problems);
  return {
    option: withFormat,
    payload: {
      kind: subject.kind,
      number: subject.number,
      issueDate: subject.issueDate,
      fileName: `${subject.number}.${format}`,
      mimeType: "application/json",
      payload: JSON.stringify({
        accounting: planned.accounting,
        legal: planned.legal,
      }),
      syntax: "json",
      format,
      recipient: null,
      processingRule: null,
      voucher: null,
      accounting: planned.accounting,
      legal: planned.legal,
    },
  };
}

function planKsef(
  subject: DeliverySubject,
  option: EInvoiceChannelOptionDto,
  now: Date,
): ChannelPlan {
  const withFormat = { ...option, format: "ksef-fa3" };
  const original = subject.originals.ksef;
  if (subject.kind === "credit_note" && original?.open && !original.number) {
    return blocked(withFormat, "original_not_cleared");
  }
  const preceding = subject.source.precedingInvoice;
  const built = buildFa3({
    source: subject.source,
    createdAt: now,
    systemName: CLEARANCE_SYSTEM_NAME,
    correction:
      subject.kind === "credit_note" && preceding
        ? {
            originalNumber: preceding.number,
            originalIssueDate: preceding.issueDate ?? subject.issueDate,
            originalKsefNumber: original?.number ?? null,
            reason: subject.correctionReason,
          }
        : null,
  });
  if (!built.ok) return blocked(withFormat, "document_invalid", built.problems);
  return {
    option: withFormat,
    payload: {
      kind: subject.kind,
      number: subject.number,
      issueDate: subject.issueDate,
      fileName: `${subject.number}.xml`,
      mimeType: "application/xml",
      payload: built.xml,
      syntax: "fa3",
      format: "ksef-fa3",
      recipient: null,
      processingRule: null,
      voucher: null,
      accounting: null,
    },
  };
}

function planCfdi(
  subject: DeliverySubject,
  option: EInvoiceChannelOptionDto,
  connection: PlannedConnection,
  config: SwSapienConnectionConfig,
  options: CfdiSendOptions | null,
): ChannelPlan {
  const withFormat = { ...option, format: "cfdi-4.0" };
  if (!connection.hasCertificate) {
    return blocked(withFormat, "certificate_missing");
  }
  const original = subject.originals.cfdi;
  if (subject.kind === "credit_note" && !original?.number) {
    return blocked(withFormat, "original_not_cleared");
  }
  const built = buildCfdiDraft({
    source: subject.source,
    config,
    options: options ?? CFDI_VALIDATION_OPTIONS,
    originalUuid: original?.number ?? null,
  });
  if (!built.ok) return blocked(withFormat, "document_invalid", built.problems);
  return {
    option: withFormat,
    payload: {
      kind: subject.kind,
      number: subject.number,
      issueDate: subject.issueDate,
      fileName: `${subject.number}.xml`,
      mimeType: "application/xml",
      payload: JSON.stringify(built.draft),
      syntax: "cfdi",
      format: "cfdi-4.0",
      recipient: null,
      processingRule: null,
      voucher: null,
      accounting: null,
    },
  };
}

export function planChannel(
  subject: DeliverySubject,
  channel: EInvoiceDeliveryChannel,
  connection: PlannedConnection | null,
  alreadySent: boolean,
  extras: { options?: CfdiSendOptions | null; now?: Date } = {},
): ChannelPlan {
  const option = emptyOption(channel, connection);
  if (channel === "datev") return blocked(option, "export_only");
  if (!subject.issued) return blocked(option, "not_issued");
  if (!connection) return blocked(option, "not_connected");
  if (connection.status !== "ACTIVE") {
    return blocked(option, "connection_inactive");
  }
  const config = connection.config;
  const plan =
    config.provider === "fatture_in_cloud" ||
    config.provider === "moloni" ||
    config.provider === "holded"
      ? planLegal(subject, option, config)
      : config.provider === "quickbooks_online" || config.provider === "xero"
        ? planBookkeeping(subject, option, config)
        : config.provider === "lexware_office"
          ? planLexware(subject, option, config)
          : config.provider === "sw_sapien"
            ? planCfdi(
                subject,
                option,
                connection,
                config,
                extras.options ?? null,
              )
            : channel === "ksef"
              ? planKsef(subject, option, extras.now ?? new Date())
              : channel === "peppol"
                ? planPeppol(subject, option)
                : planFrenchPlatform(subject, option);
  if (alreadySent && plan.option.block === null) {
    return { option: { ...plan.option, block: "already_sent" }, payload: null };
  }
  return plan;
}

export function offeredChannels(
  sellerCountry: string | null,
  connections: readonly PlannedConnection[],
): EInvoiceDeliveryChannel[] {
  const fromCountry = einvoiceDeliveryProvidersForCountry(sellerCountry)
    .filter((provider) => !isConnectFirstProvider(provider))
    .map((provider) => einvoiceDeliveryChannelOf(provider));
  const fromConnections = connections.map((connection) => connection.channel);
  return EINVOICE_DELIVERY_CHANNELS.filter(
    (channel) =>
      fromCountry.includes(channel) || fromConnections.includes(channel),
  );
}
