import {
  getEmailLogoSrc,
  getLabEmailBrand,
  getPortalBaseUrl,
  labEmailSettingsOf,
  type LabEmailSettings,
} from "./delivery";

import { inOrg, listPortalDigestRecipients } from "./lab-scope";
import { asset, organizationCustomDomain } from "@calibra-facil/db/schema";
import {
  eq,
  and,
  asc,
  inArray,
  isNull,
  isNotNull,
  lt,
  lte,
  sql,
} from "drizzle-orm";
import {
  addCalendarDays,
  labDaysUntil,
  labToday,
  portalDigestFrequenciesFor,
  resolveLabTimeZone,
} from "@calibra-facil/shared";
import { FLEET_DUE_SOON_DAYS } from "@calibra-facil/shared/fleet-due";

import { isEmailSuppressed } from "./suppression";
import {
  formatFromEmail,
  getPlatformFromEmail,
  getReplyToEmail,
  isPlatformEmailConfigured,
  sendPlatformEmail,
} from "@calibra-facil/email-sender";

import { render } from "@react-email/render";
import {
  customerEmailLocale,
  firstEmailLocale,
  PortalDueDigestEmail,
  portalDueDigestEmailSubject,
  storedEmailLocale,
  type PortalDueDigestItem,
  type EmailBrand,
} from "@calibra-facil/email";
import { log } from "./log";

const PORTAL_DIGEST_MAX_ITEMS = 15;

export type PortalDigestRunResult = {
  recipients: number;
  sent: number;
  skippedEmpty: number;
  suppressed: number;
  errors: number;
};

async function getPortalDigestBaseUrl(
  labOrganizationId: string,
): Promise<string> {
  const [domain] = await inOrg(labOrganizationId, (o) =>
    o
      .select({ hostname: organizationCustomDomain.hostname })
      .from(organizationCustomDomain)
      .where(
        and(
          eq(organizationCustomDomain.organizationId, labOrganizationId),
          eq(organizationCustomDomain.isActive, true),
          isNotNull(organizationCustomDomain.verifiedAt),
        ),
      )
      .limit(1),
  );

  return domain?.hostname ? `https://${domain.hostname}` : getPortalBaseUrl();
}

