export { type EmailBrand } from "./emails/components/email-layout";
export {
  emailText,
  DEFAULT_EMAIL_LOCALE,
  type EmailLocale,
  type EmailText,
} from "./src/i18n";
export {
  acceptLanguageLocale,
  customerEmailLocale,
  firstEmailLocale,
  labEmailLocale,
  storedEmailLocale,
  type LabLanguageSignals,
} from "./src/locale";

export {
  OrganizationInvitationEmail,
  organizationInvitationEmailSubject,
} from "./emails/organization-invitation-email";
export { NotificationEmail } from "./emails/notification-email";
export { CertificateReadyEmail } from "./emails/certificate-ready-email";
export { AssetOotEmail } from "./emails/asset-oot-email";
export { AuditPackReadyEmail } from "./emails/audit-pack-ready-email";
export { CertificateAmendedEmail } from "./emails/certificate-amended-email";
export { JobNotificationEmail } from "./emails/job-notification-email";
export { ComplianceAlertEmail } from "./emails/compliance-alert-email";
export { NCNotificationEmail } from "./emails/nc-notification-email";
export {
  OotNotificationEmail,
  ootNotificationEmailSubject,
} from "./emails/oot-notification-email";
export { CompetenceNotificationEmail } from "./emails/competence-notification-email";
export {
  PortalInvitationEmail,
  portalInvitationEmailSubject,
} from "./emails/portal-invitation-email";
export {
  PortalMagicLinkEmail,
  portalMagicLinkEmailSubject,
} from "./emails/portal-magic-link-email";
export {
  LabAccessLinkEmail,
  labAccessLinkEmailSubject,
  labAccountSetupEmailSubject,
} from "./emails/lab-access-link-email";
export { LabOtpEmail, labOtpEmailSubject } from "./emails/lab-otp-email";
export { CalibrationRequestEmail } from "./emails/calibration-request-email";
export {
  PortalDueDigestEmail,
  portalDueDigestEmailSubject,
  type PortalDueDigestFrequency,
  type PortalDueDigestItem,
} from "./emails/portal-due-digest-email";

export {
  ServiceOrderCreatedEmail,
  serviceOrderCreatedEmailSubject,
} from "./emails/service-order-created-email";
export {
  QuoteEmail,
  quoteEmailSubject,
  type QuoteEmailItem,
} from "./emails/quote-email";
export {
  QuoteApprovedEmail,
  quoteApprovedEmailSubject,
} from "./emails/quote-approved-email";
export {
  QuoteRejectedEmail,
  quoteRejectedEmailSubject,
} from "./emails/quote-rejected-email";

export {
  ServiceOrderStatusEmail,
  SERVICE_ORDER_EMAIL_STATUSES,
  sendsServiceOrderStatusEmail,
  serviceOrderStatusEmailRequirement,
  serviceOrderStatusEmailSubject,
  type ServiceOrderEmailStatus,
  type ServiceOrderStatusEmailProps,
} from "./emails/service-order-status-email";

export { VisitNotificationEmail } from "./emails/visit-notification-email";
