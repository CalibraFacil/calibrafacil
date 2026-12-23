import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  customer,
  emailSuppression,
  serviceOrder,
  serviceOrderEmailLog,
  serviceOrderEmailOutbox,
} from "@calibra-facil/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { resolveServiceOrderRecipient } from "@calibra-facil/notifications";
import type { buildUnitScopeCondition } from "../../lib/units";

type ServiceOrderCommunicationStatus =
  | "sent"
  | "queued"
  | "retrying"
  | "failed"
  | "skipped";

export type ServiceOrderCommunicationEntry = {
  eventKey: string;
  channel: "email";
  status: ServiceOrderCommunicationStatus;
  recipientEmail: string | null;
  recipientSuppressed: boolean;
  sentAt: string | null;
  queuedAt: string | null;
  attempts: number;
  lastError: string | null;
};

type LogRow = {
  eventKey: string;
  recipientEmail: string | null;
  sentAt: Date;
};

type OutboxRow = {
  eventKey: string;
  createdAt: Date;
  processedAt: Date | null;
  deadLetterAt: Date | null;
  attempts: number;
  lastError: string | null;
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function buildServiceOrderCommunicationEntries(input: {
  logRows: LogRow[];
  outboxRows: OutboxRow[];
  fallbackRecipient: string | null;
  suppressedEmails: ReadonlySet<string>;
}): ServiceOrderCommunicationEntry[] {
  const { logRows, outboxRows, fallbackRecipient, suppressedEmails } = input;

  const logByKey = new Map(logRows.map((row) => [row.eventKey, row]));
  const entries: ServiceOrderCommunicationEntry[] = [];

  const withSuppression = (
    entry: Omit<ServiceOrderCommunicationEntry, "recipientSuppressed">,
  ): ServiceOrderCommunicationEntry => ({
    ...entry,
    recipientSuppressed: entry.recipientEmail
      ? suppressedEmails.has(normalizeEmail(entry.recipientEmail))
      : false,
  });

  for (const outbox of outboxRows) {
    const log = logByKey.get(outbox.eventKey);
    if (log) {
      logByKey.delete(outbox.eventKey);
      entries.push(
        withSuppression({
          eventKey: outbox.eventKey,
          channel: "email",
          status: "sent",
          recipientEmail: log.recipientEmail ?? fallbackRecipient,
          sentAt: log.sentAt.toISOString(),
          queuedAt: outbox.createdAt.toISOString(),
          attempts: outbox.attempts,
          lastError: outbox.lastError,
        }),
      );
      continue;
    }

    const status: ServiceOrderCommunicationStatus = outbox.deadLetterAt
      ? "failed"
      : outbox.processedAt
        ? "skipped"
        : outbox.attempts > 0
          ? "retrying"
          : "queued";

    entries.push(
      withSuppression({
        eventKey: outbox.eventKey,
        channel: "email",
        status,
        recipientEmail: status === "skipped" ? null : fallbackRecipient,
        sentAt: null,
        queuedAt: outbox.createdAt.toISOString(),
        attempts: outbox.attempts,
        lastError: outbox.lastError,
      }),
    );
  }

  for (const log of logByKey.values()) {
    entries.push(
      withSuppression({
        eventKey: log.eventKey,
        channel: "email",
        status: "sent",
        recipientEmail: log.recipientEmail ?? fallbackRecipient,
        sentAt: log.sentAt.toISOString(),
        queuedAt: null,
        attempts: 0,
        lastError: null,
      }),
    );
  }

  return entries.toSorted((a, b) => {
    const aTime = a.sentAt ?? a.queuedAt ?? "";
    const bTime = b.sentAt ?? b.queuedAt ?? "";
    return bTime.localeCompare(aTime);
  });
}

export async function listServiceOrderCommunications(
  o: OrgDb,
  id: number,
  organizationId: string,
  unitCondition?: ReturnType<typeof buildUnitScopeCondition>,
): Promise<{ data: ServiceOrderCommunicationEntry[] } | undefined> {
  const [order] = await o
    .select({
      id: serviceOrder.id,
      publicId: serviceOrder.publicId,
      customerId: serviceOrder.customerId,
      serviceOrderNumber: serviceOrder.serviceOrderNumber,
      clientContactSnapshot: serviceOrder.clientContactSnapshot,
      customerEmail: customer.email,
    })
    .from(serviceOrder)
    .innerJoin(customer, eq(customer.id, serviceOrder.customerId))
    .where(
      and(
        eq(serviceOrder.id, id),
        eq(serviceOrder.organizationId, organizationId),
        unitCondition,
      ),
    )
    .limit(1);

  if (!order) return undefined;

  const fallbackRecipient =
    resolveServiceOrderRecipient(
      {
        id: order.id,
        publicId: order.publicId,
        organizationId,
        customerId: order.customerId,
        serviceOrderNumber: order.serviceOrderNumber,
        clientContactSnapshot: order.clientContactSnapshot,
      },
      { id: order.customerId, name: "", email: order.customerEmail },
    ) ?? null;

  const [logRows, outboxRows] = await Promise.all([
    o
      .select({
        eventKey: serviceOrderEmailLog.eventKey,
        recipientEmail: serviceOrderEmailLog.recipientEmail,
        sentAt: serviceOrderEmailLog.sentAt,
      })
      .from(serviceOrderEmailLog)
      .where(eq(serviceOrderEmailLog.serviceOrderId, id)),
    o
      .select({
        eventKey: serviceOrderEmailOutbox.eventKey,
        createdAt: serviceOrderEmailOutbox.createdAt,
        processedAt: serviceOrderEmailOutbox.processedAt,
        deadLetterAt: serviceOrderEmailOutbox.deadLetterAt,
        attempts: serviceOrderEmailOutbox.attempts,
        lastError: serviceOrderEmailOutbox.lastError,
      })
      .from(serviceOrderEmailOutbox)
      .where(eq(serviceOrderEmailOutbox.serviceOrderId, id)),
  ]);

  const involvedEmails = [
    ...new Set(
      [...logRows.map((row) => row.recipientEmail), fallbackRecipient]
        .filter((email): email is string => Boolean(email))
        .map(normalizeEmail),
    ),
  ];
  const suppressedRows = involvedEmails.length
    ? await o
        .select({ email: emailSuppression.email })
        .from(emailSuppression)
        .where(
          and(
            inArray(emailSuppression.email, involvedEmails),
            inArray(emailSuppression.reason, ["hard_bounce", "complaint"]),
          ),
        )
    : [];
  const suppressedEmails = new Set(
    suppressedRows.map((row) => normalizeEmail(row.email)),
  );

  return {
    data: buildServiceOrderCommunicationEntries({
      logRows,
      outboxRows,
      fallbackRecipient,
      suppressedEmails,
    }),
  };
}
