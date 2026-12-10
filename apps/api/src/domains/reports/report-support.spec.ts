import { describe, expect, it } from "vitest";

import { buildReportScopeSummary, getHealthReason } from "./report-support";

const units = [
  { id: 1, name: "Matriz", slug: "matriz" },
  { id: 2, name: "Filial", slug: "filial" },
  { id: 3, name: "Campo", slug: "campo" },
];

describe("getHealthReason", () => {
  const none = { overdueNow: 0, rejectedInPeriod: 0, expiringStandardsSoon: 0 };

  it("uses the singular for one and the plural for the rest, never an '(s)'", () => {
    expect(getHealthReason({ ...none, overdueNow: 1 })).toBe(
      "1 calibração atrasada em aberto",
    );
    expect(getHealthReason({ ...none, overdueNow: 3 })).toBe(
      "3 calibrações atrasadas em aberto",
    );
    expect(getHealthReason({ ...none, rejectedInPeriod: 1 })).toBe(
      "1 rejeição no período",
    );
    expect(getHealthReason({ ...none, rejectedInPeriod: 2 })).toBe(
      "2 rejeições no período",
    );
    expect(getHealthReason({ ...none, expiringStandardsSoon: 1 })).toBe(
      "1 padrão expirando em 30 dias",
    );
    expect(getHealthReason({ ...none, expiringStandardsSoon: 4 })).toBe(
      "4 padrões expirando em 30 dias",
    );
  });

  it("keeps the order: overdue, then rejections, then standards", () => {
    expect(
      getHealthReason({
        overdueNow: 1,
        rejectedInPeriod: 5,
        expiringStandardsSoon: 5,
      }),
    ).toBe("1 calibração atrasada em aberto");
    expect(getHealthReason(none)).toBe(
      "Operação sem alertas executivos no período",
    );
  });
});

describe("buildReportScopeSummary", () => {
  it("names one selected unit in the singular and several in the plural", () => {
    const one = buildReportScopeSummary({
      selectedUnits: units.slice(0, 1),
      availableUnits: units,
    });
    expect(one.label).toBe("1 unidade selecionada");
    expect(one.description).toContain("para 1 unidade dentro");

    const two = buildReportScopeSummary({
      selectedUnits: units.slice(0, 2),
      availableUnits: units,
    });
    expect(two.label).toBe("2 unidades selecionadas");
    expect(two.description).toContain("para 2 unidades dentro");
  });

  it("says all units when every unit is selected", () => {
    expect(
      buildReportScopeSummary({ selectedUnits: units, availableUnits: units })
        .label,
    ).toBe("Todas as unidades ativas");
  });
});
