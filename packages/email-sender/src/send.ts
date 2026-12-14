import { undeliverableRecipient } from "./recipients";
import { Resend, type CreateEmailOptions } from "resend";
import {
  classifyResendErrorName,
  type ResendFailureClass,
} from "./resend-domains";
import { reportEmailError } from "./report";
import { sendPlatformEmail } from "./transport";

export interface LabEmailCredential {
  apiKey: string;
  fromAddress: string;
  hostname: string;
}

export interface LabSenderResolver {
  getCredential(
    organizationId: string,
  ): Promise<LabEmailCredential | undefined>;
  recordKeyFailure(
    organizationId: string,
    failureClass: ResendFailureClass,
    message: string,
  ): Promise<void>;
}

interface LabSenderContext {
  fromAddress: string;
  hostname: string;
}

export type EmailPayloadBuilder = (
  sender: LabSenderContext | null,
) => Promise<CreateEmailOptions> | CreateEmailOptions;

export type SendEmailOutcome =
  | {
      sent: true;
      emailId?: string;
      usedLabSender: boolean;
      fellBack: boolean;
    }
  | { sent: false; retryable: boolean; error: string };

async function sendOnce(
  apiKey: string,
  payload: CreateEmailOptions,
): Promise<
  | { ok: true; emailId?: string }
  | { ok: false; errorName: string; message: string }
> {
  const refused = undeliverableRecipient(payload);
  if (refused) {
    return {
      ok: false,
      errorName: "validation_error",
      message: `Refusing to send to the undeliverable address ${refused}`,
    };
  }
  try {
    const resend = new Resend(apiKey);
    const { data, error } = await resend.emails.send(payload);
    if (error) {
      return { ok: false, errorName: error.name, message: error.message };
    }
    return { ok: true, emailId: data?.id };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown transport error";
    return { ok: false, errorName: "transport_error", message };
  }
}

export async function sendEmailWithLabSender(params: {
  organizationId: string | undefined;
  labSender?: LabSenderResolver;
  buildPayload: EmailPayloadBuilder;
}): Promise<SendEmailOutcome> {
  const { labSender } = params;
  const credential =
    params.organizationId && labSender
      ? await labSender.getCredential(params.organizationId)
      : undefined;

  let fellBack = false;

  if (credential && params.organizationId && labSender) {
    let labResult: Awaited<ReturnType<typeof sendOnce>>;
    try {
      const labPayload = await params.buildPayload({
        fromAddress: credential.fromAddress,
        hostname: credential.hostname,
      });
      labResult = await sendOnce(credential.apiKey, labPayload);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to build lab payload";
      labResult = { ok: false, errorName: "transport_error", message };
    }

    if (labResult.ok) {
      return {
        sent: true,
        emailId: labResult.emailId,
        usedLabSender: true,
        fellBack: false,
      };
    }

    const failureClass = classifyResendErrorName(labResult.errorName);
    if (failureClass === "transient") {
      return { sent: false, retryable: true, error: labResult.message };
    }

    reportEmailError(
      `Lab sender failed for org ${params.organizationId} (${labResult.errorName}: ${labResult.message}); falling back to the platform sender`,
      undefined,
      { event: "lab_sender_fallback" },
    );
    await labSender.recordKeyFailure(
      params.organizationId,
      failureClass,
      `${labResult.errorName}: ${labResult.message}`,
    );
    fellBack = true;
  }

  let platformPayload: CreateEmailOptions;
  try {
    platformPayload = await params.buildPayload(null);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Failed to build platform payload";
    return { sent: false, retryable: false, error: message };
  }

  const platformResult = await sendPlatformEmail(platformPayload);
  if (platformResult.ok) {
    return {
      sent: true,
      emailId: platformResult.emailId,
      usedLabSender: false,
      fellBack,
    };
  }

  return {
    sent: false,
    retryable: platformResult.retryable,
    error: platformResult.error,
  };
}
