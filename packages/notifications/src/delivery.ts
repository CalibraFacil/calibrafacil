import { DEFAULT_NOTIFICATION_PREFERENCES } from "@calibra-facil/schemas";
import type { NotificationContent } from "@calibra-facil/contracts/notification-content";

import { db } from "@calibra-facil/db";
import {
  readPrimaryAccreditation,
  type LabAccreditationProfile,
} from "@calibra-facil/db/primary-accreditation";

import { inOrg } from "./lab-scope";
import {
  notification,
  notificationPreference,
  member,
  portalUser,
  user,
  organization,
  partyIdentifier,
  type NotificationType,
  type NotificationPriority,
  type NotificationChannel,
  type NotificationRelatedEntity,
  type NotificationPreferenceMap,
} from "@calibra-facil/db/schema";
import { eq, and, asc, desc, inArray } from "drizzle-orm";
import { subdivisionShort } from "@calibra-facil/shared/country";
import { resolveLabTimeZone } from "@calibra-facil/shared";
import type { OrgDb } from "@calibra-facil/db/for-org";

import { readEmailConfig, readOriginsConfig } from "@calibra-facil/config";

import { isEmailSuppressed } from "./suppression";
import {
  formatFromEmail,
  formatLabFromHeader,
  getPlatformFromEmail,
  getReplyToEmail,
  isPlatformEmailConfigured,
  sendEmailWithLabSender,
  stripBrandSender,
} from "@calibra-facil/email-sender";
import {
  labEmailSenderResolver,
  resolveLabEmailSender,
} from "@calibra-facil/lab-email-domain";
import { render } from "@react-email/render";
import {
  NotificationEmail,
  AuditPackReadyEmail,
  CertificateAmendedEmail,
  JobNotificationEmail,
  CertificateReadyEmail,
  AssetOotEmail,
  ComplianceAlertEmail,
  NCNotificationEmail,
  CompetenceNotificationEmail,
  CalibrationRequestEmail,
  VisitNotificationEmail,
  type EmailBrand,
} from "@calibra-facil/email";
import { appBaseUrl, portalBaseUrl } from "@calibra-facil/shared/public-urls";
import { log } from "./log";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { accreditationBodyName } from "@calibra-facil/shared/accreditation";
import { notificationEmailText } from "./email-text";
import {
  firstEmailLocale,
  labEmailLocale,
  storedEmailLocale,
  type EmailLocale,
  type LabLanguageSignals,
} from "@calibra-facil/email";

let emailMisconfigWarningLogged = false;

interface JobEmailContext {
  jobId: string;
  jobInternalId: number;
  actorName?: string;
  reason?: string;
}

interface AssetOotEmailContext {
  assetTag: string;
  assetName?: string;
  jobId: string;
  portalUrl: string;
}

interface CertificateEmailContext {
  jobId: string;
  originalJobId?: string;
  assetName?: string;
  customerName?: string;
  reason?: string;
  portalUrl: string;
}

interface AuditPackEmailContext {
  customerName?: string;
  dateFrom: string;
  dateTo: string;
  certificateCount: number;
  expiresAt?: Date;
  portalUrl: string;
}

interface ComplianceEmailContext {
  itemName: string;
  dueDate: string;
  daysRemaining: number;
}

interface NCEmailContext {
  ncNumber: string;
  ncType?: "work" | "equipment" | "documentation" | "out_of_tolerance";
  description?: string;
  capaNumber?: string;
  actorName?: string;
}

interface CompetenceEmailContext {
  subjectName?: string;
  scopeDescription: string;
  dueDate?: string;
  daysRemaining?: number;
  actorName?: string;
}

export interface CalibrationRequestEmailContext {
  requestId: number;
  customerName: string;
  labName?: string;
  itemCount: number;
  requestedDueDate?: Date;
  actorName?: string;
  reason?: string;
  jobCodes?: string[];
}

interface VisitEmailContext {
  customerName: string;
  scheduledAt: Date | null;
  technicianName?: string;
  addressText?: string;
  labName?: string;
  reason?: string;
}