export async function sendPortalDueDigests(
  now: Date = new Date(),
  scope: { labOrganizationId?: string } = {},
): Promise<PortalDigestRunResult> {
  const result: PortalDigestRunResult = {
    recipients: 0,
    sent: 0,
    skippedEmpty: 0,
    suppressed: 0,
    errors: 0,
  };

  const fromEmail = getPlatformFromEmail();
  if (!isPlatformEmailConfigured() || !fromEmail) {
    log.error(
      "[PortalDigest] EMAIL MISCONFIGURED: no e-mail transport (SMTP_HOST or RESEND_API_KEY) or no sender (EMAIL_FROM); skipping run.",
    );
    return result;
  }

  type DigestRecipient = {
    userId: string;
    email: string | null;
    name: string | null;
    locale: string | null;
    customerCertificateLanguage: string | null;
    frequency: string;
    labOrganizationId: string;
    customerIds: number[];
    scopeLabel: string;
  };

  const { customerRecipients, groupRecipients, branchesByGroup } =
    await listPortalDigestRecipients(
      ["DAILY", "WEEKLY"],
      scope.labOrganizationId,
    );

  const recipients: DigestRecipient[] = [
    ...customerRecipients.map((row) => ({
      userId: row.userId,
      email: row.email,
      name: row.name,
      locale: row.locale,
      customerCertificateLanguage: row.customerCertificateLanguage,
      frequency: row.frequency,
      labOrganizationId: row.labOrganizationId,
      customerIds: [row.customerId],
      scopeLabel: `customer:${row.customerId}`,
    })),
    ...groupRecipients.flatMap((row) => {
      const customerIds = branchesByGroup.get(row.groupId) ?? [];
      if (customerIds.length === 0) return [];
      return [
        {
          userId: row.userId,
          email: row.email,
          name: row.name,
          locale: row.locale,
          customerCertificateLanguage: null,
          frequency: row.frequency,
          labOrganizationId: row.labOrganizationId,
          customerIds,
          scopeLabel: `group:${row.groupId}`,
        },
      ];
    }),
  ];

  const labByOrganization = new Map<string, LabEmailSettings>();
  for (const labOrganizationId of new Set(
    recipients.map((recipient) => recipient.labOrganizationId),
  )) {
    labByOrganization.set(
      labOrganizationId,
      // oxlint-disable-next-line eslint/no-await-in-loop
      await labEmailSettingsOf(labOrganizationId),
    );
  }
  const timeZoneOf = (labOrganizationId: string) =>
    resolveLabTimeZone(labByOrganization.get(labOrganizationId)?.timeZone);
  const due = recipients.filter((recipient) =>
    portalDigestFrequenciesFor(
      now,
      timeZoneOf(recipient.labOrganizationId),
    ).some((frequency) => frequency === recipient.frequency),
  );

  result.recipients = due.length;
  if (due.length === 0) return result;

  const logoSrc = getEmailLogoSrc();
  const brandByLab = new Map<string, EmailBrand | undefined>();
  const portalUrlByLab = new Map<string, string>();

  for (const recipient of due) {
    if (!recipient.email || recipient.customerIds.length === 0) continue;

    try {
      const timeZone = timeZoneOf(recipient.labOrganizationId);
      const today = labToday(now, timeZone);
      const soon = addCalendarDays(today, FLEET_DUE_SOON_DAYS, timeZone);

      const dueWhere = and(
        inArray(asset.customerId, recipient.customerIds),
        eq(asset.status, "ACTIVE"),
        isNull(asset.deletedAt),
        isNotNull(asset.nextCalibrationDate),
        lte(asset.nextCalibrationDate, soon),
      );

      // oxlint-disable-next-line eslint/no-await-in-loop
      const [counts] = await inOrg(recipient.labOrganizationId, (o) =>
        o
          .select({
            total: sql<number>`cast(count(*) as int)`,
            overdue: sql<number>`cast(count(*) filter (where ${lt(asset.nextCalibrationDate, today)}) as int)`,
          })
          .from(asset)
          .where(dueWhere),
      );

      const total = counts?.total ?? 0;
      if (total === 0) {
        result.skippedEmpty += 1;
        continue;
      }
      const overdueCount = counts?.overdue ?? 0;
      const dueSoonCount = total - overdueCount;

      // oxlint-disable-next-line eslint/no-await-in-loop
      const dueAssets = await inOrg(recipient.labOrganizationId, (o) =>
        o
          .select({
            name: asset.name,
            tag: asset.tag,
            nextCalibrationDate: asset.nextCalibrationDate,
          })
          .from(asset)
          .where(dueWhere)
          .orderBy(asc(asset.nextCalibrationDate), asc(asset.tag))
          .limit(PORTAL_DIGEST_MAX_ITEMS),
      );

      const items: PortalDueDigestItem[] = dueAssets.flatMap((item) => {
        if (!item.nextCalibrationDate) return [];
        return [
          {
            tag: item.tag,
            name: item.name,
            dueDate: item.nextCalibrationDate,
            daysUntilDue: labDaysUntil(item.nextCalibrationDate, now, timeZone),
          },
        ];
      });

      let emailBrand = brandByLab.get(recipient.labOrganizationId);
      if (!brandByLab.has(recipient.labOrganizationId)) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        emailBrand = await getLabEmailBrand(recipient.labOrganizationId);
        brandByLab.set(recipient.labOrganizationId, emailBrand);
      }

      let portalBaseUrl = portalUrlByLab.get(recipient.labOrganizationId);
      if (!portalBaseUrl) {
        // oxlint-disable-next-line eslint/no-await-in-loop
        portalBaseUrl = await getPortalDigestBaseUrl(
          recipient.labOrganizationId,
        );
        portalUrlByLab.set(recipient.labOrganizationId, portalBaseUrl);
      }

      // oxlint-disable-next-line eslint/no-await-in-loop
      if (await isEmailSuppressed(recipient.email, "all")) {
        result.suppressed += 1;
        continue;
      }

      const lab = labByOrganization.get(recipient.labOrganizationId);
      const locale = firstEmailLocale(
        storedEmailLocale(recipient.locale),
        lab
          ? customerEmailLocale({
              customerCertificateLanguage:
                recipient.customerCertificateLanguage,
              ...lab.language,
            })
          : undefined,
      );
      const portalUrl =
        overdueCount > 0
          ? `${portalBaseUrl}/assets?dueStatus=overdue`
          : `${portalBaseUrl}/assets?view=calendar`;
      const unsubscribeUrl = `${portalBaseUrl}/settings/notifications`;

      const emailElement = PortalDueDigestEmail({
        locale,
        recipientName: recipient.name ?? undefined,
        frequency: recipient.frequency === "WEEKLY" ? "weekly" : "daily",
        timeZone,
        overdueCount,
        dueSoonCount,
        items,
        moreCount: Math.max(0, total - items.length),
        portalUrl,
        logoSrc,
        brand: emailBrand,
      });

      // oxlint-disable-next-line eslint/no-await-in-loop
      const html = await render(emailElement);

      // oxlint-disable-next-line eslint/no-await-in-loop
      const delivery = await sendPlatformEmail({
        from: formatFromEmail(fromEmail, emailBrand),
        to: recipient.email,
        subject: portalDueDigestEmailSubject(
          locale,
          overdueCount,
          dueSoonCount,
        ),
        html,
        replyTo: getReplyToEmail(emailBrand),
        headers: {
          "List-Unsubscribe": `<${unsubscribeUrl}>`,
        },
      });
      if (!delivery.ok) throw new Error(delivery.error);

      result.sent += 1;
    } catch (error) {
      result.errors += 1;
      log.error("[PortalDigest] Failed to send digest", {
        userId: recipient.userId,
        scope: recipient.scopeLabel,
        error,
      });
    }
  }

  console.log("[PortalDigest] Run complete", result);
  return result;
}
