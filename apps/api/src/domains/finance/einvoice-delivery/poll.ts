import { systemDb } from "@calibra-facil/db";
import {
  einvoiceConnection,
  einvoiceTransmission,
} from "@calibra-facil/db/schema";
import { pollLifecycle } from "@calibra-facil/einvoice-delivery";
import {
  POLLED_EINVOICE_TRANSMISSION_STATUSES,
  type EInvoiceTransmissionStatus,
} from "@calibra-facil/shared/einvoice-delivery";
import { and, eq, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import { orgDb } from "../../../lib/org-db";
import { reportServerError } from "../../../lib/observability";
import type { IntegrationsEnv } from "../integrations/integrations-env";
import { resolveDeliveryContext } from "./accounting-auth";
import { deliveryContext, type DeliveryEnv } from "./connections";
import {
  applyRemoteStatus,
  attemptTransmission,
  refreshTransmission,
} from "./transmissions";

const BATCH = 50;

type Env = IntegrationsEnv & DeliveryEnv;

async function retryDue(env: Env, now: Date) {
  const due = await systemDb
    .select({
      id: einvoiceTransmission.id,
      organizationId: einvoiceTransmission.organizationId,
    })
    .from(einvoiceTransmission)
    .where(
      and(
        eq(einvoiceTransmission.status, "QUEUED"),
        or(
          isNull(einvoiceTransmission.nextAttemptAt),
          lte(einvoiceTransmission.nextAttemptAt, now),
        ),
      ),
    )
    .orderBy(einvoiceTransmission.id)
    .limit(BATCH);
  let failures = 0;
  for (const row of due) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await attemptTransmission(row.organizationId, row.id, env, now);
    } catch (error) {
      failures += 1;
      reportServerError(error, {
        surface: "einvoice-delivery-retry",
        tags: { organizationId: row.organizationId },
      });
    }
  }
  return { attempted: due.length, failures };
}

async function pollDue(env: Env, now: Date) {
  const due = await systemDb
    .select()
    .from(einvoiceTransmission)
    .where(
      and(
        inArray(einvoiceTransmission.status, [
          ...POLLED_EINVOICE_TRANSMISSION_STATUSES,
        ]),
        lte(einvoiceTransmission.nextPollAt, now),
      ),
    )
    .orderBy(einvoiceTransmission.nextPollAt)
    .limit(BATCH * 2);
  let failures = 0;
  for (const row of due) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await refreshTransmission(row.organizationId, row, env, now);
    } catch (error) {
      failures += 1;
      reportServerError(error, {
        surface: "einvoice-delivery-poll",
        tags: { organizationId: row.organizationId, provider: row.provider },
      });
    }
  }
  return { polled: due.length, failures };
}

const LIFECYCLE_OPEN: EInvoiceTransmissionStatus[] = [
  "SUBMITTED",
  "DELIVERED",
  "IN_REVIEW",
  "ACCEPTED",
];

async function pollFrenchLifecycles(env: Env, now: Date) {
  const connections = await systemDb
    .select()
    .from(einvoiceConnection)
    .where(
      and(
        eq(einvoiceConnection.channel, "fr_platform"),
        eq(einvoiceConnection.status, "ACTIVE"),
      ),
    );
  let events = 0;
  let failures = 0;
  for (const connection of connections) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const page = await pollLifecycle(
        deliveryContext(connection, env),
        connection.pollCursor,
      );
      if (!page) continue;
      // oxlint-disable-next-line eslint/no-await-in-loop
      await orgDb(connection.organizationId).transaction(async (o) => {
        for (const event of page.events) {
          if (!event.status) continue;
          // oxlint-disable-next-line eslint/no-await-in-loop
          const [row] = await o
            .select()
            .from(einvoiceTransmission)
            .where(
              and(
                eq(einvoiceTransmission.connectionId, connection.id),
                eq(einvoiceTransmission.documentNumber, event.documentNumber),
                inArray(einvoiceTransmission.status, LIFECYCLE_OPEN),
              ),
            )
            .limit(1);
          if (!row) continue;
          events += 1;
          // oxlint-disable-next-line eslint/no-await-in-loop
          await applyRemoteStatus(
            o,
            row,
            {
              status: event.status,
              providerStatus: event.providerStatus,
              providerStatusCode: event.statusCode,
              reason: event.reason,
              at: event.at,
            },
            now,
          );
        }
        await o
          .update(einvoiceConnection)
          .set({ pollCursor: page.cursor, lastPolledAt: now })
          .where(eq(einvoiceConnection.id, connection.id));
      });
    } catch (error) {
      failures += 1;
      reportServerError(error, {
        surface: "einvoice-delivery-lifecycle",
        tags: { organizationId: connection.organizationId },
      });
    }
  }
  return { connections: connections.length, events, failures };
}

const KEEP_ALIVE_MS = 3 * 24 * 60 * 60_000;

async function keepAuthorizationsAlive(env: Env, now: Date) {
  const expiring = await systemDb
    .select()
    .from(einvoiceConnection)
    .where(
      and(
        eq(einvoiceConnection.status, "ACTIVE"),
        isNotNull(einvoiceConnection.authorizationExpiresAt),
        lte(
          einvoiceConnection.authorizationExpiresAt,
          new Date(now.getTime() + KEEP_ALIVE_MS),
        ),
      ),
    )
    .limit(BATCH);
  let failures = 0;
  for (const connection of expiring) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await resolveDeliveryContext(connection, env, now);
    } catch (error) {
      failures += 1;
      reportServerError(error, {
        surface: "einvoice-delivery-keep-alive",
        tags: { provider: connection.provider },
      });
    }
  }
  return { connections: expiring.length, failures };
}

export async function processScheduledEInvoiceDelivery(params: {
  env: Env;
  now?: Date;
}) {
  const now = params.now ?? new Date();
  const retries = await retryDue(params.env, now);
  const polls = await pollDue(params.env, now);
  const lifecycles = await pollFrenchLifecycles(params.env, now);
  const authorizations = await keepAuthorizationsAlive(params.env, now);
  return { retries, polls, lifecycles, authorizations };
}
