export {
  notify,
  planNotifications,
  stageNotifications,
  deliverStagedNotifications,
  getRecipientsByRole,
  sendPortalDueDigests,
  getLabEmailBrand,
  type NotificationPayloads,
  type PortalDigestRunResult,
  type SendNotificationOptions,
  type StagedNotification,
} from "./service";

export {
  decideSigningCertificateExpiryAlert,
  SIGNING_CERTIFICATE_EXPIRY_LEAD_DAYS,
} from "./signing-certificate-expiry";

export { suppressEmail, isEmailSuppressed } from "./suppression";

export { sendOotCustomerEmail } from "./oot-customer-email";
export { customerRecipientLocale } from "./recipient-locale";

export {
  sendServiceOrderCustomerEmail,
  resolveServiceOrderRecipient,
  type ServiceOrderCustomerEmailResult,
} from "./service-order-customer-email";
