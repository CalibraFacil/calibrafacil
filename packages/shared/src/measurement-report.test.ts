import { describe, expect, it } from "vitest";

import {
  pointColumnKeyOf,
  preferredResultSet,
  recordedResultSource,
  reportedResultSets,
  reportedValues,
  resultValueOutput,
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
  it("the weighing range resolver's point column first, then the reference column", () => {
    expect(
      pointColumnKeyOf({
        columns: [
          { key: "valor_padrao", quantityKind: "reference" },
          { key: "carga_nominal", quantityKind: "reference" },
        ],
        weighingRangeResolver: { pointColumn: "carga_nominal" },
      }),
    ).toBe("carga_nominal");
    expect(
      pointColumnKeyOf({
        columns: [
          { key: "nominal", quantityKind: "other" },
          { key: "valor_referencia", quantityKind: "reference" },
        ],
      }),
    ).toBe("valor_referencia");
  });

  it("no name pattern makes a column a point label", () => {
    expect(
      pointColumnKeyOf({ columns: [{ key: "valor_padrao" }, { key: "x" }] }),
    ).toBeNull();
  });
});
