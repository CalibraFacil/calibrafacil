const ROW = { kind: "table_row", tableKey: "pontos" } as const;

export function certifiableMethodSnapshot() {
  return {
    methodId: 1,
    methodName: "Test",
    methodVersion: 1,
    dataFields: [
      {
        key: "pontos",
        label: "Pontos",
        type: "table",
        pointColumn: "nominal",
        columns: [
          {
            key: "nominal",
            label: "Nominal",
            type: "number",
            unit: "g",
            quantityKind: "reference",
          },
        ],
      },
    ],
    variableBindings: [],
    formulas: [
      {
        outputKey: "erro",
        expression: "x",
        unit: "g",
        scope: ROW,
        reporting: { role: "primary_result", includeInCertificate: true },
      },
      {
        outputKey: "u_c",
        expression: "x",
        unit: "g",
        scope: ROW,
        reporting: { role: "combined_standard_uncertainty" },
      },
      {
        outputKey: "u_expandida",
        expression: "coverage_factor * u_c",
        unit: "g",
        scope: ROW,
        reporting: { role: "expanded_uncertainty", includeInCertificate: true },
      },
    ],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
  };
}

export function certifiableJobData() {
  return { pontos: [{ nominal: "10" }] };
}

export function certifiableJobResults() {
  return {
    erro: ["0.1"],
    u_c: ["0.05"],
    u_expandida: ["0.1"],
    __compiledExecution: {
      coverage: { kind: "factor", factor: "2" },
      measurementModelResults: [],
    },
  };
}
