import { withOrg, SYSTEM_ACTOR } from "../../../lib/org-context";
import { systemDb } from "@calibra-facil/db";
import { customer, serviceOrderEmailOutbox } from "@calibra-facil/db/schema";
import { eq, and, isNull, lt, asc } from "drizzle-orm";
import { sql } from "drizzle-orm";
import {
  sendServiceOrderCustomerEmail,
  getLabEmailBrand,
} from "@calibra-facil/notifications";
import {
  ServiceOrderStatusEmail,
  serviceOrderStatusEmailSubject,
} from "@calibra-facil/email";
import { getStatusEmailDescriptor } from "./status-email-map";
import { parseOutboxPayloadByNamespace } from "./email-outbox-payloads";
import { sendServiceOrderEmailOnce } from "./service-order-email-once";
import { dispatchNovaOsEmail } from "./nova-os-email-dispatch";
import { dispatchNovoOrcamentoEmail } from "./novo-orcamento-email-dispatch";
import { dispatchOrcamentoAprovadoEmail } from "./orcamento-aprovado-email-dispatch";
import { dispatchOrcamentoRecusadoEmail } from "./orcamento-recusado-email-dispatch";
import { isReleaseExhausting } from "../../../lib/outbox-release";
import { executeRows } from "../../../lib/db";
import { z } from "zod";
import { log } from "../../../lib/logger";
import { reportServerError } from "../../../lib/observability";
import { isRecord, toRecord } from "@calibra-facil/shared/record";

const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_MAX_ATTEMPTS = 3;
const CLAIM_LEASE_SECONDS = 120;

export interface DrainServiceOrderEmailsResult {
  processed: number;
  sent: number;
  skipped: number;
  released: number;
  errors: number;
}

interface OutboxRow {
  id: number;
  organizationId: string;
  serviceOrderId: number;
  targetStatus: string;
  eventKey: string | undefined;
  payload: Record<string, unknown> | undefined;
  attempts: number;
}

interface ClaimResult {
  id: number;
}

interface ServiceOrderEmailData {
  id: number;
  publicId: string;
  organizationId: string;
  customerId: number;
  serviceOrderNumber: string;
  clientContactSnapshot: Record<string, unknown> | null | undefined;
}

interface CustomerEmailData {
  id: number;
  name: string;
  email: string | null | undefined;
}

function toRecordOrNull(
  val: unknown,
): Record<string, unknown> | null | undefined {
  if (val === null) return null;
  return isRecord(val) ? toRecord(val) : undefined;
}

async function claimOutboxRow(
  organizationId: string,
  rowId: number,
): Promise<ClaimResult | undefined> {
  const result: unknown = await withOrg(
    organizationId,
    SYSTEM_ACTOR,
    async ({ tx }) =>
      tx.execute(
        sql`UPDATE service_order_email_outbox
        SET claimed_at = now()
        WHERE id = ${rowId}
          AND organization_id = ${organizationId}
          AND processed_at IS NULL
          AND (claimed_at IS NULL OR claimed_at < now() - (${CLAIM_LEASE_SECONDS}::int * interval '1 second'))
        RETURNING id`,
      ),
  );
  const [claimed] = executeRows(result, z.object({ id: z.number() }));
  return claimed ? { id: claimed.id } : undefined;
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
        sql`UPDATE service_order_email_outbox
          SET claimed_at = NULL,
              attempts = attempts + 1,
              last_error = ${errorMessage},
              dead_letter_at = now()
          WHERE id = ${rowId} AND organization_id = ${organizationId}`,
      );
      return;
    }
    await tx.execute(
      sql`UPDATE service_order_email_outbox
        SET claimed_at = NULL,
            attempts = attempts + 1,
            last_error = ${errorMessage}
        WHERE id = ${rowId} AND organization_id = ${organizationId}`,
    );
  });
}

async function markOutboxRowProcessed(
  organizationId: string,
  rowId: number,
  options: { redactCredentials: boolean },
): Promise<void> {
  await withOrg(organizationId, SYSTEM_ACTOR, async ({ tx }) => {
    if (options.redactCredentials) {
      await tx.execute(
        sql`UPDATE service_order_email_outbox
          SET processed_at = now(),
              payload = jsonb_set(
                jsonb_set(payload, '{publicAccessToken}', '"[REDACTED]"', false),
                '{approvalCode}', '"[REDACTED]"', false)
          WHERE id = ${rowId} AND organization_id = ${organizationId}`,
      );
      return;
    }
    await tx.execute(
      sql`UPDATE service_order_email_outbox
        SET processed_at = now()
        WHERE id = ${rowId} AND organization_id = ${organizationId}`,
    );
  });
}