type EmailContext =
  | { type: "job"; data: JobEmailContext }
  | { type: "certificate"; data: CertificateEmailContext }
  | { type: "assetOot"; data: AssetOotEmailContext }
  | { type: "auditPack"; data: AuditPackEmailContext }
  | { type: "compliance"; data: ComplianceEmailContext }
  | { type: "nc"; data: NCEmailContext }
  | { type: "competence"; data: CompetenceEmailContext }
  | { type: "calibrationRequest"; data: CalibrationRequestEmailContext }
  | { type: "visit"; data: VisitEmailContext };

export interface SendNotificationOptions {
  recipientUserId: string;
  organizationId: string;
  type: NotificationType;
  priority?: NotificationPriority;
  content: NotificationContent;
  relatedEntity?: NotificationRelatedEntity;
  actionUrl?: string;
  emailContext?: EmailContext;
  emailBrand?: EmailBrand;
}

export interface NotificationResult {
  notificationId: number | null;
  channels: NotificationChannel[];
  emailSent: boolean;
}

export async function getUserPreferences(userId: string): Promise<{
  preferences: NotificationPreferenceMap;
  emailEnabled: boolean;
  notifySelfActions: boolean;
}> {
  const [prefs] = await db
    .select()
    .from(notificationPreference)
    .where(eq(notificationPreference.userId, userId))
    .limit(1);

  if (!prefs) {
    return {
      preferences: DEFAULT_NOTIFICATION_PREFERENCES,
      emailEnabled: true,
      notifySelfActions: false,
    };
  }

  return {
    preferences: prefs.preferences,
    emailEnabled: prefs.emailEnabled,
    notifySelfActions: prefs.notifySelfActions,
  };
}

type UserPreferences = Awaited<ReturnType<typeof getUserPreferences>>;

export type StagedNotification = {
  options: SendNotificationOptions;
  notificationId: number | null;
  email: boolean;
};

function notificationRow(
  options: SendNotificationOptions,
): typeof notification.$inferInsert {
  return {
    recipientUserId: options.recipientUserId,
    organizationId: options.organizationId,
    type: options.type,
    priority: options.priority ?? "MEDIUM",
    content: options.content,
    relatedEntity: options.relatedEntity,
    actionUrl: options.actionUrl,
    channelsSent: ["IN_APP"],
    status: "UNREAD",
  };
}

export async function stageNotifications(
  o: OrgDb,
  list: readonly SendNotificationOptions[],
): Promise<StagedNotification[]> {
  const preferences = new Map<string, UserPreferences>();
  for (const userId of new Set(list.map((item) => item.recipientUserId))) {
    preferences.set(userId, await getUserPreferences(userId));
  }
  const planned = list.map((options) => {
    const user = preferences.get(options.recipientUserId);
    const typePrefs = user?.preferences[options.type] ?? {
      inApp: true,
      email: true,
    };
    return {
      options,
      inApp: typePrefs.inApp,
      email: typePrefs.email && (user?.emailEnabled ?? true),
    };
  });
  const inApp = planned.filter((plan) => plan.inApp);
  const created =
    inApp.length === 0
      ? []
      : await o
          .insert(notification)
          .values(inApp.map((plan) => notificationRow(plan.options)))
          .returning({ id: notification.id });
  const ids = new Map(
    inApp.map((plan, index) => [plan, created[index]?.id ?? null]),
  );
  return planned.map((plan) => ({
    options: plan.options,
    notificationId: ids.get(plan) ?? null,
    email: plan.email,
  }));
}

