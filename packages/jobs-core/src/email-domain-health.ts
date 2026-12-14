import { readEmailConfig } from "@calibra-facil/config";
import { db, systemDb } from "@calibra-facil/db";
import { forOrg, type OrgExecutor } from "@calibra-facil/db/for-org";
import {
  organizationEmailDomain,
  organizationEventLog,
} from "@calibra-facil/db/schema";
import {
  decryptResendApiKey,
  getEmailDomainMasterKey,
  getResendDomain,
} from "@calibra-facil/email-sender";
import { eq } from "drizzle-orm";
import { log } from "./log";

export interface EmailDomainHealthResult {
  checked: number;
  verified: number;
  unverified: number;
  keyInvalid: number;
  skipped: number;
}

type EmailDomainRow = typeof organizationEmailDomain.$inferSelect;

function resolveApiKey(
  row: EmailDomainRow,
  masterKey: string | undefined,
): string | undefined {
  if (row.mode === "managed") {
    return readEmailConfig().resendApiKey;
  }
  if (!masterKey || !row.resendApiKeyEncrypted || !row.resendApiKeyIv) {
    return undefined;
  }
  try {
    return decryptResendApiKey(
      row.resendApiKeyEncrypted,
      row.resendApiKeyIv,
      masterKey,
    );
  } catch (error) {
    log.error(
      `[EmailDomainHealth] Failed to decrypt key for org ${row.organizationId}:`,
      { error },
    );
    return undefined;
  }
}

export type EmailDomainHealthConnections = {
  application: OrgExecutor;
  system: Pick<OrgExecutor, "select">;
};

type AuditEvent = { action: string; details: Record<string, unknown> };

async function applyRowWrite(
  application: OrgExecutor,
  row: EmailDomainRow,
  set: Partial<typeof organizationEmailDomain.$inferInsert>,
  events: AuditEvent[],
): Promise<void> {
  await forOrg(application, row.organizationId).transaction(async (tx) => {
    await tx
      .update(organizationEmailDomain)
      .set(set)
      .where(eq(organizationEmailDomain.id, row.id));
    if (events.length > 0) {
      await tx.insert(organizationEventLog).values(
        events.map((event) => ({
          organizationId: row.organizationId,
          action: event.action,
          entityType: "email_sender_domain",
          entityId: row.id,
          details: event.details,
        })),
      );
    }
  });
}

async function checkRow(
  application: OrgExecutor,
  row: EmailDomainRow,
  masterKey: string | undefined,
  result: EmailDomainHealthResult,
): Promise<void> {
  const apiKey = resolveApiKey(row, masterKey);
  if (!apiKey) {
    result.skipped++;
    return;
  }

  const details = await getResendDomain(apiKey, row.resendDomainId);
  result.checked++;

  if (!details.ok) {
    if (details.failureClass === "invalid_key") {
      const message = `${details.errorName}: ${details.message}`;
      await applyRowWrite(
        application,
        row,
        {
          keyStatus: "invalid",
          keyLastError: message,
          updatedAt: new Date(),
        },
        row.keyStatus !== "invalid"
          ? [
              {
                action: "email_sender_domain.key_failed",
                details: {
                  source: "health_cron",
                  failureClass: details.failureClass,
                  error: message,
                },
              },
            ]
          : [],
      );
      result.keyInvalid++;
      return;
    }

    if (details.failureClass === "sender_config") {
      await applyRowWrite(
        application,
        row,
        {
          status: "failed",
          verifiedAt: null,
          updatedAt: new Date(),
        },
        row.verifiedAt
          ? [
              {
                action: "email_sender_domain.verification_lost",
                details: {
                  source: "health_cron",
                  error: `${details.errorName}: ${details.message}`,
                },
              },
            ]
          : [],
      );
      result.unverified++;
      return;
    }

    result.skipped++;
    return;
  }

  const isVerified = details.data.status === "verified";
  const now = new Date();
  const events: AuditEvent[] = [];
  if (isVerified && !row.verifiedAt) {
    events.push({
      action: "email_sender_domain.verified",
      details: { source: "health_cron", hostname: row.hostname },
    });
  }
  if (!isVerified && row.verifiedAt) {
    events.push({
      action: "email_sender_domain.verification_lost",
      details: {
        source: "health_cron",
        hostname: row.hostname,
        resendStatus: details.data.status,
      },
    });
  }
  if (row.keyStatus !== "ok") {
    events.push({
      action: "email_sender_domain.key_recovered",
      details: { source: "health_cron", previousKeyStatus: row.keyStatus },
    });
  }
  await applyRowWrite(
    application,
    row,
    {
      status: details.data.status,
      dnsRecords: details.data.records,
      verifiedAt: isVerified ? (row.verifiedAt ?? now) : null,
      lastVerifiedAt: isVerified ? now : row.lastVerifiedAt,
      keyStatus: "ok",
      keyLastError: null,
      updatedAt: now,
    },
    events,
  );

  if (isVerified) {
    result.verified++;
  } else {
    result.unverified++;
  }
}

export async function processEmailDomainHealth(
  connections: EmailDomainHealthConnections = {
    application: db,
    system: systemDb,
  },
): Promise<EmailDomainHealthResult> {
  const result: EmailDomainHealthResult = {
    checked: 0,
    verified: 0,
    unverified: 0,
    keyInvalid: 0,
    skipped: 0,
  };

  const masterKey = getEmailDomainMasterKey();
  const rows = await connections.system.select().from(organizationEmailDomain);

  for (const row of rows) {
    try {
      // oxlint-disable-next-line no-await-in-loop
      await checkRow(connections.application, row, masterKey, result);
    } catch (error) {
      log.error(
        `[EmailDomainHealth] Unexpected error for org ${row.organizationId}:`,
        { error },
      );
      result.skipped++;
    }
  }

  console.log(`[EmailDomainHealth] Sweep complete: ${JSON.stringify(result)}`);
  return result;
}