async function dispatchBcdEmailForRow(
  row: OutboxRow & { eventKey: string; payload: Record<string, unknown> },
): Promise<boolean> {
  const parseResult = parseOutboxPayloadByNamespace(row.eventKey, row.payload);

  if (parseResult.namespace === "unknown") {
    return false;
  }

  if (parseResult.namespace === "invalid") {
    log("warn", "service_order_email_malformed_payload", {
      eventKey: row.eventKey,
      outboxId: row.id,
    });
    return true;
  }

  if (parseResult.namespace === "nova_os") {
    const p = parseResult.payload;
    const outcome = await sendServiceOrderEmailOnce({
      organizationId: row.organizationId,
      serviceOrderId: row.serviceOrderId,
      eventKey: row.eventKey,
      dispatch: () =>
        dispatchNovaOsEmail({
          serviceOrderId: p.serviceOrderId,
          serviceOrderNumber: p.serviceOrderNumber,
          organizationId: p.organizationId,
          publicId: p.publicId,
          customerId: p.customerId,
          clientContactSnapshot: p.clientContactSnapshot ?? null,
          customerName: p.customerName,
          customerEmail: p.customerEmail ?? null,
          assetManufacturer: p.assetManufacturer ?? null,
          assetModel: p.assetModel ?? null,
          assetSerialNumber: p.assetSerialNumber ?? null,
          openedAt: new Date(p.openedAt),
          claimedDefect: p.claimedDefect,
        }),
    });
    return outcome !== "failed";
  }

  if (parseResult.namespace === "orcamento_sent") {
    const p = parseResult.payload;
    const outcome = await sendServiceOrderEmailOnce({
      organizationId: row.organizationId,
      serviceOrderId: row.serviceOrderId,
      eventKey: row.eventKey,
      dispatch: () =>
        dispatchNovoOrcamentoEmail({
          serviceOrderId: p.serviceOrderId,
          quoteId: p.quoteId,
          serviceOrderNumber: p.serviceOrderNumber,
          organizationId: p.organizationId,
          publicId: p.publicId,
          customerId: p.customerId,
          clientContactSnapshot: p.clientContactSnapshot ?? null,
          customerName: p.customerName,
          customerEmail: p.customerEmail ?? null,
          customerTaxId: p.customerTaxId ?? null,
          assetManufacturer: p.assetManufacturer ?? null,
          assetModel: p.assetModel ?? null,
          assetInventoryCode: p.assetInventoryCode ?? null,
          openedAt: new Date(p.openedAt),
          assetSerialNumber: p.assetSerialNumber ?? null,
          displaySpecs: p.displaySpecs ?? null,
          claimedDefect: p.claimedDefect,
          items: p.items,
          subtotalServicesCents: p.subtotalServicesCents,
          subtotalPartsCents: p.subtotalPartsCents,
          freightCents: p.freightCents,
          discountCents: p.discountCents,
          totalCents: p.totalCents,
          currency: p.currency,
          publicAccessToken: p.publicAccessToken,
          approvalCode: p.approvalCode ?? null,
          portalAppUrl: p.portalAppUrl,
        }),
    });
    return outcome !== "failed";
  }

  if (parseResult.namespace === "quote_approved") {
    const p = parseResult.payload;
    const outcome = await sendServiceOrderEmailOnce({
      organizationId: row.organizationId,
      serviceOrderId: row.serviceOrderId,
      eventKey: row.eventKey,
      dispatch: () =>
        dispatchOrcamentoAprovadoEmail({
          serviceOrderId: p.serviceOrderId,
          quoteId: p.quoteId,
          serviceOrderNumber: p.serviceOrderNumber,
          organizationId: p.organizationId,
          publicId: p.publicId,
          customerId: p.customerId,
          clientContactSnapshot: p.clientContactSnapshot ?? null,
          customerName: p.customerName,
          customerEmail: p.customerEmail ?? null,
          totalApprovedCents: p.totalApprovedCents,
          acceptedOptionals: p.acceptedOptionals,
          optionalsOffered: p.optionalsOffered,
          currency: p.currency,
        }),
    });
    return outcome !== "failed";
  }

  if (parseResult.namespace === "quote_rejected") {
    const p = parseResult.payload;
    const outcome = await sendServiceOrderEmailOnce({
      organizationId: row.organizationId,
      serviceOrderId: row.serviceOrderId,
      eventKey: row.eventKey,
      dispatch: () =>
        dispatchOrcamentoRecusadoEmail({
          serviceOrderId: p.serviceOrderId,
          quoteId: p.quoteId,
          serviceOrderNumber: p.serviceOrderNumber,
          organizationId: p.organizationId,
          publicId: p.publicId,
          customerId: p.customerId,
          clientContactSnapshot: p.clientContactSnapshot ?? null,
          customerName: p.customerName,
          customerEmail: p.customerEmail ?? null,
          rejectionReason: p.rejectionReason ?? null,
        }),
    });
    return outcome !== "failed";
  }

  return false;
}

