import { subdivisionShort } from "@calibra-facil/shared/country";
import type { CreateEmailOptions } from "resend";
import {
  formatFromEmail,
  formatLabFromHeader,
  getPlatformFromEmail,
  getReplyToEmail,
  sanitizeMailHeader,
  sendEmailWithLabSender,
  sendPlatformEmail,
  stripBrandSender,
} from "@calibra-facil/email-sender";
import { labEmailSenderResolver } from "@calibra-facil/lab-email-domain";
import {
  emailText,
  labAccessLinkEmailSubject,
  LabAccessLinkEmail,
  labAccountSetupEmailSubject,
  LabOtpEmail,
  labOtpEmailSubject,
  OrganizationInvitationEmail,
  organizationInvitationEmailSubject,
  PortalInvitationEmail,
  portalInvitationEmailSubject,
  PortalMagicLinkEmail,
  portalMagicLinkEmailSubject,
  type EmailBrand,
  type EmailLocale,
} from "@calibra-facil/email";
import { isRoleName, roleLabels } from "./access";
import { readEnv } from "./auth-env";
import { readOriginsConfig } from "@calibra-facil/config";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { accreditationBodyName } from "@calibra-facil/shared/accreditation";
import { log } from "./log";

const DEFAULT_EMAIL_FROM = "Calibra Fácil <noreply@example.com>";

function getEmailLogoSrc(): string {
  const explicitLogoUrl = readEnv("EMAIL_LOGO_URL");
  if (explicitLogoUrl) return explicitLogoUrl;

  return `${readOriginsConfig().appBaseUrl}/logo192.png`;
}

async function sendAuthEmail(payload: CreateEmailOptions): Promise<void> {
  const result = await sendPlatformEmail(payload);
  if (!result.ok) {
    log.error("[Email] Delivery failed", { error: errorMessage(result.error) });
    throw new Error(`Email delivery failed: ${result.error}`);
  }
}

export function emailNotConfiguredError(what: string): Error {
  return new Error(
    `E-mail is not configured (set SMTP_HOST or RESEND_API_KEY); cannot send ${what}`,
  );
}

function formatLabAddress(lab: {
  street: string | null;
  number: string | null;
  complement: string | null;
  locality: string | null;
  city: string | null;
  subdivision: string | null;
  postalCode: string | null;
}): string | undefined {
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

export function createLabEmailBrand(lab: {
  name: string;
  logo: string | null;
  cnpj: string | null;
  accreditationNumber: string | null;
  accreditationBodyCode: string | null;
  accreditationBody: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  locality: string | null;
  city: string | null;
  subdivision: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
}): EmailBrand {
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
  };
}

function platformFromEmail(): string {
  return getPlatformFromEmail() ?? DEFAULT_EMAIL_FROM;
}

export async function deliverPortalInvitationEmail(input: {
  to: string;
  locale: EmailLocale;
  invitation: { organizationName: string };
  labBrand: EmailBrand | undefined;
  magicLinkUrl: string;
}): Promise<void> {
  const { to, locale, invitation, labBrand, magicLinkUrl } = input;
  const fromEmail = platformFromEmail();
  const labName = labBrand?.name ?? null;

  const outcome = await sendEmailWithLabSender({
    organizationId: labBrand?.sender?.organizationId,
    labSender: labEmailSenderResolver,
    buildPayload: (sender) => {
      const brandVariant = sender ? labBrand : stripBrandSender(labBrand);
      return {
        from:
          sender && brandVariant
            ? formatLabFromHeader(brandVariant.name, sender.fromAddress)
            : formatFromEmail(fromEmail, brandVariant),
        to,
        subject: sanitizeMailHeader(
          portalInvitationEmailSubject(
            locale,
            invitation.organizationName,
            labName,
          ),
        ),
        replyTo: getReplyToEmail(brandVariant),
        react: PortalInvitationEmail({
          locale,
          organizationName: invitation.organizationName,
          labName,
          inviteUrl: magicLinkUrl,
          logoSrc: getEmailLogoSrc(),
          brand: brandVariant,
        }),
      };
    },
  });

  if (!outcome.sent) {
    log.error("[Email] Delivery failed", {
      error: errorMessage(outcome.error),
    });
    throw new Error(`Email delivery failed: ${outcome.error}`);
  }
}

export async function deliverPortalMagicLinkEmail(input: {
  to: string;
  locale: EmailLocale;
  magicLinkUrl: string;
}): Promise<void> {
  const { to, locale, magicLinkUrl } = input;
  await sendAuthEmail({
    from: formatFromEmail(platformFromEmail(), undefined),
    to,
    subject: portalMagicLinkEmailSubject(locale),
    react: PortalMagicLinkEmail({
      locale,
      magicLinkUrl,
      logoSrc: getEmailLogoSrc(),
    }),
  });
}

export async function deliverLabMagicLinkEmail(input: {
  to: string;
  locale: EmailLocale;
  accessUrl: string;
}): Promise<void> {
  const { to, locale, accessUrl } = input;
  await sendAuthEmail({
    from: platformFromEmail(),
    to,
    subject: labAccessLinkEmailSubject(locale),
    react: LabAccessLinkEmail({
      locale,
      accessUrl,
      logoSrc: getEmailLogoSrc(),
    }),
  });
}

export async function deliverLabOtpEmail(input: {
  to: string;
  locale: EmailLocale;
  otp: string;
}): Promise<void> {
  const { to, locale, otp } = input;
  await sendAuthEmail({
    from: platformFromEmail(),
    to,
    subject: labOtpEmailSubject(locale),
    react: LabOtpEmail({
      locale,
      otp,
      logoSrc: getEmailLogoSrc(),
    }),
  });
}

export async function deliverLabAccountSetupEmail(input: {
  to: string;
  locale: EmailLocale;
  recipientName: string;
  organizationName: string;
  claimUrl: string;
}): Promise<void> {
  await sendAuthEmail({
    from: platformFromEmail(),
    to: input.to,
    subject: sanitizeMailHeader(
      labAccountSetupEmailSubject(input.locale, input.organizationName),
    ),
    react: LabAccessLinkEmail({
      locale: input.locale,
      recipientName: input.recipientName,
      organizationName: input.organizationName,
      accessUrl: input.claimUrl,
      logoSrc: getEmailLogoSrc(),
    }),
  });
}

export async function deliverOrganizationInvitationEmail(input: {
  to: string;
  locale: EmailLocale;
  organizationName: string;
  invitedByUsername: string;
  invitedByEmail: string;
  inviteLink: string;
  role: string;
}): Promise<void> {
  const { vocabulary } = emailText(input.locale);
  const roleLabel = isRoleName(input.role)
    ? vocabulary(roleLabels[input.role])
    : input.role;
  await sendAuthEmail({
    from: platformFromEmail(),
    to: input.to,
    subject: sanitizeMailHeader(
      organizationInvitationEmailSubject(input.locale, input.organizationName),
    ),
    react: OrganizationInvitationEmail({
      locale: input.locale,
      invitedByUsername: input.invitedByUsername,
      invitedByEmail: input.invitedByEmail,
      organizationName: input.organizationName,
      inviteLink: input.inviteLink,
      roleLabel,
      logoSrc: getEmailLogoSrc(),
    }),
  });
}
