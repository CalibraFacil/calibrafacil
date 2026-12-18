import { render } from "@react-email/render";
import {
  formatFromEmail,
  formatLabFromHeader,
  getPlatformFromEmail,
  getReplyToEmail,
  isPlatformEmailConfigured,
  sanitizeMailHeader,
  sendEmailWithLabSender,
  stripBrandSender,
} from "@calibra-facil/email-sender";
import { labEmailSenderResolver } from "@calibra-facil/lab-email-domain";
import type { EmailBrand, EmailLocale } from "@calibra-facil/email";
import { customerRecipientLocale } from "./recipient-locale";
import { log } from "./log";
import { errorMessage } from "@calibra-facil/shared/telemetry";

export interface ServiceOrderDispatchTarget {
  id: number;
  publicId: string;
  organizationId: string;
  customerId: number;
  serviceOrderNumber: string;
  clientContactSnapshot: Record<string, unknown> | null | undefined;
}

export interface CustomerDispatchTarget {
  id: number;
  name: string;
  email: string | null | undefined;
}

export interface ServiceOrderEmailRenderContext {
  locale: EmailLocale;
  serviceOrder: ServiceOrderDispatchTarget;
  customer: CustomerDispatchTarget;
  brand: EmailBrand | undefined;
}

export interface ServiceOrderEmailInput {
  serviceOrder: ServiceOrderDispatchTarget;
  customer: CustomerDispatchTarget;
  brand: EmailBrand | undefined;
  subject: (locale: EmailLocale) => string;
  renderEmail: (ctx: ServiceOrderEmailRenderContext) => React.ReactNode;
}

export type ServiceOrderCustomerEmailResult =
  | {
      sent: true;
      skipped?: false;
      emailId?: string;
      recipientEmail?: string;
      error?: undefined;
    }
  | {
      sent: false;
      skipped: true;
      skipReason: string;
      error?: undefined;
    }
  | { sent: false; skipped?: false; error: string };

function isValidEmailAddress(value: unknown): value is string {
  return (
    typeof value === "string" && value.trim().length > 0 && value.includes("@")
  );
}

export function resolveServiceOrderRecipient(
  serviceOrder: ServiceOrderDispatchTarget,
  customer: CustomerDispatchTarget,
): string | undefined {
  const snapshot = serviceOrder.clientContactSnapshot;
  if (snapshot !== null && snapshot !== undefined) {
    const snapshotEmail = snapshot["email"];
    if (isValidEmailAddress(snapshotEmail)) {
      return snapshotEmail.trim();
    }
  }

  const fallback = customer.email;
  if (isValidEmailAddress(fallback)) {
    return fallback.trim();
  }

  return undefined;
}

export async function sendServiceOrderCustomerEmail(
  input: ServiceOrderEmailInput,
): Promise<ServiceOrderCustomerEmailResult> {
  const { serviceOrder, customer, brand, subject, renderEmail } = input;

  const recipientEmail = resolveServiceOrderRecipient(serviceOrder, customer);
  if (!recipientEmail) {
    console.info(
      `[ServiceOrderEmail] No recipient address for OS ${serviceOrder.serviceOrderNumber} (id=${serviceOrder.id}); skipping.`,
    );
    return {
      sent: false,
      skipped: true,
      skipReason: "No valid recipient address could be resolved",
    } satisfies ServiceOrderCustomerEmailResult;
  }

  const fromEmail = getPlatformFromEmail();

  if (!isPlatformEmailConfigured() || !fromEmail) {
    log.error(
      "[ServiceOrderEmail] EMAIL MISCONFIGURED: no e-mail transport (SMTP_HOST or RESEND_API_KEY) or no sender (EMAIL_FROM).",
    );
    return {
      sent: false,
      skipped: true,
      skipReason: "Email transport not configured",
    } satisfies ServiceOrderCustomerEmailResult;
  }

  const locale = await customerRecipientLocale({
    organizationId: serviceOrder.organizationId,
    customerId: customer.id,
    email: recipientEmail,
  });
  const ctx: ServiceOrderEmailRenderContext = {
    locale,
    serviceOrder,
    customer,
    brand,
  };

  const emailElement = renderEmail(ctx);

  if (!emailElement) {
    console.info(
      `[ServiceOrderEmail] renderEmail returned null for OS ${serviceOrder.serviceOrderNumber}; skipping.`,
    );
    return {
      sent: false,
      skipped: true,
      skipReason: "renderEmail returned no element",
    } satisfies ServiceOrderCustomerEmailResult;
  }

  try {
    const outcome = await sendEmailWithLabSender({
      organizationId: brand?.sender?.organizationId,
      labSender: labEmailSenderResolver,
      buildPayload: async (sender) => {
        const brandVariant = sender ? brand : stripBrandSender(brand);
        const element =
          brandVariant === brand
            ? emailElement
            : renderEmail({
                locale,
                serviceOrder,
                customer,
                brand: brandVariant,
              });
        if (!element) {
          throw new Error("renderEmail returned no element for variant");
        }
        const html = await render(element);
        return {
          from:
            sender && brandVariant
              ? formatLabFromHeader(brandVariant.name, sender.fromAddress)
              : formatFromEmail(fromEmail, brandVariant),
          to: recipientEmail,
          subject: sanitizeMailHeader(subject(locale)),
          html,
          replyTo: getReplyToEmail(brandVariant),
        };
      },
    });

    if (outcome.sent) {
      return {
        sent: true,
        emailId: outcome.emailId,
        recipientEmail,
      } satisfies ServiceOrderCustomerEmailResult;
    }

    log.error(
      `[ServiceOrderEmail] Failed to send email for OS ${serviceOrder.serviceOrderNumber}: ${errorMessage(outcome.error)}`,
    );
    return {
      sent: false,
      error: outcome.error,
    } satisfies ServiceOrderCustomerEmailResult;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown transport error";
    log.error(
      `[ServiceOrderEmail] Failed to send email for OS ${serviceOrder.serviceOrderNumber}:`,
      { error },
    );
    return {
      sent: false,
      error: message,
    } satisfies ServiceOrderCustomerEmailResult;
  }
}
