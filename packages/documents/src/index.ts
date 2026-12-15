export { LabelHtml, type LabelData } from "./LabelHtml.js";
export { renderIntervalReportHtml } from "./IntervalReportHtml.js";
export {
  renderFleetStatusReportHtml,
  classifyFleetDueStatus,
  type FleetStatusAsset,
} from "./FleetStatusReportHtml.js";
export {
  AccreditationSealSvg,
  AccreditationTextMark,
} from "@calibra-facil/accreditation-seal";
export {
  ServiceOrderIntakeDocumentHtml,
  ServiceOrderDeliveryReceiptHtml,
  ServiceOrderQuoteHtml,
  ServiceOrderTagHtml,
  type ServiceOrderDeliveryReceiptData,
  type ServiceOrderDocumentData,
  type ServiceOrderQuoteData,
  type ServiceOrderTagData,
} from "./ServiceOrderHtml.js";
export {
  renderLabelHtml,
  renderServiceOrderDeliveryReceiptHtml,
  renderServiceOrderIntakeDocumentHtml,
  renderServiceOrderQuoteHtml,
  renderServiceOrderTagHtml,
  type ServiceOrderDocumentRenderOptions,
} from "./service-order/render.js";
export { serviceOrderDocumentMessages } from "./service-order/messages/index.js";
export type { RequestedService } from "./service-order/messages/types.js";
export {
  OotNotificationHtml,
  type OotNotificationDocumentData,
} from "./OotNotificationHtml.js";
export { CalibrationCertificateHtml } from "./certificate/CalibrationCertificateHtml.js";
export {
  certificateFooterHtml,
  certificateHeaderHtml,
  certificateHeaderHtmlFor,
} from "./certificate/certificate-styles.js";
export {
  certificateMessages,
  fillMessage,
  secondaryCertificateMessages,
  type CertificateMessages,
} from "./certificate/messages/index.js";
export type {
  CalibrationCertificateData,
  CertificateResultRow,
  CertificateResultTable,
  CertificateStandard,
} from "./certificate/types.js";
export {
  DanfseHtml,
  type DanfseDocumentData,
  type DanfseProps,
} from "./DanfseHtml.js";
export {
  BillingDocumentHtml,
  billingDocumentLanguage,
  renderBillingDocumentHtml,
  taxLineLabel,
  IN_APP_INVOICE_COUNTRIES,
  type BillingDocumentPrintInput,
  type PrintedIdentifier,
} from "./billing/BillingDocumentHtml.js";
export {
  BILLING_DOCUMENT_MESSAGES,
  type BillingDocumentLanguage,
} from "./billing/messages.js";
