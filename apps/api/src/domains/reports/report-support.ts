import type { ReportPeriod } from "@calibra-facil/contracts";

type HealthStatus = "healthy" | "attention" | "critical";

type UnitSummary = {
  id: number;
  name: string;
  slug: string;
};

export function parseRequestedUnitIds(raw?: string) {
  if (!raw?.trim()) return null;

  const unitIds = raw
    .split(",")
    .map((value) => Number.parseInt(value.trim(), 10))
    .filter((value) => Number.isInteger(value) && value > 0);

  return unitIds.length > 0 ? Array.from(new Set(unitIds)) : null;
}

export function getPeriodLabel(period: ReportPeriod) {
  switch (period) {
    case "7d":
      return "Últimos 7 dias";
    case "30d":
      return "Últimos 30 dias";
    case "90d":
      return "Últimos 90 dias";
    case "month":
      return "Mês atual";
    default:
      return "Últimos 30 dias";
  }
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export function reportScopeCounts(params: {
  selectedUnits: UnitSummary[];
  availableUnits: UnitSummary[];
}) {
  const unitsIncluded = params.selectedUnits.length;
  return {
    unitsIncluded,
    isAllUnits: unitsIncluded === params.availableUnits.length,
  };
}

export function buildReportScopeSummary(params: {
  selectedUnits: UnitSummary[];
  availableUnits: UnitSummary[];
}) {
  const unitsIncluded = params.selectedUnits.length;
  const isAllUnits = unitsIncluded === params.availableUnits.length;

  return {
    label: isAllUnits
      ? "Todas as unidades ativas"
      : `${unitsIncluded} ${unitsIncluded === 1 ? "unidade selecionada" : "unidades selecionadas"}`,
    description: isAllUnits
      ? "Visão executiva consolidada para todas as unidades ativas acessíveis."
      : `Visão executiva filtrada para ${plural(unitsIncluded, "unidade", "unidades")} dentro do consolidado.`,
    unitsIncluded,
    isAllUnits,
  };
}

export function getHealthStatus(params: {
  overdueNow: number;
  rejectedInPeriod: number;
  expiringStandardsSoon: number;
}): HealthStatus {
  if (params.overdueNow > 0) {
    return "critical";
  }

  if (params.rejectedInPeriod > 0 || params.expiringStandardsSoon > 0) {
    return "attention";
  }

  return "healthy";
}

export function getHealthReason(params: {
  overdueNow: number;
  rejectedInPeriod: number;
  expiringStandardsSoon: number;
}) {
  if (params.overdueNow > 0) {
    return params.overdueNow === 1
      ? "1 calibração atrasada em aberto"
      : `${params.overdueNow} calibrações atrasadas em aberto`;
  }

  if (params.rejectedInPeriod > 0) {
    return (
      plural(params.rejectedInPeriod, "rejeição", "rejeições") + " no período"
    );
  }

  if (params.expiringStandardsSoon > 0) {
    return params.expiringStandardsSoon === 1
      ? "1 padrão expirando em 30 dias"
      : `${params.expiringStandardsSoon} padrões expirando em 30 dias`;
  }

  return "Operação sem alertas executivos no período";
}
