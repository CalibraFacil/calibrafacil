import type { OrgDb } from "@calibra-facil/db/for-org";
import { organizationUnit } from "@calibra-facil/db/schema";
import type {
  FinancialErpConnectionConfig,
  IntegrationProvider,
  IntegrationStatus,
} from "@calibra-facil/shared";
import { formatCnpj, normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { and, asc, eq, isNull } from "drizzle-orm";
import { erpIssuesServiceInvoices } from "../nfse/erp-issuing";
import {
  cnpjFromIdentifiers,
  listIdentifiersByOwner,
  readLabCnpj,
} from "../../../lib/party-identifiers";

export type IntegrationLabUnit = {
  id: number;
  name: string;
  cnpj: string | null;
};

export async function listIntegrationLabUnits(
  o: Pick<OrgDb, "select">,
  organizationId: string,
): Promise<IntegrationLabUnit[]> {
  const rows = await o
    .select({
      id: organizationUnit.id,
      name: organizationUnit.name,
    })
    .from(organizationUnit)
    .where(
      and(
        eq(organizationUnit.organizationId, organizationId),
        eq(organizationUnit.status, "ACTIVE"),
        isNull(organizationUnit.archivedAt),
      ),
    )
    .orderBy(asc(organizationUnit.name));
  const byUnit = await listIdentifiersByOwner(
    o,
    "unit",
    rows.map((row) => row.id),
  );
  const labCnpj = await readLabCnpj(o);
  return rows.map((row) => {
    const cnpj = normalizeCnpj(
      cnpjFromIdentifiers(byUnit.get(row.id) ?? []) ?? labCnpj,
    );
    return { id: row.id, name: row.name, cnpj: cnpj === "" ? null : cnpj };
  });
}

type ScopedIntegration = {
  id: string;
  name: string;
  provider: IntegrationProvider;
  status: IntegrationStatus;
  unitId: number | null;
  updatedAt: Date;
  config: FinancialErpConnectionConfig | null;
};

export type CompanyCheck = {
  status: "match" | "mismatch" | "unknown" | "unavailable";
  accountCnpj: string | null;
  units: Array<{
    unitId: number;
    unitName: string;
    cnpj: string | null;
    matches: boolean | null;
  }>;
};

function accountCnpjOf(
  integration: Pick<ScopedIntegration, "config">,
): string | null {
  const config = integration.config;
  if (!config || !("connectedCompanyCnpj" in config)) return null;
  const cnpj = normalizeCnpj(config.connectedCompanyCnpj);
  return cnpj === "" ? null : cnpj;
}

export function buildCompanyCheck(
  integration: Pick<ScopedIntegration, "provider" | "unitId" | "config">,
  units: readonly IntegrationLabUnit[],
): CompanyCheck {
  const covered = units.filter(
    (unit) => integration.unitId === null || unit.id === integration.unitId,
  );
  if (integration.provider !== "omie") {
    return {
      status: "unavailable",
      accountCnpj: null,
      units: covered.map((unit) => ({
        unitId: unit.id,
        unitName: unit.name,
        cnpj: unit.cnpj,
        matches: null,
      })),
    };
  }
  const accountCnpj = accountCnpjOf(integration);
  const checked = covered.map((unit) => ({
    unitId: unit.id,
    unitName: unit.name,
    cnpj: unit.cnpj,
    matches:
      accountCnpj === null || unit.cnpj === null
        ? null
        : unit.cnpj === accountCnpj,
  }));
  const status: CompanyCheck["status"] = checked.some(
    (unit) => unit.matches === false,
  )
    ? "mismatch"
    : checked.length > 0 && checked.every((unit) => unit.matches === true)
      ? "match"
      : "unknown";
  return { status, accountCnpj, units: checked };
}

export function companyMismatchMessage(check: CompanyCheck): string {
  const units = check.units
    .filter((unit) => unit.matches === false)
    .map((unit) =>
      unit.cnpj ? `${unit.unitName} (${formatCnpj(unit.cnpj)})` : unit.unitName,
    )
    .join(", ");
  const account = check.accountCnpj
    ? ` (${formatCnpj(check.accountCnpj)})`
    : "";
  return `A conta do ERP é de outra empresa${account} que não a de ${units}: as cobranças dessas unidades seriam lançadas no CNPJ errado. Conecte a conta da empresa certa ou limite a integração à unidade desse CNPJ.`;
}

export type UnitErpCoverage = {
  unitId: number;
  unitName: string;
  cnpj: string | null;
  integrationId: string | null;
  integrationName: string | null;
  provider: IntegrationProvider | null;
  scope: "unit" | "all_units" | null;
  nfseIssuedByErp: boolean;
};

export function buildUnitCoverage(
  units: readonly IntegrationLabUnit[],
  integrations: readonly ScopedIntegration[],
): UnitErpCoverage[] {
  const active = integrations
    .filter((integration) => integration.status === "ACTIVE")
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  return units.map((unit) => {
    const serving =
      active.find((integration) => integration.unitId === unit.id) ??
      active.find((integration) => integration.unitId === null) ??
      null;
    return {
      unitId: unit.id,
      unitName: unit.name,
      cnpj: unit.cnpj,
      integrationId: serving?.id ?? null,
      integrationName: serving?.name ?? null,
      provider: serving?.provider ?? null,
      scope: serving ? (serving.unitId === null ? "all_units" : "unit") : null,
      nfseIssuedByErp: active.some(
        (integration) =>
          (integration.unitId === null || integration.unitId === unit.id) &&
          integration.config !== null &&
          erpIssuesServiceInvoices(integration.config) !== null,
      ),
    };
  });
}
