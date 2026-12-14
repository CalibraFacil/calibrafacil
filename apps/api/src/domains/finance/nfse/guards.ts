import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingDocument,
  financialAuditLog,
  integrationConnection,
  nfseDocument,
  nfseFiscalProfile,
  organizationIntegration,
  organizationUnit,
} from "@calibra-facil/db/schema";
import { dpsIdOf } from "@calibra-facil/nfse";
import type { FinancialErpConnectionConfig } from "@calibra-facil/shared";
import { normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { and, eq, inArray, like, max, ne } from "drizzle-orm";
import { conflict } from "../../../lib/domain-errors";
import type { OrgContext } from "../../../lib/org-context";
import { loadNfseEmitter } from "./fiscal-settings";

export async function lockBillingDocument(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  id: number,
) {
  const [row] = await o
    .select({
      id: billingDocument.id,
      status: billingDocument.status,
      currency: billingDocument.currency,
    })
    .from(billingDocument)
    .where(
      and(
        eq(billingDocument.id, id),
        eq(billingDocument.organizationId, organizationId),
      ),
    )
    .limit(1)
    .for("update");
  return row ?? null;
}

const ERP_NAMES = { conta_azul: "Conta Azul", omie: "Omie" } as const;

export function erpIssuesServiceInvoices(
  config: FinancialErpConnectionConfig,
): keyof typeof ERP_NAMES | null {
  if ("billingMode" in config) {
    return config.billingMode === "service_order" ? "omie" : null;
  }
  if ("exportMode" in config) {
    return config.exportMode === "receivable_event" ? null : "conta_azul";
  }
  return null;
}

export async function loadErpIssuingNotes(
  o: Pick<OrgDb, "select">,
  organizationId: string,
): Promise<string | null> {
  const rows = await o
    .select({ config: integrationConnection.config })
    .from(organizationIntegration)
    .innerJoin(
      integrationConnection,
      and(
        eq(integrationConnection.integrationId, organizationIntegration.id),
        eq(integrationConnection.organizationId, organizationId),
      ),
    )
    .where(
      and(
        eq(organizationIntegration.organizationId, organizationId),
        eq(organizationIntegration.status, "ACTIVE"),
      ),
    );
  for (const row of rows) {
    const erp = erpIssuesServiceInvoices(row.config);
    if (erp) return ERP_NAMES[erp];
  }
  return null;
}

export function erpIssuesNotesMessage(erp: string): string {
  return `As cobranças deste laboratório vão para o ${erp} como venda ou ordem de serviço, e é lá que a NFS-e é emitida. Emitir também por aqui geraria duas notas para o mesmo serviço. Para emitir por aqui, mude a integração para enviar só contas a receber, ou desative-a; se a nota é emitida no ${erp}, vincule-a a este documento.`;
}

export async function nfseOfBillingDocument(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  billingDocumentId: number,
) {
  return o
    .select({
      id: nfseDocument.id,
      source: nfseDocument.source,
      status: nfseDocument.status,
      environment: nfseDocument.environment,
      nfseNumber: nfseDocument.nfseNumber,
    })
    .from(nfseDocument)
    .where(
      and(
        eq(nfseDocument.organizationId, organizationId),
        eq(nfseDocument.billingDocumentId, billingDocumentId),
      ),
    );
}

type NfseSummary = Awaited<ReturnType<typeof nfseOfBillingDocument>>[number];

export function standsForANote(record: NfseSummary): boolean {
  if (record.status === "SENT") return true;
  return (
    record.status === "AUTHORIZED" &&
    record.environment !== "restricted_production"
  );
}

export async function settleNfseBeforeVoid(
  ctx: Pick<OrgContext, "o" | "org" | "actor">,
  billingDocumentId: number,
) {
  const records = await nfseOfBillingDocument(
    ctx.o,
    ctx.org,
    billingDocumentId,
  );
  const waiting = records.find((record) => record.status === "SENT");
  if (waiting) {
    throw conflict(
      "billing_document_has_nfse",
      "Este documento tem uma NFS-e aguardando a resposta do sistema nacional. Espere a nota ser autorizada ou recusada; se for autorizada, cancele-a antes de anular o documento.",
    );
  }
  const standing = records.find(standsForANote);
  if (standing) {
    const number = standing.nfseNumber ? ` nº ${standing.nfseNumber}` : "";
    throw conflict(
      "billing_document_has_nfse",
      standing.source === "linked"
        ? `Este documento tem uma NFS-e${number} vinculada. Cancele a nota onde ela foi emitida e desvincule-a antes de anular o documento, ou o serviço poderá receber duas notas.`
        : `Este documento tem uma NFS-e${number} autorizada. Cancele a nota antes de anular o documento, ou o serviço poderá receber duas notas.`,
    );
  }
  const drafts = records.filter((record) => record.status === "DRAFT");
  if (drafts.length === 0) return;
  await ctx.o.delete(nfseDocument).where(
    and(
      eq(nfseDocument.organizationId, ctx.org),
      inArray(
        nfseDocument.id,
        drafts.map((draft) => draft.id),
      ),
      eq(nfseDocument.status, "DRAFT"),
    ),
  );
  await ctx.o.insert(financialAuditLog).values(
    drafts.map((draft) => ({
      organizationId: ctx.org,
      entityType: "nfse_document" as const,
      entityId: String(draft.id),
      action: "nfse.draft_discarded",
      changes: { billingDocumentId, reason: "billing_document_voided" },
      performedBy: ctx.actor.userId,
    })),
  );
}

export async function resolveDpsNumbering(
  ctx: Pick<OrgContext, "o" | "org">,
  input: {
    unitId: number;
    emitterCnpj: string | null;
    municipalityCode: string;
    series: number;
    requestedNumber: number | undefined;
    currentNumber: number | null;
  },
): Promise<number> {
  const cnpj = normalizeCnpj(input.emitterCnpj);
  const others = await ctx.o
    .select({
      unitId: nfseFiscalProfile.unitId,
      unitName: organizationUnit.name,
    })
    .from(nfseFiscalProfile)
    .innerJoin(
      organizationUnit,
      eq(organizationUnit.id, nfseFiscalProfile.unitId),
    )
    .where(
      and(
        eq(nfseFiscalProfile.organizationId, ctx.org),
        eq(nfseFiscalProfile.municipalityCode, input.municipalityCode),
        eq(nfseFiscalProfile.dpsSeries, input.series),
        ne(nfseFiscalProfile.unitId, input.unitId),
      ),
    );
  for (const other of others) {
    const emitter = await loadNfseEmitter(ctx.o, ctx.org, other.unitId);
    if (cnpj && normalizeCnpj(emitter?.cnpj) === cnpj) {
      throw conflict(
        "nfse_series_taken",
        `A série ${input.series} já é usada pela unidade ${other.unitName}, que emite com o mesmo CNPJ neste município. Duas unidades na mesma série produziriam declarações com a mesma identificação: escolha outra série para esta unidade.`,
      );
    }
  }

  let floor = 1;
  if (cnpj) {
    const prefix = dpsIdOf({
      municipalityCode: input.municipalityCode,
      providerCnpj: cnpj,
      series: input.series,
      number: 0,
    }).slice(0, -15);
    const [used] = await ctx.o
      .select({ last: max(nfseDocument.dpsNumber) })
      .from(nfseDocument)
      .where(
        and(
          eq(nfseDocument.organizationId, ctx.org),
          like(nfseDocument.dpsId, `${prefix}%`),
        ),
      );
    floor = (used?.last ?? 0) + 1;
  }
  if (input.requestedNumber !== undefined && input.requestedNumber < floor) {
    throw conflict(
      "nfse_dps_number_lowered",
      `Este laboratório já usou a série ${input.series} até o número ${floor - 1}. O próximo número não pode ser menor que ${floor}.`,
    );
  }
  return Math.max(input.requestedNumber ?? input.currentNumber ?? 1, floor);
}