export async function deliverStagedNotifications(
  staged: readonly StagedNotification[],
): Promise<NotificationResult[]> {
  const results: NotificationResult[] = [];
  const emailedByOrganization = new Map<string, number[]>();
  const labs = new Map<string, LabEmailSettings>();
  for (const item of staged) {
    const channels: NotificationChannel[] =
      item.notificationId === null ? [] : ["IN_APP"];
    let emailSent = false;
    if (item.email) {
      const organizationId = item.options.organizationId;
      const lab =
        labs.get(organizationId) ?? (await labEmailSettingsOf(organizationId));
      labs.set(organizationId, lab);
      emailSent = await sendNotificationEmail({
        recipientUserId: item.options.recipientUserId,
        type: item.options.type,
        content: item.options.content,
        lab,
        actionUrl: item.options.actionUrl,
        emailContext: item.options.emailContext,
        emailBrand: item.options.emailBrand,
      });
    }
    if (emailSent) {
      channels.push("EMAIL");
      if (item.notificationId !== null) {
        const ids =
          emailedByOrganization.get(item.options.organizationId) ?? [];
        ids.push(item.notificationId);
        emailedByOrganization.set(item.options.organizationId, ids);
      }
    }
    results.push({
      notificationId: item.notificationId,
      channels,
      emailSent,
    });
  }
  for (const [organizationId, ids] of emailedByOrganization) {
    await inOrg(organizationId, async (o) => {
      await o
        .update(notification)
        .set({ channelsSent: ["IN_APP", "EMAIL"] })
        .where(inArray(notification.id, ids));
    });
  }
  return results;
}

export async function sendNotification(
  options: SendNotificationOptions,
): Promise<NotificationResult> {
  const staged = await inOrg(options.organizationId, (o) =>
    stageNotifications(o, [options]),
  );
  const [result] = await deliverStagedNotifications(staged);
  return result ?? { notificationId: null, channels: [], emailSent: false };
}

export type LabEmailSettings = {
  timeZone: string;
  locale: EmailLocale;
  language: LabLanguageSignals;
};

