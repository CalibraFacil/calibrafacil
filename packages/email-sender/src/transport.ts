import { render, toPlainText } from "@react-email/render";
import {
  createTransport,
  type SendMailOptions,
  type Transporter,
} from "nodemailer";
import { Resend, type CreateEmailOptions } from "resend";
import {
  readEmailConfig,
  type PlatformEmailTransport,
} from "@calibra-facil/config";
import { classifyResendErrorName } from "./resend-domains";
import { reportEmailError } from "./report";
import { undeliverableRecipient } from "./recipients";

type Env = Record<string, string | undefined>;

export type { PlatformEmailTransport };

export type EmailDeliveryResult =
  | { ok: true; emailId?: string }
  | { ok: false; retryable: boolean; error: string };

export function resolvePlatformEmailTransport(
  env?: Env,
): PlatformEmailTransport | null {
  return readEmailConfig(env).transport;
}

let loggedConfigError = false;

export function isPlatformEmailConfigured(env?: Env): boolean {
  try {
    return resolvePlatformEmailTransport(env) !== null;
  } catch (error) {
    if (!loggedConfigError) {
      loggedConfigError = true;
      reportEmailError("Transport misconfigured", error, {
        event: "transport_misconfigured",
      });
    }
    return false;
  }
}

export function getPlatformFromEmail(env?: Env): string | undefined {
  try {
    return readEmailConfig(env).fromEmail;
  } catch {
    return undefined;
  }
}

async function sendViaResend(
  apiKey: string,
  payload: CreateEmailOptions,
): Promise<EmailDeliveryResult> {
  try {
    const { data, error } = await new Resend(apiKey).emails.send(payload);
    if (error) {
      const failureClass = classifyResendErrorName(error.name);
      return {
        ok: false,
        retryable:
          failureClass === "transient" || failureClass === "rate_limited",
        error: error.message,
      };
    }
    return { ok: true, emailId: data?.id };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown transport error";
    return { ok: false, retryable: true, error: message };
  }
}

let cachedSmtp: { key: string; transporter: Transporter } | undefined;

function smtpTransporter(
  config: Extract<PlatformEmailTransport, { kind: "smtp" }>,
): Transporter {
  const key = JSON.stringify(config);
  if (cachedSmtp?.key !== key) {
    cachedSmtp = {
      key,
      transporter: createTransport({
        host: config.host,
        port: config.port,
        secure: config.secure,
        auth: config.user
          ? { user: config.user, pass: config.password }
          : undefined,
      }),
    };
  }
  return cachedSmtp.transporter;
}

export async function toSmtpMessage(
  payload: CreateEmailOptions,
): Promise<SendMailOptions> {
  const html =
    payload.html ?? (payload.react ? await render(payload.react) : undefined);
  return {
    from: payload.from,
    to: payload.to,
    cc: payload.cc,
    bcc: payload.bcc,
    replyTo: payload.replyTo,
    subject: payload.subject,
    html,
    text: payload.text ?? (html ? toPlainText(html) : undefined),
    headers: payload.headers,
    attachments: payload.attachments?.map((attachment) => ({
      filename: attachment.filename || undefined,
      content:
        typeof attachment.content === "string"
          ? Buffer.from(attachment.content, "base64")
          : attachment.content,
      path: attachment.path,
      contentType: attachment.contentType,
      cid: attachment.contentId,
    })),
  };
}

function readField(value: unknown, field: string): unknown {
  return typeof value === "object" && value !== null && field in value
    ? Object.getOwnPropertyDescriptor(value, field)?.value
    : undefined;
}

export function isRetryableSmtpError(error: unknown): boolean {
  const responseCode = readField(error, "responseCode");
  if (typeof responseCode === "number") return responseCode < 500;
  const code = readField(error, "code");
  return code !== "EAUTH" && code !== "EENVELOPE" && code !== "EMESSAGE";
}

async function sendViaSmtp(
  config: Extract<PlatformEmailTransport, { kind: "smtp" }>,
  payload: CreateEmailOptions,
): Promise<EmailDeliveryResult> {
  if (payload.template) {
    return {
      ok: false,
      retryable: false,
      error: "Resend-hosted templates cannot be sent over SMTP",
    };
  }
  try {
    const info: unknown = await smtpTransporter(config).sendMail(
      await toSmtpMessage(payload),
    );
    const messageId = readField(info, "messageId");
    return {
      ok: true,
      emailId: typeof messageId === "string" ? messageId : undefined,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown SMTP error";
    return {
      ok: false,
      retryable: isRetryableSmtpError(error),
      error: message,
    };
  }
}

export async function sendPlatformEmail(
  payload: CreateEmailOptions,
): Promise<EmailDeliveryResult> {
  const refused = undeliverableRecipient(payload);
  if (refused) {
    return {
      ok: false,
      retryable: false,
      error: `Refusing to send to the undeliverable address ${refused}`,
    };
  }
  let transport: PlatformEmailTransport | null;
  try {
    transport = resolvePlatformEmailTransport();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Invalid e-mail transport";
    return { ok: false, retryable: false, error: message };
  }
  if (!transport) {
    return {
      ok: false,
      retryable: false,
      error: "E-mail is not configured (set SMTP_HOST or RESEND_API_KEY)",
    };
  }
  return transport.kind === "smtp"
    ? sendViaSmtp(transport, payload)
    : sendViaResend(transport.apiKey, payload);
}
