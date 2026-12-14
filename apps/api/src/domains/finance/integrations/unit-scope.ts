import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingDocument,
  calibrationJob,
  commercialAgreementUnitScope,
  integrationConnection,
  organizationIntegration,
  organizationUnit,
  serviceOrder,
} from "@calibra-facil/db/schema";
import {
  and,
  desc,
  eq,
  exists,
  isNull,
  ne,
  notExists,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import { conflict, invalid } from "../../../lib/domain-errors";

export type IntegrationUnitScope = number | null;

export function unitScopeCondition(
  column: AnyColumn,
  unitId: IntegrationUnitScope,
): SQL | undefined {
  return unitId === null ? undefined : eq(column, unitId);
}

export function integrationServesUnit(unitId: number): SQL | undefined {
  return or(
    isNull(organizationIntegration.unitId),
    eq(organizationIntegration.unitId, unitId),
  );
}

export function unitScopesOverlap(
  a: IntegrationUnitScope,
  b: IntegrationUnitScope,
): boolean {
  return a === null || b === null || a === b;
}

export function customerInUnitCondition(
  organizationId: string,
  customerIdColumn: AnyColumn,
  unitId: IntegrationUnitScope,
): SQL | undefined {
  if (unitId === null) return undefined;
  return sql`(${exists(
    sql`select 1 from ${billingDocument} where ${billingDocument.organizationId} = ${organizationId} and ${billingDocument.customerId} = ${customerIdColumn} and ${billingDocument.unitId} = ${unitId}`,
  )} or ${exists(
    sql`select 1 from ${serviceOrder} where ${serviceOrder.organizationId} = ${organizationId} and ${serviceOrder.customerId} = ${customerIdColumn} and ${serviceOrder.unitId} = ${unitId}`,
  )} or ${exists(
    sql`select 1 from ${calibrationJob} where ${calibrationJob.organizationId} = ${organizationId} and ${calibrationJob.customerId} = ${customerIdColumn} and ${calibrationJob.unitId} = ${unitId}`,
  )})`;
}

export function agreementInUnitCondition(
  organizationId: string,
  agreementIdColumn: AnyColumn,
  unitId: IntegrationUnitScope,
): SQL | undefined {
  if (unitId === null) return undefined;
  return or(
    notExists(
      sql`select 1 from ${commercialAgreementUnitScope} where ${commercialAgreementUnitScope.organizationId} = ${organizationId} and ${commercialAgreementUnitScope.agreementId} = ${agreementIdColumn}`,
    ),
    exists(
      sql`select 1 from ${commercialAgreementUnitScope} where ${commercialAgreementUnitScope.organizationId} = ${organizationId} and ${commercialAgreementUnitScope.agreementId} = ${agreementIdColumn} and ${commercialAgreementUnitScope.unitId} = ${unitId}`,
    ),
  );
}

export async function lockFinancialErpScopes(
  tx: { execute: (query: SQL) => Promise<unknown> },
  organizationId: string,
) {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended(${`integration:financial_erp:${organizationId}`}, 0))`,
  );
}

export async function requireIntegrationUnit(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: IntegrationUnitScope,
): Promise<{ id: number; name: string } | null> {
  if (unitId === null) return null;
  const [unit] = await o
    .select({
      id: organizationUnit.id,
      name: organizationUnit.name,
      status: organizationUnit.status,
      archivedAt: organizationUnit.archivedAt,
    })
    .from(organizationUnit)
    .where(
      and(
        eq(organizationUnit.id, unitId),
        eq(organizationUnit.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!unit || unit.archivedAt || unit.status !== "ACTIVE") {
    throw invalid(
      "integration_unit_invalid",
      "Escolha uma unidade ativa deste laboratório, ou Todas as unidades.",
    );
  }
  return { id: unit.id, name: unit.name };
}

export type OverlappingErp = {
  id: string;
  name: string;
  unitId: number | null;
  unitName: string | null;
};

export async function findOverlappingFinancialErp(
  params: {
    organizationId: string;
    unitId: IntegrationUnitScope;
    exceptIntegrationId: string | null;
  },
  o: Pick<OrgDb, "select">,
): Promise<OverlappingErp | null> {
  const [other] = await o
    .select({
      id: organizationIntegration.id,
      name: organizationIntegration.name,
      unitId: organizationIntegration.unitId,
      unitName: organizationUnit.name,
    })
    .from(organizationIntegration)
    .leftJoin(
      organizationUnit,
      eq(organizationUnit.id, organizationIntegration.unitId),
    )
    .where(
      and(
        eq(organizationIntegration.organizationId, params.organizationId),
        eq(organizationIntegration.type, "financial_erp"),
        eq(organizationIntegration.status, "ACTIVE"),
        params.exceptIntegrationId
          ? ne(organizationIntegration.id, params.exceptIntegrationId)
          : undefined,
        params.unitId === null
          ? undefined
          : integrationServesUnit(params.unitId),
      ),
    )
    .limit(1);
  return other ?? null;
}

export function overlapMessage(
  other: OverlappingErp,
  wanted: { unitName: string | null },
): string {
  const where = wanted.unitName
    ? `a unidade ${wanted.unitName}`
    : "todas as unidades";
  const otherScope = other.unitName
    ? `a unidade ${other.unitName}`
    : "todas as unidades";
  return `A integração ${other.name} já está ativa para ${otherScope}. Cada unidade envia as cobranças para um único ERP: desative ${other.name} ou escolha outra unidade antes de ativar esta para ${where}.`;
}

export async function refuseOverlappingFinancialErp(
  params: {
    organizationId: string;
    unitId: IntegrationUnitScope;
    exceptIntegrationId: string | null;
  },
  o: Pick<OrgDb, "select">,
) {
  const unit = await requireIntegrationUnit(
    o,
    params.organizationId,
    params.unitId,
  );
  const other = await findOverlappingFinancialErp(params, o);
  if (other) {
    throw conflict(
      "integration_erp_already_active",
      overlapMessage(other, { unitName: unit?.name ?? null }),
      { details: { integrationId: other.id, unitId: other.unitId } },
    );
  }
}

export async function findUnitFinancialErp(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  unitId: number,
) {
  const [row] = await o
    .select({
      integrationId: organizationIntegration.id,
      provider: organizationIntegration.provider,
      unitId: organizationIntegration.unitId,
    })
    .from(organizationIntegration)
    .innerJoin(
      integrationConnection,
      eq(integrationConnection.integrationId, organizationIntegration.id),
    )
    .where(
      and(
        eq(organizationIntegration.organizationId, organizationId),
        eq(organizationIntegration.type, "financial_erp"),
        eq(organizationIntegration.status, "ACTIVE"),
        integrationServesUnit(unitId),
      ),
    )
    .orderBy(
      sql`${organizationIntegration.unitId} is null`,
      desc(organizationIntegration.updatedAt),
    )
    .limit(1);
  return row ?? null;
}
