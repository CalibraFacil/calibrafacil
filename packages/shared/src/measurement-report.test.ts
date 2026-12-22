import { describe, expect, it } from "vitest";

import {
  columnWithRole,
  declaredTable,
  declaredTables,
  pointColumnKeyOf,
  readingColumnInPhase,
  readingColumns,
  tableRoleOf,
  reportedPoint,
  preferredResultSet,
  recordedResultSource,
  reportedResultSets,
  reportedValues,
  resultValueOutput,
  recordedRowProbability,
  type ReportedOutput,
} from "./measurement-report";

const ROW = { kind: "table_row", tableKey: "pontos" };

describe("which output is which: read from the declared roles", () => {
  const formulas = [
    {
      outputKey: "erro",
      scope: ROW,
      unit: "rpm",
      reporting: { role: "primary_result" },
    },
    {
      outputKey: "var_repetibilidade",
      scope: ROW,
      reporting: { role: "auxiliary" },
    },
    {
      outputKey: "veff",
      scope: ROW,
      reporting: { role: "effective_degrees_of_freedom" },
    },
    {
      outputKey: "fator_k",
      scope: ROW,
      reporting: { role: "coverage_factor" },
    },
    {
      outputKey: "u_expandida",
      scope: ROW,
      unit: "rpm",
      reporting: { role: "expanded_uncertainty" },
    },
  ];

  it("names ν_eff by its declaration, never by what k's formula mentions first", () => {
    const [set] = reportedResultSets({ formulas });
    expect(set?.outputs.effective_degrees_of_freedom?.key).toBe("veff");
    expect(set?.outputs.coverage_factor?.key).toBe("fator_k");
    expect(set?.outputs.expanded_uncertainty?.key).toBe("u_expandida");
    expect(set && resultValueOutput(set)?.key).toBe("erro");
  });

  it("an auxiliary output plays no role at all", () => {
    const [set] = reportedResultSets({ formulas });
    expect(
      Object.values(set?.outputs ?? {}).map((output) => output.key),
    ).not.toContain("var_repetibilidade");
  });

  it("reports two outputs claiming one role of one row as ambiguous", () => {
    const [set] = reportedResultSets({
      formulas: [
        ...formulas,
        {
          outputKey: "outro_veff",
          scope: ROW,
          reporting: { role: "effective_degrees_of_freedom" },
        },
      ],
    });
    expect(set?.ambiguous).toEqual(["veff + outro_veff"]);
  });

  it("keeps the phases apart and prefers the one asked for", () => {
    const sets = reportedResultSets({
      formulas: [
        {
          outputKey: "u_antes",
          scope: ROW,
          reporting: { role: "expanded_uncertainty", phase: "before" },
        },
        {
          outputKey: "u_apos",
          scope: ROW,
          reporting: { role: "expanded_uncertainty", phase: "after" },
        },
      ],
    });
    expect(sets).toHaveLength(2);
    expect(
      preferredResultSet(sets, ["after", null])?.outputs.expanded_uncertainty
        ?.key,
    ).toBe("u_apos");
    expect(
      preferredResultSet(sets, ["before"])?.outputs.expanded_uncertainty?.key,
    ).toBe("u_antes");
  });
});

describe("a measurement model reports its value with the engine's own U, u_c, k and ν_eff", () => {
  const method = {
    formulas: [
      {
        outputKey: "ur_referencia",
        scope: { kind: "table_row", tableKey: "pontos_umidade" },
        reporting: { role: "reference_value" },
      },
    ],
    measurementModels: [
      {
        key: "erro_ur",
        label: "Erro de UR",
        outputUnit: "%RH",
        scope: { kind: "table_row", tableKey: "pontos_umidade" },
        reporting: { role: "primary_result" },
      },
    ],
  };
  const results = {
    ur_referencia: ["49.95"],
    erro_ur: ["0.55"],
    __compiledExecution: {
      measurementModelResults: [
        {
          key: "erro_ur",
          result: [
            {
              value: "0.55",
              combinedStandardUncertainty: "0.77",
              expandedUncertainty: "1.54",
              coverageFactor: "2",
              effectiveDegreesOfFreedom: "Infinity",
            },
          ],
        },
      ],
    },
  };

  it("reads every figure from the recorded model result", () => {
    const [set] = reportedResultSets(method);
    const source = recordedResultSource(results);
    const read = (role: keyof NonNullable<typeof set>["outputs"]) => {
      const output = set?.outputs[role];
      return output ? reportedValues(output, source) : null;
    };
    expect(read("primary_result")).toEqual(["0.55"]);
    expect(read("expanded_uncertainty")).toEqual(["1.54"]);
    expect(read("combined_standard_uncertainty")).toEqual(["0.77"]);
    expect(read("coverage_factor")).toEqual(["2"]);
    expect(read("effective_degrees_of_freedom")).toEqual(["Infinity"]);
    expect(read("reference_value")).toEqual(["49.95"]);
    expect(set?.outputs.coverage_factor?.unit).toBeNull();
    expect(set?.outputs.expanded_uncertainty?.unit).toBe("%RH");
  });

  it("a model declared auxiliary reports nothing", () => {
    const sets = reportedResultSets({
      measurementModels: [
        { key: "m", scope: ROW, reporting: { role: "auxiliary" } },
      ],
    });
    expect(sets).toEqual([]);
  });
});

