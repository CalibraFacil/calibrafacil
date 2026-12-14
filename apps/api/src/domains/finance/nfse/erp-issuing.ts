import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  integrationConnection,
  organizationIntegration,
  organizationUnit,
} from "@calibra-facil/db/schema";
import type { FinancialErpConnectionConfig } from "@calibra-facil/shared";
import { and, desc, eq, sql } from "drizzle-orm";
import { integrationServesUnit } from "../integrations/unit-scope";

const ERP_NAMES = { conta_azul: "Conta Azul", omie: "Omie" } as const;

export type NoteIssuingErp = keyof typeof ERP_NAMES;

export function erpIssuesServiceInvoices(
  config: FinancialErpConnectionConfig,
): NoteIssuingErp | null {
  if ("billingMode" in config) {
    return config.billingMode === "service_order" ? "omie" : null;
  }
  if ("exportMode" in config) {
    return config.exportMode === "receivable_event" ? null : "conta_azul";
  }
  return null;
}

export type ErpIssuingNotes = {
  provider: NoteIssuingErp;
  erpName: string;
  integrationId: string;
  integrationName: string;
  scope: "unit" | "all_units";
  unitId: number | null;
  unitName: string | null;
};

export async function loadErpIssuingNotes(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: number,
): Promise<ErpIssuingNotes | null> {
  const rows = await o
    .select({
      id: organizationIntegration.id,
      name: organizationIntegration.name,
      unitId: organizationIntegration.unitId,
      unitName: organizationUnit.name,
      config: integrationConnection.config,
    })
    .from(organizationIntegration)
    .innerJoin(
      integrationConnection,
      and(
        eq(integrationConnection.integrationId, organizationIntegration.id),
        eq(integrationConnection.organizationId, organizationId),
      ),
    )
    .leftJoin(
      organizationUnit,
      eq(organizationUnit.id, organizationIntegration.unitId),
    )
    .where(
      and(
        eq(organizationIntegration.organizationId, organizationId),
        eq(organizationIntegration.status, "ACTIVE"),
        integrationServesUnit(unitId),
      ),
    )
    .orderBy(
      sql`${organizationIntegration.unitId} is null`,
      desc(organizationIntegration.updatedAt),
    );
  for (const row of rows) {
    const provider = erpIssuesServiceInvoices(row.config);
    if (provider) {
      return {
        provider,
        erpName: ERP_NAMES[provider],
        integrationId: row.id,
        integrationName: row.name,
        scope: row.unitId === null ? "all_units" : "unit",
        unitId: row.unitId,
        unitName: row.unitName ?? null,
      };
    }
  }
  return null;
}

export function erpIssuesNotesMessage(erp: ErpIssuingNotes): string {
  const { erpName } = erp;
  if (erp.scope === "unit") {
    const unit = erp.unitName ? `da unidade ${erp.unitName}` : "desta unidade";
    return `As cobranças ${unit} vão para o ${erpName} como venda ou ordem de serviço, e é lá que a NFS-e desta unidade é emitida. Emitir também por aqui geraria duas notas para o mesmo serviço. Para emitir por aqui, mude a integração desta unidade para enviar só contas a receber, ou desative-a; se a nota é emitida no ${erpName}, vincule-a a este documento.`;
  }
  return `A integração com o ${erpName} vale para todas as unidades: as cobranças vão para o ${erpName} como venda ou ordem de serviço, e é lá que a NFS-e é emitida. Emitir também por aqui geraria duas notas para o mesmo serviço. Para emitir por aqui, limite a integração às unidades que emitem no ${erpName}, mude-a para enviar só contas a receber ou desative-a; se a nota é emitida no ${erpName}, vincule-a a este documento.`;
}
