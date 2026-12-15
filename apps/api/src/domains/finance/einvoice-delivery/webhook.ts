import { timingSafeEqual } from "node:crypto";
import { systemDb } from "@calibra-facil/db";
import {
  einvoiceConnection,
  einvoiceTransmission,
} from "@calibra-facil/db/schema";
import {
  readFattureInCloudWebhook,
  readHoldedCredential,
  readHoldedWebhook,
  verifyFattureInCloudToken,
  verifyHoldedSignature,
  quickbooksPaymentTargets,
  readQuickBooksWebhook,
  readStorecoveWebhook,
  readXeroWebhook,
  verifyIntuitSignature,
  verifyXeroSignature,
} from "@calibra-facil/einvoice-delivery";
import {
  POLLED_EINVOICE_TRANSMISSION_STATUSES,
  type OAuthEInvoiceDeliveryProvider,
} from "@calibra-facil/shared/einvoice-delivery";
import { and, eq, inArray } from "drizzle-orm";
import { orgDb } from "../../../lib/org-db";
import { reportServerError } from "../../../lib/observability";
import type { IntegrationsEnv } from "../integrations/integrations-env";
import { decryptIntegrationSecret } from "../integrations/credentials";
import {
  fattureInCloudWebhookUrl,
  resolveDeliveryContext,
  webhookSecret,
} from "./accounting-auth";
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

function holdedSignatureValid(
  connection: { encryptedSecret: string | null; secretIv: string | null },
  body: string,
  signature: string | null | undefined,
  env: IntegrationsEnv,
): boolean {
  if (!connection.encryptedSecret || !connection.secretIv) return false;
  const credential = readHoldedCredential(
    decryptIntegrationSecret(
      connection.encryptedSecret,
      connection.secretIv,
      env,
    ),
  );
  if (!credential.webhookSecret) return true;
  return verifyHoldedSignature(credential.webhookSecret, body, signature);
}

