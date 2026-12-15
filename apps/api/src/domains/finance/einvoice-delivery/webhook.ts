import { timingSafeEqual } from "node:crypto";
import { systemDb } from "@calibra-facil/db";
import {
  einvoiceConnection,
  einvoiceTransmission,
} from "@calibra-facil/db/schema";
import { readStorecoveWebhook } from "@calibra-facil/einvoice-delivery";
import { POLLED_EINVOICE_TRANSMISSION_STATUSES } from "@calibra-facil/shared/einvoice-delivery";
import { and, eq, inArray } from "drizzle-orm";
import { orgDb } from "../../../lib/org-db";
import { reportServerError } from "../../../lib/observability";
import type { IntegrationsEnv } from "../integrations/integrations-env";
import { hashWebhookToken } from "./connections";
import { applyRemoteStatus, refreshTransmission } from "./transmissions";

function tokenMatches(expectedHash: string, token: string): boolean {
  const received = Buffer.from(hashWebhookToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

export function isWebhookAddress(publicId: string, token: string): boolean {
  return /^[0-9a-f-]{36}$/i.test(publicId) && /^[0-9a-f]{48}$/i.test(token);
}

export async function receiveWebhook(input: {
  publicId: string;
  token: string;
  body: string;
  env: Pick<IntegrationsEnv, "INTEGRATIONS_MASTER_KEY">;
}): Promise<boolean> {
  const [connection] = await systemDb
    .select({
      id: einvoiceConnection.id,
      organizationId: einvoiceConnection.organizationId,
      provider: einvoiceConnection.provider,
      webhookTokenHash: einvoiceConnection.webhookTokenHash,
    })
    .from(einvoiceConnection)
    .where(eq(einvoiceConnection.publicId, input.publicId))
    .limit(1);
  if (
    !connection?.webhookTokenHash ||
    !tokenMatches(connection.webhookTokenHash, input.token)
  ) {
    return false;
  }
  const hint =
    connection.provider === "storecove"
      ? readStorecoveWebhook(input.body)
      : null;
  if (hint?.reference && hint.status.status) {
    const { reference, status } = hint;
    await orgDb(connection.organizationId).transaction(async (o) => {
      const [row] = await o
        .select()
        .from(einvoiceTransmission)
        .where(
          and(
            eq(einvoiceTransmission.connectionId, connection.id),
            eq(einvoiceTransmission.providerReference, reference),
          ),
        )
        .limit(1);
      if (row) await applyRemoteStatus(o, row, status, new Date());
    });
    return true;
  }
  const rows = await orgDb(connection.organizationId).transaction((o) =>
    o
      .select()
      .from(einvoiceTransmission)
      .where(
        and(
          eq(einvoiceTransmission.connectionId, connection.id),
          inArray(einvoiceTransmission.status, [
            ...POLLED_EINVOICE_TRANSMISSION_STATUSES,
          ]),
          ...(hint?.reference
            ? [eq(einvoiceTransmission.providerReference, hint.reference)]
            : []),
        ),
      )
      .limit(10),
  );
  for (const row of rows) {
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      await refreshTransmission(connection.organizationId, row, input.env);
    } catch (error) {
      reportServerError(error, {
        surface: "einvoice-delivery-webhook",
        tags: { provider: connection.provider },
      });
    }
  }
  return true;
}
