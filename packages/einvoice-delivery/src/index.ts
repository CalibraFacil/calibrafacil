import type { EInvoiceConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { afnorFlowAdapter } from "./afnor";
import {
  fattureInCloudAdapter,
  fattureInCloudLegalFile,
} from "./fatture-in-cloud";
import { holdedAdapter, holdedLegalFile } from "./holded";
import { moloniAdapter, moloniLegalFile } from "./moloni";
import { billitAdapter } from "./billit";
import { cancel as cancelCfdi, swSapienAdapter } from "./cfdi/sw";
import { ksefAdapter } from "./ksef/client";
import { lexwareAdapter } from "./lexware";
import { quickbooksAdapter } from "./quickbooks";
import { xeroAdapter } from "./xero";
import { storecoveAdapter } from "./storecove";
import {
  DeliveryError,
  type CancellationRequest,
  type CancellationResult,
  type DeliveryContext,
  type DocumentKind,
  type LifecyclePage,
  type LegalFile,
  type LegalFileKind,
  type LookupResult,
  type OutgoingDocument,
  type RecipientIdentifier,
  type RemoteStatus,
  type SendResult,
  type VerifyResult,
} from "./types";

export * from "./types";
export { DELIVERY_USER_AGENT } from "./http";
export { laterStatus, peppolResponse, frLifecycle } from "./status";
export { readCdarLifecycle } from "./cdar";
export { readStorecoveWebhook, storecoveScheme } from "./storecove";
export { listLexwareCategories } from "./lexware";
export {
  listQuickBooksItems,
  listQuickBooksTaxCodes,
  quickbooksCompany,
  quickbooksPaymentTargets,
  type AccountingOption,
} from "./quickbooks";
export { listXeroAccounts, listXeroTaxRates, xeroOrganisation } from "./xero";
export {
  connectionsOfThisAuthorization,
  exchangeAuthorizationCode,
  listXeroConnections,
  oauthAuthorizationUrl,
  refreshAccessToken,
  revokeToken,
  type OAuthApp,
  type OAuthTokenBundle,
  type XeroConnection,
} from "./oauth";
export {
  readQuickBooksWebhook,
  readXeroWebhook,
  verifyIntuitSignature,
  verifyXeroSignature,
  type AccountingChange,
} from "./webhooks";
export {
  createFattureInCloudSubscription,
  deleteFattureInCloudSubscription,
  fattureInCloudRecipient,
  listFattureInCloudCompanies,
  listFattureInCloudVatTypes,
  readFattureInCloudWebhook,
  verifyFattureInCloudToken,
  type FattureInCloudVatType,
} from "./fatture-in-cloud";
export {
  findMoloniProduct,
  listMoloniCompanies,
  listMoloniOptions,
  type MoloniOptions,
} from "./moloni";
export {
  createHoldedWebhook,
  deleteHoldedWebhook,
  listHoldedOptions,
  readHoldedCredential,
  readHoldedWebhook,
  serializeHoldedCredential,
  verifyHoldedSignature,
  type HoldedOptions,
} from "./holded";
export {
  buildFa3,
  FA3_FORM_CODE,
  type Fa3Correction,
  type Fa3Problem,
} from "./ksef/fa3";
export { KSEF_INVOICE_STATUS_TEXT } from "./ksef/client";
export {
  buildCfdiDraft,
  buildPaymentDraft,
  localTimestamp,
  zonedToUtc,
  type CfdiProblem,
} from "./cfdi/draft";
export type { CfdiDraft } from "./cfdi/model";
export {
  CsdError,
  csdSigner,
  openCsd,
  readCsdCertificate,
  type CsdProblem,
  type CsdSummary,
} from "./cfdi/csd";
export {
  buildDatevArchive,
  buildDatevBuchungsstapel,
  datevFileName,
  type DatevAttachment,
  type DatevBatchInput,
  type DatevBookingLine,
  type DatevRevenueKind,
} from "./datev";

function noTransport(): never {
  throw new DeliveryError({
    code: "configuration",
    message: "DATEV is an export: nothing is sent over the network.",
  });
}

export function verifyConnection(
  context: DeliveryContext,
): Promise<VerifyResult> {
  const config: EInvoiceConnectionConfig = context.config;
  switch (config.provider) {
    case "billit":
      return billitAdapter.verify({ ...context, config });
    case "storecove":
      return storecoveAdapter.verify({ ...context, config });
    case "pennylane":
    case "afnor_pa":
      return afnorFlowAdapter.verify({ ...context, config });
    case "lexware_office":
      return lexwareAdapter.verify({ ...context, config });
    case "datev":
      return Promise.resolve({ accountName: null });
    case "quickbooks_online":
      return quickbooksAdapter.verify({ ...context, config });
    case "xero":
      return xeroAdapter.verify({ ...context, config });
    case "fatture_in_cloud":
      return fattureInCloudAdapter.verify({ ...context, config });
    case "moloni":
      return moloniAdapter.verify({ ...context, config });
    case "holded":
      return holdedAdapter.verify({ ...context, config });
    case "ksef":
      return ksefAdapter.verify({ ...context, config });
    case "sw_sapien":
      return swSapienAdapter.verify({ ...context, config });
  }
}

export function lookupRecipient(
  context: DeliveryContext,
  recipient: RecipientIdentifier,
  kind: DocumentKind,
): Promise<LookupResult | null> {
  const config: EInvoiceConnectionConfig = context.config;
  switch (config.provider) {
    case "billit":
      return billitAdapter.lookup({ ...context, config }, recipient, kind);
    case "storecove":
      return storecoveAdapter.lookup({ ...context, config }, recipient, kind);
    case "pennylane":
    case "afnor_pa":
    case "lexware_office":
    case "datev":
    case "quickbooks_online":
    case "xero":
    case "fatture_in_cloud":
    case "moloni":
    case "holded":
    case "ksef":
    case "sw_sapien":
      return Promise.resolve(null);
  }
}

export function sendDocument(
  context: DeliveryContext,
  document: OutgoingDocument,
): Promise<SendResult> {
  const config: EInvoiceConnectionConfig = context.config;
  switch (config.provider) {
    case "billit":
      return billitAdapter.send({ ...context, config }, document);
    case "storecove":
      return storecoveAdapter.send({ ...context, config }, document);
    case "pennylane":
    case "afnor_pa":
      return afnorFlowAdapter.send({ ...context, config }, document);
    case "lexware_office":
      return lexwareAdapter.send({ ...context, config }, document);
    case "quickbooks_online":
      return quickbooksAdapter.send({ ...context, config }, document);
    case "xero":
      return xeroAdapter.send({ ...context, config }, document);
    case "fatture_in_cloud":
      return fattureInCloudAdapter.send({ ...context, config }, document);
    case "moloni":
      return moloniAdapter.send({ ...context, config }, document);
    case "holded":
      return holdedAdapter.send({ ...context, config }, document);
    case "datev":
      return noTransport();
    case "ksef":
      return ksefAdapter.send({ ...context, config }, document);
    case "sw_sapien":
      return swSapienAdapter.send({ ...context, config }, document);
  }
}

export function remoteStatus(
  context: DeliveryContext,
  reference: string,
  kind: DocumentKind,
  verificationUrl: string | null = null,
): Promise<RemoteStatus> {
  const config: EInvoiceConnectionConfig = context.config;
  switch (config.provider) {
    case "billit":
      return billitAdapter.status({ ...context, config }, reference, kind);
    case "storecove":
      return storecoveAdapter.status({ ...context, config }, reference, kind);
    case "pennylane":
    case "afnor_pa":
      return afnorFlowAdapter.status({ ...context, config }, reference, kind);
    case "lexware_office":
      return lexwareAdapter.status({ ...context, config }, reference, kind);
    case "quickbooks_online":
      return quickbooksAdapter.status({ ...context, config }, reference, kind);
    case "xero":
      return xeroAdapter.status({ ...context, config }, reference, kind);
    case "fatture_in_cloud":
      return fattureInCloudAdapter.status(
        { ...context, config },
        reference,
        kind,
      );
    case "moloni":
      return moloniAdapter.status({ ...context, config }, reference, kind);
    case "holded":
      return holdedAdapter.status({ ...context, config }, reference, kind);
    case "datev":
      return noTransport();
    case "ksef":
      return ksefAdapter.status({ ...context, config }, reference, kind);
    case "sw_sapien":
      return swSapienAdapter.status(
        { ...context, config },
        verificationUrl ?? "",
        kind,
      );
  }
}

export function cancelClearance(
  context: DeliveryContext,
  request: CancellationRequest,
): Promise<CancellationResult> {
  const config: EInvoiceConnectionConfig = context.config;
  if (config.provider === "sw_sapien") {
    return cancelCfdi({ ...context, config }, request);
  }
  return Promise.reject(
    new DeliveryError({
      code: "configuration",
      message: "This channel has no cancellation: issue a credit note instead.",
    }),
  );
}

export function pollLifecycle(
  context: DeliveryContext,
  cursor: string | null,
): Promise<LifecyclePage | null> {
  const config: EInvoiceConnectionConfig = context.config;
  switch (config.provider) {
    case "pennylane":
    case "afnor_pa":
      return afnorFlowAdapter.lifecycle({ ...context, config }, cursor);
    case "billit":
    case "storecove":
    case "lexware_office":
    case "datev":
    case "quickbooks_online":
    case "xero":
    case "fatture_in_cloud":
    case "moloni":
    case "holded":
    case "ksef":
    case "sw_sapien":
      return Promise.resolve(null);
  }
}

export function legalInvoiceFile(
  context: DeliveryContext,
  reference: string,
  kind: DocumentKind,
  file: LegalFileKind,
): Promise<LegalFile | null> {
  const config: EInvoiceConnectionConfig = context.config;
  switch (config.provider) {
    case "fatture_in_cloud":
      return fattureInCloudLegalFile({ ...context, config }, reference, file);
    case "moloni":
      return moloniLegalFile({ ...context, config }, reference, file);
    case "holded":
      return holdedLegalFile({ ...context, config }, reference, kind, file);
    case "billit":
    case "storecove":
    case "pennylane":
    case "afnor_pa":
    case "lexware_office":
    case "datev":
    case "quickbooks_online":
    case "xero":
    case "ksef":
    case "sw_sapien":
      return Promise.resolve(null);
  }
}
