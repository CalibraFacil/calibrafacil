import { readEmailConfig } from "@calibra-facil/config";
import { db } from "@calibra-facil/db";
import { forOrg } from "@calibra-facil/db/for-org";
import {
  organizationEmailDomain,
  organizationEventLog,
  type OrganizationEmailDomainKeyStatus,
} from "@calibra-facil/db/schema";
import { and, eq, ne } from "drizzle-orm";
import {
  decryptResendApiKey,
  EMAIL_DOMAIN_MASTER_KEY_ENV,
  getEmailDomainMasterKey,
  reportEmailError,
  type LabEmailCredential,
  type LabSenderResolver,
  type ResendFailureClass,
} from "@calibra-facil/email-sender";

export interface LabEmailSenderInfo {
  organizationId: string;
  fromAddress: string;
  hostname: string;
}

async function findUsableEmailDomainRow(organizationId: string) {
  const [row] = await forOrg(db, organizationId).transaction((o) =>
    o
      .select()
      .from(organizationEmailDomain)
      .where(
        and(
          eq(organizationEmailDomain.organizationId, organizationId),
          eq(organizationEmailDomain.isActive, true),
          ne(organizationEmailDomain.keyStatus, "invalid"),
        ),
      )
      .limit(1),
  );

  if (!row?.verifiedAt) return undefined;
  return row;
}

export async function resolveLabEmailSender(
  organizationId: string,
): Promise<LabEmailSenderInfo | undefined> {
  try {
    const row = await findUsableEmailDomainRow(organizationId);
    if (!row) return undefined;
    if (row.mode === "byok" && !getEmailDomainMasterKey()) return undefined;
    if (row.mode === "managed" && !readEmailConfig().resendApiKey)
      return undefined;

    return {
      organizationId,
      fromAddress: row.fromAddress,
      hostname: row.hostname,
    };
  } catch (error) {
    reportEmailError(
      `Failed to resolve lab sender for org ${organizationId}`,
      error,
      { event: "lab_sender_resolve_failed" },
    );
    return undefined;
  }
}

export async function getLabEmailCredential(
  organizationId: string,
): Promise<LabEmailCredential | undefined> {
  try {
    const row = await findUsableEmailDomainRow(organizationId);
    if (!row) return undefined;

    if (row.mode === "managed") {
      const platformKey = readEmailConfig().resendApiKey;
      if (!platformKey) return undefined;
      return {
        apiKey: platformKey,
        fromAddress: row.fromAddress,
        hostname: row.hostname,
      };
    }

    if (!row.resendApiKeyEncrypted || !row.resendApiKeyIv) return undefined;

    const masterKey = getEmailDomainMasterKey();
    if (!masterKey) {
      reportEmailError(
        `${EMAIL_DOMAIN_MASTER_KEY_ENV} is not set; falling back to the platform sender for org ${organizationId}`,
        undefined,
        { event: "lab_sender_master_key_missing" },
      );
      return undefined;
    }

    const apiKey = decryptResendApiKey(
      row.resendApiKeyEncrypted,
      row.resendApiKeyIv,
      masterKey,
    );

    return {
      apiKey,
      fromAddress: row.fromAddress,
      hostname: row.hostname,
    };
  } catch (error) {
    reportEmailError(
      `Failed to resolve lab credential for org ${organizationId}`,
      error,
      { event: "lab_credential_resolve_failed" },
    );
    return undefined;
  }
}

function keyStatusForFailure(
  failureClass: ResendFailureClass,
): OrganizationEmailDomainKeyStatus | undefined {
  if (failureClass === "invalid_key") return "invalid";
  if (failureClass === "quota_exhausted") return "rate_limited";
  return undefined;
}

export async function markLabEmailKeyFailure(
  organizationId: string,
  failureClass: ResendFailureClass,
  message: string,
): Promise<void> {
  const nextStatus = keyStatusForFailure(failureClass);
  if (!nextStatus) return;

  try {
    await forOrg(db, organizationId).transaction(async (o) => {
      const updated = await o
        .update(organizationEmailDomain)
        .set({
          keyStatus: nextStatus,
          keyLastError: message,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(organizationEmailDomain.organizationId, organizationId),
            ne(organizationEmailDomain.keyStatus, nextStatus),
          ),
        )
        .returning();

      const transitioned = updated[0];
      if (!transitioned) return;

      await o.insert(organizationEventLog).values({
        organizationId,
        action: "email_sender_domain.key_failed",
        entityType: "email_sender_domain",
        entityId: transitioned.id,
        details: { failureClass, keyStatus: nextStatus, error: message },
      });
    });
  } catch (error) {
    reportEmailError(
      `Failed to record key failure for org ${organizationId}`,
      error,
      { event: "lab_key_failure_record_failed" },
    );
  }
}

export const labEmailSenderResolver: LabSenderResolver = {
  getCredential: getLabEmailCredential,
  recordKeyFailure: markLabEmailKeyFailure,
};
