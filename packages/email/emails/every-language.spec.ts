import { describe, expect, it } from "vitest";
import { render } from "@react-email/components";
import type { ReactElement } from "react";
import { LOCALES } from "@calibra-facil/i18n/locales";
import type { EmailLocale } from "../src/i18n";
import { AssetOotEmail } from "./asset-oot-email";
import { AuditPackReadyEmail } from "./audit-pack-ready-email";
import { CalibrationRequestEmail } from "./calibration-request-email";
import { CertificateAmendedEmail } from "./certificate-amended-email";
import { CertificateReadyEmail } from "./certificate-ready-email";
import { CompetenceNotificationEmail } from "./competence-notification-email";
import { ComplianceAlertEmail } from "./compliance-alert-email";
import { JobNotificationEmail } from "./job-notification-email";
import {
  LabAccessLinkEmail,
  labAccessLinkEmailSubject,
  labAccountSetupEmailSubject,
} from "./lab-access-link-email";
import { LabOtpEmail, labOtpEmailSubject } from "./lab-otp-email";
import { NCNotificationEmail } from "./nc-notification-email";
import { NotificationEmail } from "./notification-email";
import {
  OotNotificationEmail,
  ootNotificationEmailSubject,
} from "./oot-notification-email";
import {
  OrganizationInvitationEmail,
  organizationInvitationEmailSubject,
} from "./organization-invitation-email";
import {
  PortalDueDigestEmail,
  portalDueDigestEmailSubject,
} from "./portal-due-digest-email";
import {
  PortalInvitationEmail,
  portalInvitationEmailSubject,
} from "./portal-invitation-email";
import {
  PortalMagicLinkEmail,
  portalMagicLinkEmailSubject,
} from "./portal-magic-link-email";
import {
  QuoteApprovedEmail,
  quoteApprovedEmailSubject,
} from "./quote-approved-email";
import { QuoteEmail, quoteEmailSubject } from "./quote-email";
import {
  QuoteRejectedEmail,
  quoteRejectedEmailSubject,
} from "./quote-rejected-email";
import {
  ServiceOrderCreatedEmail,
  serviceOrderCreatedEmailSubject,
} from "./service-order-created-email";
import {
  SERVICE_ORDER_EMAIL_STATUSES,
  ServiceOrderStatusEmail,
  serviceOrderStatusEmailSubject,
} from "./service-order-status-email";
import { VisitNotificationEmail } from "./visit-notification-email";

const BRAND = {
  name: "Lab Sigma",
  isWhiteLabel: true,
  legal: { phone: "+1 555 0100" },
};
const URL = "https://example.test/link";
const SO = "SO-7";

