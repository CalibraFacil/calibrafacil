import { render } from "@react-email/render";
import {
  formatFromEmail,
  getPlatformFromEmail,
  getReplyToEmail,
  isPlatformEmailConfigured,
  sanitizeMailHeader,
  sendPlatformEmail,
} from "@calibra-facil/email-sender";
import type { EmailBrand } from "@calibra-facil/email";
import { log } from "./log";
import { errorMessage } from "@calibra-facil/shared/telemetry";

export interface OotCustomerEmailInput {
  recipientEmail: string;
  brand: EmailBrand | undefined;
  subject: string;
  email: React.ReactNode;
  attachment?: { filename: string; content: Uint8Array };
}

export type OotCustomerEmailResult =
  | { sent: true; skipped?: false; emailId?: string; error?: undefined }
  | { sent: false; skipped: true; skipReason: string; error?: undefined }
  | { sent: false; skipped?: false; error: string };

export async function sendOotCustomerEmail(
  input: OotCustomerEmailInput,
): Promise<OotCustomerEmailResult> {
  const { recipientEmail, brand, subject, email, attachment } = input;

  const fromEmail = getPlatformFromEmail();

  if (!isPlatformEmailConfigured() || !fromEmail) {
    log.error(
      "[OotEmail] EMAIL MISCONFIGURED: no e-mail transport (SMTP_HOST or RESEND_API_KEY) or no sender (EMAIL_FROM).",
    );
    return {
      sent: false,
      skipped: true,
      skipReason: "Email transport not configured",
    } satisfies OotCustomerEmailResult;
  }

  try {
    const html = await render(email);

    const delivery = await sendPlatformEmail({
      from: formatFromEmail(fromEmail, brand),
      to: recipientEmail,
      subject: sanitizeMailHeader(subject),
      html,
      replyTo: getReplyToEmail(brand),
      attachments: attachment
        ? [
            {
              filename: attachment.filename,
              content: Buffer.from(attachment.content),
            },
          ]
        : undefined,
    });

    if (!delivery.ok) {
      log.error("[OotEmail] Failed to send notification email:", {
        error: errorMessage(delivery.error),
      });
      return {
        sent: false,
        error: delivery.error,
      } satisfies OotCustomerEmailResult;
    }

    return {
      sent: true,
      emailId: delivery.emailId,
    } satisfies OotCustomerEmailResult;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown transport error";
    log.error("[OotEmail] Failed to send notification email:", { error });
    return { sent: false, error: message } satisfies OotCustomerEmailResult;
  }
}