export async function labEmailSettingsOf(
  organizationId: string,
): Promise<LabEmailSettings> {
  const [row] = await db
    .select({
      timeZone: organization.timeZone,
      certificateLanguage: organization.certificateLanguage,
      country: organization.country,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const language = {
    labCertificateLanguage: row?.certificateLanguage,
    labCountry: row?.country,
  };
  return {
    timeZone: resolveLabTimeZone(row?.timeZone),
    locale: labEmailLocale(language),
    language,
  };
}

const JOB_EMAIL_TYPES = {
  JOB_SUBMITTED_FOR_REVIEW: "submitted",
  JOB_APPROVED: "approved",
  JOB_REJECTED: "rejected",
  JOB_ASSIGNED: "assigned",
  JOB_OVERDUE: "overdue",
} as const satisfies Partial<Record<NotificationType, string>>;

function jobEmailType(
  type: NotificationType,
): (typeof JOB_EMAIL_TYPES)[keyof typeof JOB_EMAIL_TYPES] | null {
  for (const [key, value] of Object.entries(JOB_EMAIL_TYPES)) {
    if (key === type) return value;
  }
  return null;
}

function getCompetenceEmailType(
  type: NotificationType,
): "expiring" | "expired" | "requested" | "approved" {
  switch (type) {
    case "COMPETENCE_EXPIRING":
      return "expiring";
    case "COMPETENCE_EXPIRED":
      return "expired";
    case "COMPETENCE_REQUESTED":
      return "requested";
    case "COMPETENCE_APPROVED":
      return "approved";
    default:
      return "expiring";
  }
}

function getCalibrationRequestEmailType(
  type: NotificationType,
): "submitted" | "underReview" | "approved" | "rejected" | "converted" {
  switch (type) {
    case "CALIBRATION_REQUEST_SUBMITTED":
      return "submitted";
    case "CALIBRATION_REQUEST_UNDER_REVIEW":
      return "underReview";
    case "CALIBRATION_REQUEST_APPROVED":
      return "approved";
    case "CALIBRATION_REQUEST_REJECTED":
      return "rejected";
    case "CALIBRATION_REQUEST_CONVERTED":
      return "converted";
    default:
      return "submitted";
  }
}

function getVisitEmailType(
  type: NotificationType,
):
  | "scheduled"
  | "confirmed"
  | "rescheduled"
  | "reschedule_declined"
  | "cancelled"
  | "reminder" {
  switch (type) {
    case "VISIT_SCHEDULED":
      return "scheduled";
    case "VISIT_CONFIRMED":
      return "confirmed";
    case "VISIT_RESCHEDULED":
      return "rescheduled";
    case "VISIT_RESCHEDULE_DECLINED":
      return "reschedule_declined";
    case "VISIT_CANCELLED":
      return "cancelled";
    case "VISIT_REMINDER":
      return "reminder";
    default:
      return "confirmed";
  }
}

export function getEmailLogoSrc(): string {
  const explicitLogoUrl = readEmailConfig().emailLogoUrl;
  if (explicitLogoUrl) return explicitLogoUrl;

  const origins = readOriginsConfig();
  const appUrl = origins.webUrl ?? origins.appUrl;
  if (appUrl) return `${appUrl.replace(/\/$/, "")}/logo192.png`;

  return `${appBaseUrl()}/logo192.png`;
}

function getWebBaseUrl(): string {
  return appBaseUrl();
}

export function getPortalBaseUrl(): string {
  return portalBaseUrl();
}

async function labCnpjDisplay(o: OrgDb): Promise<string | null> {
  const [row] = await o
    .select({ display: partyIdentifier.display })
    .from(partyIdentifier)
    .where(
      and(
        eq(partyIdentifier.ownerKind, "organization"),
        eq(partyIdentifier.scheme, "BR_CNPJ"),
      ),
    )
    .orderBy(desc(partyIdentifier.isPrimary), asc(partyIdentifier.id))
    .limit(1);
  return row?.display ?? null;
}

function formatLabAddress(
  lab: Pick<
    typeof organization.$inferSelect,
    | "street"
    | "number"
    | "complement"
    | "locality"
    | "city"
    | "subdivision"
    | "postalCode"
  >,
): string | undefined {
  const streetLine = [lab.street, lab.number, lab.complement]
    .filter(Boolean)
    .join(", ");
  const cityLine = [
    lab.locality,
    [lab.city, lab.subdivision ? subdivisionShort(lab.subdivision) : null]
      .filter(Boolean)
      .join(" - "),
    lab.postalCode ? `CEP ${lab.postalCode}` : undefined,
  ]
    .filter(Boolean)
    .join(", ");
  const address = [streetLine, cityLine].filter(Boolean).join(" · ");

  return address || undefined;
}

function createLabEmailBrand(
  lab: Pick<
    typeof organization.$inferSelect,
    | "name"
    | "logo"
    | "street"
    | "number"
    | "complement"
    | "locality"
    | "city"
    | "subdivision"
    | "postalCode"
    | "phone"
    | "email"
    | "website"
  > &
    Pick<
      LabAccreditationProfile,
      "accreditationNumber" | "accreditationBodyCode" | "accreditationBody"
    > &
    Partial<Pick<typeof organization.$inferSelect, "timeZone">> & {
      cnpj: string | null;
    },
): EmailBrand {
  const accreditation = [accreditationBodyName(lab), lab.accreditationNumber]
    .filter(Boolean)
    .join(" ");

  return {
    name: lab.name,
    logoSrc: lab.logo ?? getEmailLogoSrc(),
    legal: {
      cnpj: lab.cnpj ?? undefined,
      accreditation: accreditation || undefined,
      address: formatLabAddress(lab),
      phone: lab.phone ?? undefined,
    },
    supportEmail: lab.email ?? undefined,
    website: lab.website ?? undefined,
    isWhiteLabel: true,
    ...(lab.timeZone ? { timeZone: lab.timeZone } : {}),
  };
}

export async function getLabEmailBrand(
  organizationId: string,
): Promise<EmailBrand | undefined> {
  const [lab] = await db
    .select({
      name: organization.name,
      logo: organization.logo,
      street: organization.street,
      number: organization.number,
      complement: organization.complement,
      locality: organization.locality,
      city: organization.city,
      subdivision: organization.subdivision,
      postalCode: organization.postalCode,
      phone: organization.phone,
      email: organization.email,
      website: organization.website,
      timeZone: organization.timeZone,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);

  if (!lab) return undefined;
  const { cnpj, accreditation } = await inOrg(organizationId, async (o) => ({
    cnpj: await labCnpjDisplay(o),
    accreditation: await readPrimaryAccreditation(o, organizationId),
  }));
  const brand = createLabEmailBrand({ ...lab, ...accreditation, cnpj });

  const sender = await resolveLabEmailSender(organizationId);
  if (sender) {
    brand.sender = {
      organizationId: sender.organizationId,
      fromAddress: sender.fromAddress,
    };
  }

  return brand;
}

function resolveEmailActionUrl(
  actionUrl: string | undefined,
): string | undefined {
  if (!actionUrl) return undefined;

  try {
    return new URL(actionUrl).toString();
  } catch {
    if (actionUrl === "/portal" || actionUrl.startsWith("/portal/")) {
      const portalPath = actionUrl.replace(/^\/portal(?=\/|$)/, "");
      return `${getPortalBaseUrl()}${portalPath || "/"}`;
    }

    return `${getWebBaseUrl()}${actionUrl.startsWith("/") ? actionUrl : `/${actionUrl}`}`;
  }
}

function renderEmailTemplate({
  locale,
  timeZone,
  type,
  recipientName,
  title,
  message,
  actionUrl,
  emailContext,
  logoSrc,
  emailBrand,
}: {
  locale: EmailLocale;
  timeZone: string;
  type: NotificationType;
  recipientName: string | undefined;
  title: string;
  message: string;
  actionUrl: string | undefined;
  emailContext: EmailContext | undefined;
  logoSrc: string;
  emailBrand: EmailBrand | undefined;
}): React.ReactElement {
  const jobType = jobEmailType(type);
  if (emailContext?.type === "job" && jobType) {
    const { jobId, actorName, reason } = emailContext.data;
    return JobNotificationEmail({
      locale,
      recipientName,
      type: jobType,
      jobId,
      message,
      actorName,
      reason,
      actionUrl: actionUrl ?? "#",
      logoSrc,
      brand: emailBrand,
    });
  }

  if (emailContext?.type === "certificate" && type === "CERTIFICATE_READY") {
    const { jobId, assetName, customerName, portalUrl } = emailContext.data;
    return CertificateReadyEmail({
      locale,
      recipientName,
      jobId,
      assetName,
      customerName,
      portalUrl,
      logoSrc,
      brand: emailBrand,
    });
  }

  if (
    emailContext?.type === "assetOot" &&
    type === "ASSET_FOUND_OUT_OF_TOLERANCE"
  ) {
    const { assetTag, assetName, jobId, portalUrl } = emailContext.data;
    return AssetOotEmail({
      locale,
      recipientName,
      assetTag,
      assetName,
      jobId,
      portalUrl,
      logoSrc,
      brand: emailBrand,
    });
  }

  if (emailContext?.type === "auditPack" && type === "AUDIT_PACK_READY") {
    const {
      customerName,
      dateFrom,
      dateTo,
      certificateCount,
      expiresAt,
      portalUrl,
    } = emailContext.data;
    return AuditPackReadyEmail({
      locale,
      recipientName,
      customerName,
      dateFrom,
      dateTo,
      certificateCount,
      expiresAt,
      timeZone,
      portalUrl,
      logoSrc,
      brand: emailBrand,
    });
  }

  if (emailContext?.type === "certificate" && type === "CERTIFICATE_AMENDED") {
    const { jobId, originalJobId, assetName, customerName, reason, portalUrl } =
      emailContext.data;
    return CertificateAmendedEmail({
      locale,
      recipientName,
      originalJobId: originalJobId ?? jobId,
      amendedJobId: jobId,
      assetName,
      customerName,
      reason,
      actionUrl: actionUrl ?? portalUrl,
      logoSrc,
      brand: emailBrand,
    });
  }

  if (
    emailContext?.type === "compliance" &&
    [
      "ASSET_DUE_FOR_RECALIBRATION",
      "ASSET_DUE_FOR_LEGAL_VERIFICATION",
      "STANDARD_EXPIRING",
      "STANDARD_EXPIRED",
    ].includes(type)
  ) {
    const { itemName, dueDate, daysRemaining } = emailContext.data;
    return ComplianceAlertEmail({
      locale,
      recipientName,
      type:
        type === "ASSET_DUE_FOR_RECALIBRATION" ||
        type === "ASSET_DUE_FOR_LEGAL_VERIFICATION"
          ? "asset"
          : type === "STANDARD_EXPIRED"
            ? "standardExpired"
            : "standard",
      itemName,
      dueDate,
      timeZone: "UTC",
      daysRemaining,
      actionUrl: actionUrl ?? "#",
      logoSrc,
      brand: emailBrand,
    });
  }

  if (
    emailContext?.type === "nc" &&
    ["NC_CREATED", "NC_ESCALATED_TO_CAPA"].includes(type)
  ) {
    const { ncNumber, ncType, description, capaNumber, actorName } =
      emailContext.data;
    return NCNotificationEmail({
      locale,
      recipientName,
      type: type === "NC_CREATED" ? "created" : "escalated",
      ncNumber,
      ncType,
      description,
      capaNumber,
      actorName,
      actionUrl: actionUrl ?? "#",
      logoSrc,
      brand: emailBrand,
    });
  }

  if (
    emailContext?.type === "competence" &&
    [
      "COMPETENCE_EXPIRING",
      "COMPETENCE_EXPIRED",
      "COMPETENCE_REQUESTED",
      "COMPETENCE_APPROVED",
    ].includes(type)
  ) {
    const { subjectName, scopeDescription, dueDate, daysRemaining, actorName } =
      emailContext.data;
    return CompetenceNotificationEmail({
      locale,
      recipientName,
      type: getCompetenceEmailType(type),
      subjectName,
      scopeDescription,
      dueDate,
      timeZone: "UTC",
      daysRemaining,
      actorName,
      actionUrl: actionUrl ?? "#",
      logoSrc,
      brand: emailBrand,
    });
  }

  if (
    emailContext?.type === "calibrationRequest" &&
    [
      "CALIBRATION_REQUEST_SUBMITTED",
      "CALIBRATION_REQUEST_UNDER_REVIEW",
      "CALIBRATION_REQUEST_APPROVED",
      "CALIBRATION_REQUEST_REJECTED",
      "CALIBRATION_REQUEST_CONVERTED",
    ].includes(type)
  ) {
    const {
      requestId,
      customerName,
      labName,
      itemCount,
      requestedDueDate,
      actorName,
      reason,
      jobCodes,
    } = emailContext.data;

    return CalibrationRequestEmail({
      locale,
      recipientName,
      type: getCalibrationRequestEmailType(type),
      requestId,
      customerName,
      labName,
      itemCount,
      requestedDueDate,
      timeZone,
      actorName,
      reason,
      jobCodes,
      actionUrl: actionUrl ?? "#",
      logoSrc,
      brand: emailBrand,
    });
  }

  if (
    emailContext?.type === "visit" &&
    [
      "VISIT_SCHEDULED",
      "VISIT_CONFIRMED",
      "VISIT_RESCHEDULED",
      "VISIT_RESCHEDULE_DECLINED",
      "VISIT_CANCELLED",
      "VISIT_REMINDER",
    ].includes(type)
  ) {
    const {
      customerName,
      scheduledAt,
      technicianName,
      addressText,
      labName,
      reason,
    } = emailContext.data;
    return VisitNotificationEmail({
      locale,
      recipientName,
      variant: getVisitEmailType(type),
      customerName,
      scheduledAt,
      timeZone,
      technicianName,
      addressText,
      labName,
      reason,
      actionUrl: actionUrl ?? "#",
      logoSrc,
      brand: emailBrand,
    });
  }

  return NotificationEmail({
    locale,
    recipientName,
    title,
    message,
    actionUrl,
    logoSrc,
    brand: emailBrand,
  });
}

async function sendNotificationEmail(options: {
  recipientUserId: string;
  type: NotificationType;
  content: NotificationContent;
  lab: LabEmailSettings;
  actionUrl?: string;
  emailContext?: EmailContext;
  emailBrand?: EmailBrand;
}): Promise<boolean> {
  const {
    recipientUserId,
    type,
    content,
    lab,
    actionUrl,
    emailContext,
    emailBrand,
  } = options;

  const fromEmail = getPlatformFromEmail();

  if (!isPlatformEmailConfigured() || !fromEmail) {
    if (!emailMisconfigWarningLogged) {
      log.error(
        "[Notifications] EMAIL MISCONFIGURED: no e-mail transport (SMTP_HOST or RESEND_API_KEY) or no sender (EMAIL_FROM). " +
          "Users will only receive in-app notifications, no emails will be sent.",
      );
      emailMisconfigWarningLogged = true;
    }
    return false;
  }

  const [actorData] = await db
    .select({ email: user.email, name: user.name, locale: user.locale })
    .from(user)
    .where(eq(user.id, recipientUserId))
    .limit(1);
  const portalData =
    typeof actorData?.email === "string" &&
    actorData.email.toLowerCase().endsWith(".invalid")
      ? (
          await db
            .select({ email: portalUser.email, locale: portalUser.locale })
            .from(portalUser)
            .where(eq(portalUser.id, recipientUserId))
            .limit(1)
        )[0]
      : undefined;
  const userData = actorData
    ? {
        name: actorData.name,
        email: portalData ? portalData.email : actorData.email,
        locale: portalData ? portalData.locale : actorData.locale,
      }
    : undefined;

  if (!userData?.email) {
    log.warn(`[Notifications] User ${recipientUserId} has no email`);
    return false;
  }

  if (await isEmailSuppressed(userData.email, "all")) {
    return false;
  }

  try {
    const recipientName = userData.name || undefined;
    const locale = firstEmailLocale(
      storedEmailLocale(userData.locale),
      lab.locale,
    );
    const { title, message } = notificationEmailText(
      content,
      locale,
      lab.timeZone,
    );
    const logoSrc = getEmailLogoSrc();
    const emailActionUrl = resolveEmailActionUrl(actionUrl);

    const outcome = await sendEmailWithLabSender({
      organizationId: emailBrand?.sender?.organizationId,
      labSender: labEmailSenderResolver,
      buildPayload: async (sender) => {
        const brandVariant = sender ? emailBrand : stripBrandSender(emailBrand);
        const emailElement = renderEmailTemplate({
          locale,
          timeZone: lab.timeZone,
          type,
          recipientName,
          title,
          message,
          actionUrl: emailActionUrl,
          emailContext,
          logoSrc,
          emailBrand: brandVariant,
        });
        const html = await render(emailElement);
        return {
          from:
            sender && brandVariant
              ? formatLabFromHeader(brandVariant.name, sender.fromAddress)
              : formatFromEmail(fromEmail, brandVariant),
          to: userData.email,
          subject: title,
          html,
          replyTo: getReplyToEmail(brandVariant),
        };
      },
    });

    if (!outcome.sent) {
      log.error("[Notifications] Failed to send email:", {
        error: errorMessage(outcome.error),
      });
    }
    return outcome.sent;
  } catch (error) {
    log.error("[Notifications] Failed to send email:", { error });
    return false;
  }
}

export async function getRecipientsByRole(
  organizationId: string,
  roles: string[],
): Promise<string[]> {
  const members = await inOrg(organizationId, (o) =>
    o
      .select({ userId: member.userId })
      .from(member)
      .where(
        and(
          eq(member.organizationId, organizationId),
          inArray(member.role, roles),
        ),
      ),
  );

  return members.map((m) => m.userId);
}