function templates(locale: EmailLocale): Record<string, ReactElement> {
  return {
    otp: LabOtpEmail({ locale, otp: "123456" }),
    magicLink: PortalMagicLinkEmail({ locale, magicLinkUrl: URL }),
    accessLink: LabAccessLinkEmail({ locale, accessUrl: URL }),
    accountSetup: LabAccessLinkEmail({
      locale,
      accessUrl: URL,
      organizationName: "Lab Sigma",
    }),
    organizationInvitation: OrganizationInvitationEmail({
      locale,
      invitedByUsername: "Kim",
      invitedByEmail: "kim@example.test",
      organizationName: "Lab Sigma",
      inviteLink: URL,
      roleLabel: "Kim",
    }),
    portalInvitation: PortalInvitationEmail({
      locale,
      organizationName: "ACME",
      labName: "Lab Sigma",
      inviteUrl: URL,
      brand: BRAND,
    }),
    notification: NotificationEmail({
      locale,
      title: "T",
      message: "M",
      actionUrl: URL,
    }),
    certificateReady: CertificateReadyEmail({
      locale,
      jobId: "CAL-1",
      assetName: "X1",
      customerName: "ACME",
      portalUrl: URL,
    }),
    assetOot: AssetOotEmail({
      locale,
      assetTag: "X1",
      jobId: "CAL-1",
      portalUrl: URL,
    }),
    auditPack: AuditPackReadyEmail({
      locale,
      dateFrom: "2026-01-01",
      dateTo: "2026-06-30",
      certificateCount: 3,
      expiresAt: "2026-07-17T15:00:00Z",
      portalUrl: URL,
    }),
    certificateAmended: CertificateAmendedEmail({
      locale,
      originalJobId: "CAL-1",
      amendedJobId: "CAL-1-R1",
      reason: "R",
      actionUrl: URL,
    }),
    job: JobNotificationEmail({
      locale,
      type: "rejected",
      jobId: "CAL-1",
      message: "M",
      actorName: "Kim",
      reason: "R",
      actionUrl: URL,
    }),
    compliance: ComplianceAlertEmail({
      locale,
      type: "standardExpired",
      itemName: "X1",
      dueDate: "2026-06-21",
      daysRemaining: -2,
      actionUrl: URL,
    }),
    nc: NCNotificationEmail({
      locale,
      type: "escalated",
      ncNumber: "NC-1",
      ncType: "equipment",
      capaNumber: "CAPA-1",
      actorName: "Kim",
      actionUrl: URL,
    }),
    competence: CompetenceNotificationEmail({
      locale,
      type: "expiring",
      subjectName: "Kim",
      scopeDescription: "S",
      dueDate: "2026-06-21",
      daysRemaining: 5,
      actionUrl: URL,
    }),
    request: CalibrationRequestEmail({
      locale,
      type: "submitted",
      requestId: 12,
      customerName: "ACME",
      labName: "Lab Sigma",
      itemCount: 3,
      requestedDueDate: "2026-06-21",
      actionUrl: URL,
    }),
    visit: VisitNotificationEmail({
      locale,
      variant: "reminder",
      customerName: "ACME",
      scheduledAt: "2026-06-25T13:00:00Z",
      technicianName: "Kim",
      actionUrl: URL,
    }),
    oot: OotNotificationEmail({
      locale,
      labName: "Lab Sigma",
      ncNumber: "NC-1",
      instrumentDescription: "X1",
      certificateNumber: "C-1",
      ackUrl: URL,
      kind: "standard_recall",
      standardName: "STD-1",
    }),
    digest: PortalDueDigestEmail({
      locale,
      frequency: "weekly",
      overdueCount: 1,
      dueSoonCount: 2,
      items: [
        { tag: "X1", name: "N", dueDate: "2026-06-18", daysUntilDue: -3 },
        { tag: "X2", name: "N", dueDate: "2026-07-01", daysUntilDue: 10 },
      ],
      moreCount: 1,
      portalUrl: URL,
    }),
    serviceOrderCreated: ServiceOrderCreatedEmail({
      locale,
      brand: BRAND,
      serviceOrderNumber: SO,
      customerName: "ACME",
      assetManufacturer: "M",
      intakeDate: "2026-06-19T15:00:00Z",
      claimedDefect: "D",
    }),
    quote: QuoteEmail({
      locale,
      brand: BRAND,
      serviceOrderNumber: SO,
      customerName: "ACME",
      intakeDate: "2026-06-19T15:00:00Z",
      claimedDefect: "D",
      items: [
        {
          id: 1,
          type: "service",
          description: "D",
          quantity: 1,
          unit: "u",
          unitPriceCents: 1000,
          totalPriceCents: 1000,
        },
        {
          id: 2,
          type: "part",
          description: "D",
          quantity: 1,
          unit: "u",
          unitPriceCents: 500,
          totalPriceCents: 500,
          optional: true,
        },
      ],
      subtotalServicesCents: 1000,
      subtotalPartsCents: 0,
      freightCents: 100,
      discountCents: 50,
      totalCents: 1050,
      currency: "EUR",
      approvalUrl: URL,
      approvalCode: "K7WM",
      codeEntryUrl: URL,
    }),
    quoteApproved: QuoteApprovedEmail({
      locale,
      brand: BRAND,
      serviceOrderNumber: SO,
      customerName: "ACME",
      totalApprovedCents: 1050,
      optionalsOffered: 1,
      currency: "EUR",
    }),
    quoteRejected: QuoteRejectedEmail({
      locale,
      brand: BRAND,
      serviceOrderNumber: SO,
      customerName: "ACME",
      rejectionReason: "R",
    }),
    ...Object.fromEntries(
      SERVICE_ORDER_EMAIL_STATUSES.map((status) => [
        `status:${status}`,
        ServiceOrderStatusEmail({
          locale,
          status,
          brand: BRAND,
          serviceOrderNumber: SO,
          customerName: "ACME",
        }),
      ]),
    ),
  };
}

