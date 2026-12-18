import { errorMessage } from "@calibra-facil/shared/telemetry";
import { withOrg, SYSTEM_ACTOR } from "../../../lib/org-context";
import { readOriginsConfig } from "@calibra-facil/config";
import { systemDb } from "@calibra-facil/db";
import {
  asset,
  calibrationJob,
  nonConformance,
  ootEmailOutbox,
  ootNotification,
  organization,
  referenceStandard,
  standardRecall,
} from "@calibra-facil/db/schema";
import {
  OotNotificationEmail,
  ootNotificationEmailSubject,
} from "@calibra-facil/email";
import {
  customerRecipientLocale,
  getLabEmailBrand,
  isEmailSuppressed,
  sendOotCustomerEmail,
} from "@calibra-facil/notifications";
import { and, asc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { OOT_NOTIFICATION_MACHINE } from "@calibra-facil/schemas/machines";
import { isReleaseExhausting } from "../../../lib/outbox-release";
import { orgDb } from "../../../lib/org-db";
import {
  createR2Client,
  downloadFromR2,
  r2EnvForStorageDependentWork,
  resolveBucketName,
} from "../../../lib/storage";
import { executeRowCount } from "../../../lib/db";
import { reportServerError } from "../../../lib/observability";

const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_MAX_ATTEMPTS = 3;
const CLAIM_LEASE_SECONDS = 120;

export interface DrainOotEmailsResult {
  processed: number;
  sent: number;
  skipped: number;
  deferred: number;
  released: number;
  errors: number;
}

async function claimOutboxRow(
  organizationId: string,
  rowId: number,
): Promise<boolean> {
  const result: unknown = await withOrg(
    organizationId,
    SYSTEM_ACTOR,
    async ({ tx }) =>
      tx.execute(
        sql`UPDATE oot_email_outbox
        SET claimed_at = now()
        WHERE id = ${rowId}
          AND organization_id = ${organizationId}
          AND processed_at IS NULL
          AND (claimed_at IS NULL OR claimed_at < now() - (${CLAIM_LEASE_SECONDS}::int * interval '1 second'))
        RETURNING id`,
      ),
  );
  return executeRowCount(result) > 0;
}

async function releaseOutboxRow(
  organizationId: string,
  rowId: number,
  errorMessage: string,
  deadLetter: boolean,
): Promise<void> {
  await withOrg(organizationId, SYSTEM_ACTOR, async ({ tx }) => {
    if (deadLetter) {
      await tx.execute(
        sql`UPDATE oot_email_outbox
          SET claimed_at = NULL,
              attempts = attempts + 1,
              last_error = ${errorMessage},
              dead_letter_at = now()
          WHERE id = ${rowId} AND organization_id = ${organizationId}`,
      );
      return;
    }
    await tx.execute(
      sql`UPDATE oot_email_outbox
        SET claimed_at = NULL,
            attempts = attempts + 1,
            last_error = ${errorMessage}
        WHERE id = ${rowId} AND organization_id = ${organizationId}`,
    );
  });
}

async function deferOutboxRow(
  organizationId: string,
  rowId: number,
): Promise<void> {
  await withOrg(organizationId, SYSTEM_ACTOR, async ({ tx }) => {
    await tx.execute(
      sql`UPDATE oot_email_outbox
        SET claimed_at = NULL,
            last_error = 'PDF não gerado ainda — aguardando renderização'
        WHERE id = ${rowId} AND organization_id = ${organizationId}`,
    );
  });
}

async function markOutboxRowProcessed(
  organizationId: string,
  rowId: number,
): Promise<void> {
  await withOrg(organizationId, SYSTEM_ACTOR, async ({ tx }) => {
    await tx.execute(
      sql`UPDATE oot_email_outbox
        SET processed_at = now()
        WHERE id = ${rowId} AND organization_id = ${organizationId}`,
    );
  });
}

export async function drainOotEmailOutbox(options?: {
  batchSize?: number;
  maxAttempts?: number;
}): Promise<DrainOotEmailsResult> {
  const batchSize = options?.batchSize ?? DEFAULT_BATCH_SIZE;
  const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  const result: DrainOotEmailsResult = {
    processed: 0,
    sent: 0,
    skipped: 0,
    deferred: 0,
    released: 0,
    errors: 0,
  };

  try {
    const pendingRows = await systemDb
      .select({
        id: ootEmailOutbox.id,
        organizationId: ootEmailOutbox.organizationId,
        notificationId: ootEmailOutbox.notificationId,
        attempts: ootEmailOutbox.attempts,
      })
      .from(ootEmailOutbox)
      .where(
        and(
          isNull(ootEmailOutbox.processedAt),
          lt(ootEmailOutbox.attempts, maxAttempts),
          sql`(${ootEmailOutbox.claimedAt} IS NULL OR ${ootEmailOutbox.claimedAt} < now() - (${CLAIM_LEASE_SECONDS}::int * interval '1 second'))`,
        ),
      )
      .orderBy(asc(ootEmailOutbox.createdAt))
      .limit(batchSize);

    for (const row of pendingRows) {
      try {
        const claimed = await claimOutboxRow(row.organizationId, row.id);
        if (!claimed) {
          result.skipped++;
          continue;
        }

        result.processed++;

        const [notification] = await orgDb(row.organizationId).transaction(
          (o) =>
            o
              .select({
                id: ootNotification.id,
                ncId: ootNotification.ncId,
                status: ootNotification.status,
                recipientName: ootNotification.recipientName,
                recipientEmail: ootNotification.recipientEmail,
                customerId: calibrationJob.customerId,
                certificateNumber: ootNotification.certificateNumber,
                pdfR2Key: ootNotification.pdfR2Key,
                ackToken: ootNotification.ackToken,
                acknowledgedAt: ootNotification.acknowledgedAt,
                recallId: ootNotification.recallId,
                ncNumber: nonConformance.ncNumber,
                labName: organization.name,
                assetName: asset.name,
                standardName: referenceStandard.name,
              })
              .from(ootNotification)
              .innerJoin(
                nonConformance,
                eq(ootNotification.ncId, nonConformance.id),
              )
              .innerJoin(
                organization,
                eq(ootNotification.organizationId, organization.id),
              )
              .innerJoin(
                calibrationJob,
                eq(ootNotification.jobId, calibrationJob.id),
              )
              .innerJoin(asset, eq(calibrationJob.assetId, asset.id))
              .leftJoin(
                standardRecall,
                eq(ootNotification.recallId, standardRecall.id),
              )
              .leftJoin(
                referenceStandard,
                eq(standardRecall.standardId, referenceStandard.id),
              )
              .where(
                and(
                  eq(ootNotification.id, row.notificationId),
                  eq(ootNotification.organizationId, row.organizationId),
                ),
              )
              .limit(1),
        );

        if (!notification) {
          await markOutboxRowProcessed(row.organizationId, row.id);
          result.skipped++;
          continue;
        }
        if (!notification.recipientEmail?.includes("@")) {
          await markOutboxRowProcessed(row.organizationId, row.id);
          result.skipped++;
          continue;
        }
        if (notification.acknowledgedAt) {
          await markOutboxRowProcessed(row.organizationId, row.id);
          result.skipped++;
          continue;
        }
        if (await isEmailSuppressed(notification.recipientEmail, "all")) {
          await markOutboxRowProcessed(row.organizationId, row.id);
          result.skipped++;
          continue;
        }

        if (!notification.pdfR2Key) {
          await deferOutboxRow(row.organizationId, row.id);
          result.deferred++;
          continue;
        }

        let attachment: { filename: string; content: Uint8Array } | undefined;
        const r2Env = r2EnvForStorageDependentWork(
          "attach the out-of-tolerance notification PDF",
        );
        if (r2Env) {
          const client = createR2Client(r2Env);
          const bytes = await downloadFromR2(
            client,
            resolveBucketName(r2Env, "documents"),
            notification.pdfR2Key,
          );
          attachment = {
            filename: `notificacao-7-10-${notification.ncNumber}.pdf`,
            content: bytes,
          };
        }

        const brand = await getLabEmailBrand(row.organizationId);
        const apiBaseUrl = readOriginsConfig().apiBaseUrl;
        const ackUrl = `${apiBaseUrl}/api/public/oot-ack/${notification.ackToken}`;

        const locale = await customerRecipientLocale({
          organizationId: row.organizationId,
          customerId: notification.customerId,
          email: notification.recipientEmail,
        });
        const sendResult = await sendOotCustomerEmail({
          recipientEmail: notification.recipientEmail,
          brand,
          subject: ootNotificationEmailSubject(locale, notification.ncNumber),
          email: OotNotificationEmail({
            locale,
            recipientName: notification.recipientName ?? undefined,
            labName: brand?.name ?? notification.labName,
            ncNumber: notification.ncNumber,
            instrumentDescription: notification.assetName,
            certificateNumber: notification.certificateNumber ?? undefined,
            kind: notification.recallId ? "standard_recall" : "as_found",
            standardName: notification.standardName ?? undefined,
            ackUrl,
            logoSrc: brand?.logoSrc,
            brand,
          }),
          attachment,
        });

        if (sendResult.sent) {
          await markOutboxRowProcessed(row.organizationId, row.id);
          await orgDb(row.organizationId).transaction(async (o) => {
            await o
              .update(ootNotification)
              .set({
                status: "SENT",
                sentAt: new Date(),
              })
              .where(
                and(
                  eq(ootNotification.id, notification.id),
                  isNull(ootNotification.acknowledgedAt),
                  inArray(
                    ootNotification.status,
                    OOT_NOTIFICATION_MACHINE.allowedFrom("send"),
                  ),
                ),
              );
          });
          result.sent++;
        } else if (sendResult.skipped) {
          await deferOutboxRow(row.organizationId, row.id);
          result.deferred++;
        } else {
          await releaseOutboxRow(
            row.organizationId,
            row.id,
            sendResult.error ?? "unknown send error",
            isReleaseExhausting(row.attempts, maxAttempts),
          );
          result.released++;
        }
      } catch (rowError) {
        result.errors++;
        const message = errorMessage(rowError);
        reportServerError(rowError, {
          surface: "oot-email-drain",
          tags: { step: "row", outboxId: String(row.id) },
        });
        try {
          await releaseOutboxRow(
            row.organizationId,
            row.id,
            message,
            isReleaseExhausting(row.attempts, maxAttempts),
          );
          result.released++;
        } catch (releaseError) {
          reportServerError(releaseError, {
            surface: "oot-email-drain",
            tags: { step: "release", outboxId: String(row.id) },
          });
        }
      }
    }
  } catch (error) {
    result.errors++;
    reportServerError(error, {
      surface: "oot-email-drain",
      tags: { step: "drain" },
    });
  }

  return result;
}