describe("the column that labels a point is the declared one", () => {
  it("only the table's declared point column, never a resolver's or a reference column", () => {
    expect(
      pointColumnKeyOf({
        pointColumn: "carga_nominal",
        columns: [
          { key: "valor_padrao", quantityKind: "reference" },
          { key: "carga_nominal", quantityKind: "reference" },
        ],
      }),
    ).toBe("carga_nominal");
    expect(
      pointColumnKeyOf({
        columns: [
          { key: "nominal", quantityKind: "other" },
          { key: "valor_referencia", quantityKind: "reference" },
        ],
      }),
    ).toBeNull();
    expect(
      pointColumnKeyOf({
        pointColumn: "missing",
        columns: [{ key: "nominal" }],
      }),
    ).toBeNull();
  });

  it("states the point as the certificate rounds it, in canonical digits the reader localizes", () => {
    const field = {
      pointColumn: "nominal",
      columns: [
        { key: "nominal", unit: "V" },
        { key: "resolution", quantityKind: "resolution" },
      ],
    };
    expect(
      reportedPoint(field, { nominal: "10", resolution: "0.001" }),
    ).toEqual({ value: "10.000", unit: "V" });
    expect(reportedPoint(field, { nominal: "x" })).toBeNull();
  });

  it("no name pattern makes a column a point label", () => {
    expect(
      pointColumnKeyOf({ columns: [{ key: "valor_padrao" }, { key: "x" }] }),
    ).toBeNull();
  });
});

describe("a table declares what it records, and its columns their roles", () => {
  const fields = [
    { key: "rep", tableRole: "repeatability", columns: [] },
    { key: "free", columns: [] },
    { key: "points", tableRole: "calibration_points", columns: [] },
    { key: "ecc", tableRole: "eccentricity", columns: [] },
  ];

  it("orders the declared tables points, eccentricity, repeatability, and leaves the rest out", () => {
    expect(declaredTables(fields).map((field) => field.key)).toEqual([
      "points",
      "ecc",
      "rep",
    ]);
    expect(declaredTable(fields, "eccentricity")?.key).toBe("ecc");
    expect(tableRoleOf({ key: "x", tableRole: "nonsense" })).toBeNull();
  });

  it("reads the readings of a phase with the unphased ones, and one reading per phase", () => {
    const field = {
      key: "rep",
      columns: [
        { key: "cond", role: "condition" },
        { key: "a1", role: "reading", phase: "before" },
        { key: "always", role: "reading", phase: "always" },
        { key: "b1", role: "reading", phase: "after" },
        { key: "leitura_9" },
      ],
    };
    expect(readingColumns(field, "before").map((c) => c.key)).toEqual([
      "a1",
      "always",
    ]);
    expect(readingColumns(field, null).map((c) => c.key)).toEqual([
      "a1",
      "always",
      "b1",
    ]);
    expect(readingColumnInPhase(field, "after")?.key).toBe("b1");
    expect(columnWithRole(field, "condition")?.key).toBe("cond");
    expect(columnWithRole(field, "position")).toBeNull();
  });
});

describe("the probability a row's uncertainty is stated at", () => {
  const formulaOutput: ReportedOutput = {
    role: "expanded_uncertainty",
    key: "u_expandida",
    label: "U",
    unit: "g",
    includeInCertificate: true,
    source: { kind: "formula" },
  };
  const modelOutput: ReportedOutput = {
    ...formulaOutput,
    key: "erro",
    source: { kind: "model", field: "expandedUncertainty" },
  };

  it("is the method's declaration for a formula, fixed factor or not", () => {
    const envelope = (coverage: unknown) => ({
      __compiledExecution: { coverage },
    });
    expect(
      recordedRowProbability(
        envelope({ kind: "probability", probability: "0.95" }),
        formulaOutput,
        0,
      ),
    ).toBe("0.95");
    expect(
      recordedRowProbability(
        envelope({ kind: "factor", factor: "2", probability: "0.9545" }),
        formulaOutput,
        3,
      ),
    ).toBe("0.9545");
    expect(recordedRowProbability({}, formulaOutput, 0)).toBeNull();
  });

  it("is the row's for a model, or the claim of a model that fixed k", () => {
    const results = (model: Record<string, unknown>) => ({
      __compiledExecution: { measurementModelResults: [model] },
    });
    expect(
      recordedRowProbability(
        results({
          key: "erro",
          result: [
            { coverageProbability: "0.95" },
            { coverageProbability: "0.99" },
          ],
        }),
        modelOutput,
        1,
      ),
    ).toBe("0.99");
    expect(
      recordedRowProbability(
        results({
          key: "erro",
          coverageFactorProbability: "0.9545",
          result: { coverageFactor: "2" },
        }),
        modelOutput,
        0,
      ),
    ).toBe("0.9545");
    expect(
      recordedRowProbability(
        results({ key: "erro", result: { coverageFactor: "2" } }),
        modelOutput,
        0,
      ),
    ).toBeNull();
  });
});