async function dispatchEmailForRow(
  row: OutboxRow,
  so: ServiceOrderEmailData,
  cust: CustomerEmailData,
): Promise<boolean> {
  const descriptor = getStatusEmailDescriptor(row.targetStatus);
  if (!descriptor) {
    log("warn", "service_order_email_no_descriptor", {
      targetStatus: row.targetStatus,
      outboxId: row.id,
    });
    return true;
  }

  const brand = await getLabEmailBrand(so.organizationId);

  const outcome = await sendServiceOrderEmailOnce({
    organizationId: so.organizationId,
    serviceOrderId: so.id,
    eventKey: row.eventKey ?? `status_email:${row.targetStatus}`,
    dispatch: () =>
      sendServiceOrderCustomerEmail({
        serviceOrder: {
          id: so.id,
          publicId: so.publicId,
          organizationId: so.organizationId,
          customerId: so.customerId,
          serviceOrderNumber: so.serviceOrderNumber,
          clientContactSnapshot: so.clientContactSnapshot,
        },
        customer: {
          id: cust.id,
          name: cust.name,
          email: cust.email,
        },
        brand,
        subject: (locale) =>
          serviceOrderStatusEmailSubject(
            locale,
            descriptor.status,
            so.serviceOrderNumber,
          ),
        renderEmail: (ctx) =>
          ServiceOrderStatusEmail({
            locale: ctx.locale,
            status: descriptor.status,
            brand: ctx.brand,
            serviceOrderNumber: so.serviceOrderNumber,
            customerName: cust.name,
          }),
      }),
  });

  return outcome !== "failed";
}