export async function receiveWebhook(input: {
  publicId: string;
  token: string;
  body: string;
  signature?: string | null;
  env: IntegrationsEnv;
}): Promise<boolean> {
  const [connection] = await systemDb
    .select({
      id: einvoiceConnection.id,
      organizationId: einvoiceConnection.organizationId,
      provider: einvoiceConnection.provider,
      webhookTokenHash: einvoiceConnection.webhookTokenHash,
      encryptedSecret: einvoiceConnection.encryptedSecret,
      secretIv: einvoiceConnection.secretIv,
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
  if (
    connection.provider === "holded" &&
    !holdedSignatureValid(connection, input.body, input.signature, input.env)
  ) {
    return false;
  }
  const holdedReference =
    connection.provider === "holded" ? readHoldedWebhook(input.body) : null;
  const hint =
    connection.provider === "storecove"
      ? readStorecoveWebhook(input.body)
      : null;
  const hinted = hint?.reference ?? holdedReference;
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
          ...(hinted
            ? [eq(einvoiceTransmission.providerReference, hinted)]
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

export type AccountingWebhookResult = "invalid" | "accepted";

async function quickbooksPaymentDocuments(
  connection: typeof einvoiceConnection.$inferSelect,
  paymentId: string,
  env: IntegrationsEnv,
): Promise<string[]> {
  const context = await resolveDeliveryContext(connection, env);
  const config = context.config;
  if (config.provider !== "quickbooks_online") return [];
  return quickbooksPaymentTargets({ ...context, config }, paymentId);
}

export async function receiveAccountingWebhook(input: {
  provider: OAuthEInvoiceDeliveryProvider;
  body: string;
  signature: string | null | undefined;
  env: IntegrationsEnv;
  now?: Date;
}): Promise<AccountingWebhookResult> {
  const secret = webhookSecret(input.provider, input.env);
  const valid =
    secret !== null &&
    (input.provider === "quickbooks_online"
      ? verifyIntuitSignature(secret, input.body, input.signature)
      : verifyXeroSignature(secret, input.body, input.signature));
  if (!valid) return "invalid";
  const changes =
    input.provider === "quickbooks_online"
      ? readQuickBooksWebhook(input.body)
      : readXeroWebhook(input.body);
  if (changes.length === 0) return "accepted";
  const accounts = [...new Set(changes.map((change) => change.account))];
  const connections = await systemDb
    .select()
    .from(einvoiceConnection)
    .where(
      and(
        eq(einvoiceConnection.provider, input.provider),
        inArray(einvoiceConnection.remoteAccountId, accounts),
        eq(einvoiceConnection.status, "ACTIVE"),
      ),
    );
  const now = input.now ?? new Date();
  for (const connection of connections) {
    const own = changes.filter(
      (change) => change.account === connection.remoteAccountId,
    );
    const references = new Set(
      own.filter((change) => change.entity !== "payment").map((c) => c.id),
    );
    for (const payment of own.filter((change) => change.entity === "payment")) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop
        const settled = await quickbooksPaymentDocuments(
          connection,
          payment.id,
          input.env,
        );
        for (const id of settled) references.add(id);
      } catch (error) {
        reportServerError(error, {
          surface: "accounting-webhook-payment",
          tags: { provider: input.provider },
        });
      }
    }
    if (references.size === 0) continue;
    // oxlint-disable-next-line eslint/no-await-in-loop
    await orgDb(connection.organizationId).transaction((o) =>
      o
        .update(einvoiceTransmission)
        .set({ nextPollAt: now })
        .where(
          and(
            eq(einvoiceTransmission.connectionId, connection.id),
            inArray(einvoiceTransmission.providerReference, [...references]),
            inArray(einvoiceTransmission.status, [
              ...POLLED_EINVOICE_TRANSMISSION_STATUSES,
            ]),
          ),
        ),
    );
  }
  return "accepted";
}

export function fattureInCloudChallengeAllowed(
  authorization: string | null | undefined,
  env: IntegrationsEnv,
  now: Date = new Date(),
): boolean {
  return (
    verifyFattureInCloudToken(
      authorization,
      fattureInCloudWebhookUrl(env),
      now,
    ) !== null
  );
}

export async function receiveFattureInCloudWebhook(input: {
  authorization: string | null | undefined;
  type: string | null | undefined;
  subject: string | null | undefined;
  body: string;
  env: IntegrationsEnv;
  now?: Date;
}): Promise<AccountingWebhookResult> {
  const now = input.now ?? new Date();
  const claims = verifyFattureInCloudToken(
    input.authorization,
    fattureInCloudWebhookUrl(input.env),
    now,
  );
  if (!claims) return "invalid";
  const notice = readFattureInCloudWebhook(input);
  if (!notice) return "accepted";
  if (claims.subject && claims.subject !== `company:${notice.companyId}`) {
    return "invalid";
  }
  if (notice.ids.length === 0) return "accepted";
  const connections = await systemDb
    .select({
      id: einvoiceConnection.id,
      organizationId: einvoiceConnection.organizationId,
    })
    .from(einvoiceConnection)
    .where(
      and(
        eq(einvoiceConnection.provider, "fatture_in_cloud"),
        eq(einvoiceConnection.remoteAccountId, notice.companyId),
        eq(einvoiceConnection.status, "ACTIVE"),
      ),
    );
  for (const connection of connections) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    await orgDb(connection.organizationId).transaction((o) =>
      o
        .update(einvoiceTransmission)
        .set({ nextPollAt: now })
        .where(
          and(
            eq(einvoiceTransmission.connectionId, connection.id),
            inArray(einvoiceTransmission.providerReference, notice.ids),
            inArray(einvoiceTransmission.status, [
              ...POLLED_EINVOICE_TRANSMISSION_STATUSES,
            ]),
          ),
        ),
    );
  }
  return "accepted";
}