function subjects(locale: EmailLocale): string[] {
  return [
    labOtpEmailSubject(locale),
    portalMagicLinkEmailSubject(locale),
    labAccessLinkEmailSubject(locale),
    labAccountSetupEmailSubject(locale, "Lab Sigma"),
    organizationInvitationEmailSubject(locale, "Lab Sigma"),
    portalInvitationEmailSubject(locale, "ACME", "Lab Sigma"),
    ootNotificationEmailSubject(locale, "NC-1"),
    portalDueDigestEmailSubject(locale, 1, 2),
    portalDueDigestEmailSubject(locale, 2, 0),
    serviceOrderCreatedEmailSubject(locale, SO),
    quoteEmailSubject(locale, SO),
    quoteApprovedEmailSubject(locale, SO),
    quoteRejectedEmailSubject(locale, SO),
    ...SERVICE_ORDER_EMAIL_STATUSES.map((status) =>
      serviceOrderStatusEmailSubject(locale, status, SO),
    ),
  ];
}

const PORTUGUESE =
  /[ãõ]|ção|ções|\b(você|olá|obrigad[oa]|orçamento|serviço|equipe|aguardando)\b/iu;
const SAME_IN_SPANISH = new Set(["OS SO-7 — OS cancelada"]);
const BRAZILIAN =
  /\b(você|vocês|equipe|contato|registr[oa]|arquivo|tela|baixar|retirada)\b/iu;
const OTHER_LOCALES = LOCALES.filter(
  (locale) => locale !== "pt-BR" && locale !== "pt-PT",
);
const WHOLE_CATALOGUE_TIMEOUT_MS = 30_000;

function renderAll(
  elements: Record<string, ReactElement>,
): Promise<Array<[string, string]>> {
  return Promise.all(
    Object.entries(elements).map(async ([name, element]) => {
      const text = await render(element, { plainText: true });
      return [name, text];
    }),
  );
}

describe("every e-mail reads in the recipient's language", () => {
  it("sends the sign-in code in English and German", () => {
    expect(labOtpEmailSubject("en")).toBe("Your CalibraFácil sign-in code");
    expect(labOtpEmailSubject("de")).toBe("Ihr Anmeldecode für CalibraFácil");
    expect(portalMagicLinkEmailSubject("en")).toBe(
      "Sign in to the CalibraFácil Portal",
    );
    expect(portalMagicLinkEmailSubject("de")).toBe(
      "Beim CalibraFácil-Portal anmelden",
    );
  });

  it.each(OTHER_LOCALES)("%s: no subject is left in Portuguese", (locale) => {
    const portuguese = subjects("pt-BR");
    subjects(locale).forEach((subject, index) => {
      if (!(locale === "es" && SAME_IN_SPANISH.has(subject))) {
        expect(subject).not.toBe(portuguese[index]);
      }
      expect(subject).not.toMatch(PORTUGUESE);
    });
  });

  it.each(OTHER_LOCALES)(
    "%s: no body is left in Portuguese",
    async (locale) => {
      const bodies = await renderAll(templates(locale));
      for (const [name, text] of bodies) {
        const match = PORTUGUESE.exec(text);
        expect(match ? `${name}: “${match[0]}” in ${text}` : null).toBeNull();
      }
    },
    WHOLE_CATALOGUE_TIMEOUT_MS,
  );

  it.each(LOCALES)(
    "%s: marks the document with its language",
    async (locale) => {
      const html = await render(LabOtpEmail({ locale, otp: "123456" }));
      expect(html).toContain(`lang="${locale}"`);
    },
  );

  it(
    "pt-PT reads as Portugal writes, not Brazil",
    async () => {
      for (const subject of subjects("pt-PT")) {
        expect(subject).not.toMatch(BRAZILIAN);
      }
      const bodies = await renderAll(templates("pt-PT"));
      for (const [name, text] of bodies) {
        const match = BRAZILIAN.exec(text);
        expect(match ? `${name}: “${match[0]}”` : null).toBeNull();
      }
    },
    WHOLE_CATALOGUE_TIMEOUT_MS,
  );

  it("formats dates and money in the recipient's locale", async () => {
    const german = await render(templates("de").quote, { plainText: true });
    expect(german).toContain("19.06.2026");
    expect(german).toContain("10,50");
    const english = await render(templates("en").quote, { plainText: true });
    expect(english).toContain("06/19/2026");
  });
});