export async function drainServiceOrderEmailOutbox(options?: {
  batchSize?: number;
  maxAttempts?: number;
}): Promise<DrainServiceOrderEmailsResult> {
  const batchSize = options?.batchSize ?? DEFAULT_BATCH_SIZE;
  const maxAttempts = options?.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;

  const result: DrainServiceOrderEmailsResult = {
    processed: 0,
    sent: 0,
    skipped: 0,
    released: 0,
    errors: 0,
  };

  try {
    const pendingRows = await systemDb
      .select({
        id: serviceOrderEmailOutbox.id,
        organizationId: serviceOrderEmailOutbox.organizationId,
        serviceOrderId: serviceOrderEmailOutbox.serviceOrderId,
        targetStatus: serviceOrderEmailOutbox.targetStatus,
        eventKey: serviceOrderEmailOutbox.eventKey,
        payload: serviceOrderEmailOutbox.payload,
        attempts: serviceOrderEmailOutbox.attempts,
      })
      .from(serviceOrderEmailOutbox)
      .where(
        and(
          isNull(serviceOrderEmailOutbox.processedAt),
          lt(serviceOrderEmailOutbox.attempts, maxAttempts),
          sql`(${serviceOrderEmailOutbox.claimedAt} IS NULL OR ${serviceOrderEmailOutbox.claimedAt} < now() - (${CLAIM_LEASE_SECONDS}::int * interval '1 second'))`,
        ),
      )
      .orderBy(asc(serviceOrderEmailOutbox.createdAt))
      .limit(batchSize);

    for (const row of pendingRows) {
      try {
        const claimed = await claimOutboxRow(row.organizationId, row.id);
        if (!claimed) {
          result.skipped++;
          continue;
        }

        result.processed++;

        const eventKey = row.eventKey;
        if (
          typeof eventKey === "string" &&
          row.payload !== undefined &&
          (eventKey === "nova_os" ||
            eventKey.startsWith("orcamento_sent:") ||
            eventKey.startsWith("quote_approved:") ||
            eventKey.startsWith("quote_rejected:"))
        ) {
          const bcdRow = { ...row, eventKey, payload: row.payload };
          let handled: boolean;
          try {
            handled = await dispatchBcdEmailForRow(bcdRow);
          } catch (bcdError) {
            reportServerError(bcdError, {
              surface: "service-order-email-drain",
              tags: { step: "dispatch-bcd", outboxId: String(row.id) },
            });
            handled = false;
          }

          if (handled) {
            await markOutboxRowProcessed(row.organizationId, row.id, {
              redactCredentials: eventKey.startsWith("orcamento_sent:"),
            });
            result.sent++;
          } else {
            const releaseMsg =
              "B/C/D dispatch did not complete — released for retry";
            try {
              await releaseOutboxRow(
                row.organizationId,
                row.id,
                releaseMsg,
                isReleaseExhausting(row.attempts, maxAttempts),
              );
            } catch (releaseError) {
              reportServerError(releaseError, {
                surface: "service-order-email-drain",
                tags: { step: "release-bcd", outboxId: String(row.id) },
              });
            }
            result.released++;
          }
          continue;
        }

        const { soRow, custRows } = await withOrg(
          row.organizationId,
          SYSTEM_ACTOR,
          async ({ o, tx }) => {
            const loaded = await tx.execute(
              sql`SELECT id, public_id, organization_id, customer_id, service_order_number, client_contact_snapshot
              FROM service_order
              WHERE id = ${row.serviceOrderId} AND organization_id = ${row.organizationId}
              LIMIT 1`,
            );
            const [found] = executeRows(
              loaded,
              z.object({
                id: z.number(),
                public_id: z.string(),
                organization_id: z.string(),
                customer_id: z.number(),
                service_order_number: z.string(),
                client_contact_snapshot: z.unknown(),
              }),
            );
            const customers = found
              ? await o
                  .select({
                    id: customer.id,
                    name: customer.name,
                    email: customer.email,
                  })
                  .from(customer)
                  .where(eq(customer.id, found.customer_id))
                  .limit(1)
              : [];
            const order: ServiceOrderEmailData | undefined = found && {
              id: found.id,
              publicId: found.public_id,
              organizationId: found.organization_id,
              customerId: found.customer_id,
              serviceOrderNumber: found.service_order_number,
              clientContactSnapshot: toRecordOrNull(
                found.client_contact_snapshot,
              ),
            };
            return { soRow: order, custRows: customers };
          },
        );

        if (!soRow) {
          log("warn", "service_order_email_order_missing", {
            serviceOrderId: row.serviceOrderId,
            organizationId: row.organizationId,
            outboxId: row.id,
          });
          await markOutboxRowProcessed(row.organizationId, row.id, {
            redactCredentials: false,
          });
          result.skipped++;
          continue;
        }

        const custRow = custRows[0];
        if (!custRow) {
          log("warn", "service_order_email_customer_missing", {
            customerId: soRow.customerId,
            outboxId: row.id,
          });
          await markOutboxRowProcessed(row.organizationId, row.id, {
            redactCredentials: false,
          });
          result.skipped++;
          continue;
        }

        let sent: boolean;
        try {
          sent = await dispatchEmailForRow(row, soRow, custRow);
        } catch (sendError) {
          sent = false;
          reportServerError(sendError, {
            surface: "service-order-email-drain",
            tags: { step: "dispatch", outboxId: String(row.id) },
          });
        }

        if (sent) {
          await markOutboxRowProcessed(row.organizationId, row.id, {
            redactCredentials: false,
          });
          result.sent++;
        } else {
          const releaseMsg = "Send did not complete — released for retry";
          await releaseOutboxRow(
            row.organizationId,
            row.id,
            releaseMsg,
            isReleaseExhausting(row.attempts, maxAttempts),
          );
          result.released++;
        }
      } catch (rowError) {
        reportServerError(rowError, {
          surface: "service-order-email-drain",
          tags: { step: "process-row" },
        });
        result.errors++;
      }
    }
  } catch (outerError) {
    reportServerError(outerError, {
      surface: "service-order-email-drain",
      tags: { step: "fetch-pending" },
    });
    result.errors++;
  }

  console.log(
    `[ServiceOrderEmailDrain] Batch complete: ${JSON.stringify(result)}`,
  );

  return result;
}
