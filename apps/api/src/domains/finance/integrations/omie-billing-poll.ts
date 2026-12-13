import {
  billingDocument,
  integrationConnection,
  integrationObjectLink,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import {
  normalizeOmieConnectionConfig,
  type IntegrationSyncCursor,
  type RemoteStatusPollResult,
} from "@calibra-facil/shared";
import { toRecord } from "@calibra-facil/shared/record";
import {
  BILLING_DOCUMENT_MACHINE,
  RECEIVABLE_INSTALLMENT_MACHINE,
} from "@calibra-facil/schemas/machines";
import { and, asc, eq } from "drizzle-orm";
import { orgDb } from "../../../lib/org-db";
import { recomputeCertificateReleasesForBillingDocument } from "../certificate-release-reconciliation";
import {
  getIntegrationCursor,
  upsertIntegrationCursor,
} from "./conta-azul-schedule-state";
import type { IntegrationsEnv } from "./integrations-env";
import { OMIE_REMOTE_TYPES } from "./omie-adapter";
import {
  isOmieApiError,
  isOmieRunStoppingError,
  readOmieId,
  type OmieClient,
} from "./omie-client";
import {
  createOmieClientForRecord,
  markOmieActionRequired,
  requireLabOmieIntegration,
} from "./omie-connection";
import {
  mapOmieDocumentTypeToPaymentMethod,
  mapOmieReceivableStatus,
  matchOmieReceivable,
  omieAmountToCents,
  parseOmieDate,
  toOmieDate,
} from "./omie-mappers";
import { writeIntegrationEvent } from "./records";
import {
  getDocumentStatusAfterInstallmentUpdate,
  upsertRemotePaymentReceipt,
} from "./remote-installment-sync";
import { upsertLink } from "./sync-state";

const OMIE_RECEIVABLES_CURSOR_TYPE = "omie_receivables";
const OMIE_PAYMENT_POLL_INTERVAL_MS = 30 * 60 * 1000;
const FIRST_POLL_LOOKBACK_DAYS = 30;
const DRIFT_CHECKS_PER_POLL = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

export const OMIE_POLL_EVENTS = {
  completed: "integration.omie.payment_poll.completed",
  failed: "integration.omie.payment_poll.failed",
} as const;

/** The billing document a matched Omie receivable belongs to. */
async function resolveDocumentId(params: {
  organizationId: string;
  integrationId: string;
  match: NonNullable<ReturnType<typeof matchOmieReceivable>>;
}) {
  if (params.match.kind === "receivable_code") return params.match.documentId;

  const serviceOrderId = params.match.serviceOrderId;
  const [link] = await orgDb(params.organizationId).transaction((o) =>
    o
      .select({ localEntityId: integrationObjectLink.localEntityId })
      .from(integrationObjectLink)
      .where(
        and(
          eq(integrationObjectLink.integrationId, params.integrationId),
          eq(integrationObjectLink.organizationId, params.organizationId),
          eq(integrationObjectLink.target, "billing_document"),
          eq(
            integrationObjectLink.remoteEntityType,
            OMIE_REMOTE_TYPES.serviceOrder,
          ),
          eq(integrationObjectLink.remoteEntityId, serviceOrderId),
        ),
      )
      .limit(1),
  );
  const id = Number(link?.localEntityId.replace(/^billing_document:/, ""));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Applies one Omie receivable to our installment (status, paid date, receipt)
 * and the document (status its installments add up to), in one org-bound
 * transaction — the Conta Azul poll's rules (`sync_remote`, never a document
 * the lab voided).
 */
async function reconcileReceivable(params: {
  organizationId: string;
  recordedBy: string;
  documentId: number;
  installmentNumber: number;
  receivable: Record<string, unknown>;
  now: Date;
}) {
  const { receivable } = params;
  const remoteId = readOmieId(receivable, "codigo_lancamento_omie");
  return orgDb(params.organizationId).transaction(async (o) => {
    const [local] = await o
      .select({
        id: receivableInstallment.id,
        documentId: receivableInstallment.documentId,
        amountCents: receivableInstallment.amountCents,
        status: receivableInstallment.status,
        documentStatus: billingDocument.status,
      })
      .from(receivableInstallment)
      .innerJoin(
        billingDocument,
        eq(receivableInstallment.documentId, billingDocument.id),
      )
      .where(
        and(
          eq(billingDocument.id, params.documentId),
          eq(billingDocument.organizationId, params.organizationId),
          eq(receivableInstallment.installmentNumber, params.installmentNumber),
        ),
      )
      .limit(1);
    if (!local) return null;

    const mapped = mapOmieReceivableStatus(receivable.status_titulo);
    const dueDate = parseOmieDate(receivable.data_vencimento);
    const changedAt = parseOmieDate(toRecord(receivable.info).dAlt);
    const paid = mapped.installmentStatus === "PAID";
    const paymentMethod = mapOmieDocumentTypeToPaymentMethod(
      receivable.codigo_tipo_documento,
    );

    await o
      .update(receivableInstallment)
      .set({
        // `sync_remote` of RECEIVABLE_INSTALLMENT_MACHINE: the ERP's status.
        status:
          mapped.installmentStatus === local.status
            ? local.status
            : RECEIVABLE_INSTALLMENT_MACHINE.requireTransition(
                local.status,
                "sync_remote",
                mapped.installmentStatus,
              ),
        ...(dueDate ? { dueDate } : {}),
        paidAt: paid ? (changedAt ?? params.now) : null,
        paymentMethod: paid ? paymentMethod : null,
        paymentReference: remoteId ? `omie:${remoteId}` : null,
        updatedAt: new Date(),
      })
      .where(eq(receivableInstallment.id, local.id));

    if (paid && remoteId) {
      await upsertRemotePaymentReceipt(o, {
        organizationId: params.organizationId,
        recordedBy: params.recordedBy,
        installmentId: local.id,
        remoteInstallmentId: remoteId,
        receivedAt: changedAt ?? params.now,
        amountCents:
          omieAmountToCents(receivable.valor_documento) ?? local.amountCents,
        paymentMethod,
        reference: `omie:${remoteId}`,
        note: "Reconciliado automaticamente pelo Omie",
        auditAction: "receipt.reconciled.omie",
      });
    }

    const documentStatus = await getDocumentStatusAfterInstallmentUpdate(
      o,
      local.documentId,
    );
    if (
      BILLING_DOCUMENT_MACHINE.canTransition(
        local.documentStatus,
        "sync_remote",
      )
    ) {
      await o
        .update(billingDocument)
        .set({
          status:
            documentStatus === local.documentStatus
              ? documentStatus
              : BILLING_DOCUMENT_MACHINE.requireTransition(
                  local.documentStatus,
                  "sync_remote",
                  documentStatus,
                ),
          updatedAt: new Date(),
        })
        .where(eq(billingDocument.id, local.documentId));
    }

    return { local, mapped, remoteId };
  });
}

/**
 * Checks a few linked receivables Omie no longer knows (deleted there): their
 * link gets `metadata.drift = remote_missing`, which the shared drift queue
 * (Settings → Integrations → Divergências) lists.
 */
async function checkReceivableDrift(params: {
  client: OmieClient;
  integrationId: string;
  organizationId: string;
  now: Date;
}) {
  const lab = orgDb(params.organizationId);
  const staleBefore = new Date(params.now.getTime() - DAY_MS);
  const links = await lab.transaction((o) =>
    o
      .select()
      .from(integrationObjectLink)
      .where(
        and(
          eq(integrationObjectLink.integrationId, params.integrationId),
          eq(integrationObjectLink.organizationId, params.organizationId),
          eq(integrationObjectLink.target, "receivable_installment"),
          eq(
            integrationObjectLink.remoteEntityType,
            OMIE_REMOTE_TYPES.receivable,
          ),
        ),
      )
      .orderBy(asc(integrationObjectLink.lastSyncedAt))
      .limit(DRIFT_CHECKS_PER_POLL),
  );

  let missing = 0;
  for (const link of links) {
    if (link.lastSyncedAt && link.lastSyncedAt > staleBefore) continue;
    const metadata = toRecord(link.metadata);
    const code =
      typeof metadata.integrationCode === "string"
        ? metadata.integrationCode
        : null;
    if (!code) continue;

    let drift: Record<string, unknown> | null = null;
    try {
      await params.client.getReceivableByIntegrationCode(code);
    } catch (error) {
      if (!isOmieApiError(error) || error.kind !== "not_found") throw error;
      drift = {
        status: "remote_missing",
        checkedAt: params.now.toISOString(),
        reason: "Conta a receber não encontrada no Omie",
      };
      missing += 1;
    }
    const rest = Object.fromEntries(
      Object.entries(metadata).filter(([key]) => key !== "drift"),
    );
    await lab.transaction((o) =>
      upsertLink(
        {
          integrationId: params.integrationId,
          organizationId: params.organizationId,
          target: "receivable_installment",
          localEntityId: link.localEntityId,
          remoteEntityId: link.remoteEntityId,
          remoteDisplayId: link.remoteDisplayId,
          remoteEntityType: link.remoteEntityType,
          metadata: drift ? { ...rest, drift } : rest,
        },
        o,
      ),
    );
  }
  return { checked: links.length, missing };
}

/**
 * Reads the receivables Omie changed since the last poll and applies their
 * status to our installments and documents. Omie filters by day, so each poll
 * re-reads the last day; the reconciliation is idempotent.
 */
export async function pollOmieReceivables(params: {
  integrationId: string;
  organizationId: string;
  env: IntegrationsEnv;
  limit?: number;
  now?: Date;
  client?: OmieClient;
}): Promise<RemoteStatusPollResult> {
  const record = await requireLabOmieIntegration(
    params.organizationId,
    params.integrationId,
  );
  const config = normalizeOmieConnectionConfig(record.connection.config);
  if (!config.enabledTargets.paymentStatusPolling) {
    throw new Error("Consulta de recebimentos do Omie está desativada");
  }

  const now = params.now ?? new Date();
  const lab = orgDb(params.organizationId);
  const stored = await lab.transaction((o) =>
    getIntegrationCursor(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        cursorType: OMIE_RECEIVABLES_CURSOR_TYPE,
      },
      o,
    ),
  );
  const fallbackFrom = new Date(
    now.getTime() - FIRST_POLL_LOOKBACK_DAYS * DAY_MS,
  );
  const watermark =
    stored?.lastRemoteUpdatedAt ??
    (config.polling.receivablesLastPolledOn
      ? new Date(config.polling.receivablesLastPolledOn)
      : null);
  const from =
    watermark && !Number.isNaN(watermark.getTime()) ? watermark : fallbackFrom;
  const pendingPage =
    typeof stored?.nextPage === "number" && stored.nextPage > 0
      ? stored.nextPage
      : null;
  const requestedLimit = Math.max(1, Math.min(params.limit ?? 200, 500));
  const client =
    params.client ?? createOmieClientForRecord({ record, env: params.env });

  const items: Array<Record<string, unknown>> = [];
  let page = pendingPage ?? 1;
  let nextPage: number | null = null;
  try {
    while (items.length < requestedLimit) {
      const result = await client.listReceivables({
        page,
        pageSize: 100,
        changedFrom: toOmieDate(from),
        changedTo: toOmieDate(now),
      });
      items.push(...result.items);
      if (page >= result.totalPages || result.items.length === 0) break;
      page += 1;
      if (items.length >= requestedLimit) {
        nextPage = page;
        break;
      }
    }
  } catch (error) {
    if (isOmieApiError(error) && error.kind === "auth") {
      await lab.transaction((o) =>
        markOmieActionRequired(
          {
            integrationId: params.integrationId,
            organizationId: params.organizationId,
            message:
              "O Omie recusou a app key / app secret. Atualize as credenciais em Configurações → Integrações.",
          },
          o,
        ),
      );
    }
    throw error;
  }

  let updatedCount = 0;
  const warnings: string[] = [];
  for (const receivable of items) {
    const match = matchOmieReceivable(receivable);
    if (!match) continue; // a receivable that is not ours
    const label =
      typeof receivable.codigo_lancamento_integracao === "string" &&
      receivable.codigo_lancamento_integracao
        ? receivable.codigo_lancamento_integracao
        : String(receivable.codigo_lancamento_omie ?? "?");

    const documentId = await resolveDocumentId({
      organizationId: params.organizationId,
      integrationId: params.integrationId,
      match,
    });
    if (!documentId) {
      warnings.push(`Conta a receber ${label} sem documento CalibraFácil`);
      continue;
    }

    const reconciled = await reconcileReceivable({
      organizationId: params.organizationId,
      recordedBy: record.integration.createdBy,
      documentId,
      installmentNumber: match.installmentNumber,
      receivable,
      now,
    });
    if (!reconciled) {
      warnings.push(`Parcela local não encontrada para ${label}`);
      continue;
    }

    await recomputeCertificateReleasesForBillingDocument({
      organizationId: params.organizationId,
      billingDocumentId: documentId,
    });

    await lab.transaction((o) =>
      upsertLink(
        {
          integrationId: params.integrationId,
          organizationId: params.organizationId,
          target: "receivable_installment",
          localEntityId: `receivable_installment:${reconciled.local.id}`,
          remoteEntityId: reconciled.remoteId,
          remoteDisplayId: label,
          remoteEntityType: OMIE_REMOTE_TYPES.receivable,
          metadata: {
            provider: "omie",
            resource: "financas/contareceber",
            source: "payment_poll",
            billingDocumentExternalId: `billing_document:${documentId}`,
            installmentNumber: match.installmentNumber,
            statusTitulo: receivable.status_titulo ?? null,
            ...(typeof receivable.codigo_lancamento_integracao === "string"
              ? { integrationCode: receivable.codigo_lancamento_integracao }
              : {}),
          },
        },
        o,
      ),
    );

    if (reconciled.mapped.requiresReview) {
      warnings.push(
        `Conta a receber ${label} (${String(receivable.status_titulo ?? "?")}) requer revisão manual`,
      );
    }
    updatedCount += 1;
  }

  let drift = { checked: 0, missing: 0 };
  try {
    drift = await checkReceivableDrift({
      client,
      integrationId: params.integrationId,
      organizationId: params.organizationId,
      now,
    });
  } catch (error) {
    if (isOmieRunStoppingError(error)) throw error;
    warnings.push(
      `Verificação de divergências do Omie falhou: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (drift.missing > 0) {
    warnings.push(
      `${drift.missing} conta(s) a receber não existem mais no Omie (veja Divergências)`,
    );
  }

  // The watermark moves to the day this poll started only once every page of
  // the window was read; a cut window resumes from its next page.
  const completed = nextPage === null;
  const nextWatermark = completed ? now : from;
  const cursor: IntegrationSyncCursor = {
    cursorType: OMIE_RECEIVABLES_CURSOR_TYPE,
    lastRemoteUpdatedAt: nextWatermark.toISOString(),
    lastSuccessfulPollAt: now.toISOString(),
    nextPage,
    state: {
      processedCount: items.length,
      updatedCount,
      requestedLimit,
      driftChecked: drift.checked,
      driftMissing: drift.missing,
    },
  };
  const nextConfig = normalizeOmieConnectionConfig({
    ...config,
    polling: {
      receivablesLastPolledOn: completed
        ? now.toISOString()
        : config.polling.receivablesLastPolledOn,
    },
  });

  await lab.transaction(async (o) => {
    await o
      .update(integrationConnection)
      .set({ config: nextConfig, updatedAt: new Date() })
      .where(eq(integrationConnection.id, record.connection.id));
    await upsertIntegrationCursor(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        cursor,
      },
      o,
    );
    await writeIntegrationEvent(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        level: warnings.length > 0 ? "warning" : "info",
        event: OMIE_POLL_EVENTS.completed,
        message: "Consulta de recebimentos do Omie concluída",
        details: {
          provider: "omie",
          processedCount: items.length,
          updatedCount,
          warnings,
        },
      },
      o,
    );
  });

  return { processedCount: items.length, updatedCount, cursor, warnings };
}

/** Whether the scheduled receivables poll of a connection is due. */
export async function isOmiePaymentPollDue(params: {
  integrationId: string;
  organizationId: string;
  now: Date;
}) {
  const cursor = await orgDb(params.organizationId).transaction((o) =>
    getIntegrationCursor(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        cursorType: OMIE_RECEIVABLES_CURSOR_TYPE,
      },
      o,
    ),
  );
  const last = cursor?.lastSuccessfulPollAt ?? null;
  return (
    !last ||
    last.getTime() + OMIE_PAYMENT_POLL_INTERVAL_MS <= params.now.getTime()
  );
}
