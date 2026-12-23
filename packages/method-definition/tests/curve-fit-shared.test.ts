import { describe, expect, it } from "vitest";

import {
  compileMethodDraft,
  executeCompiledMethod,
  type CompiledMethodExecutionResult,
  type CurveFitResult,
  type MethodCurveFit,
  type MethodDraft,
  type MethodMeasurementModel,
} from "../src";
import { engine } from "./support";

type ModelRelationship = NonNullable<
  MethodMeasurementModel["relationships"]
>[number];

function column(key: string) {
  return { kind: "table_column", tableKey: "pontos", columnKey: key } as const;
}

function draftOf(
  shared: readonly string[],
  fit: Partial<MethodCurveFit> = {},
  relationships: readonly ModelRelationship[] = [],
): MethodDraft {
  return {
    id: "curva",
    version: 1,
    status: "draft",
    name: "Curva",
    inputs: [
      {
        kind: "table",
        key: "pontos",
        label: "Pontos",
        columns: ["x", "y", "u", ...shared.map((key) => `u_${key}`)].map(
          (key) => ({ key, label: key, type: "number" as const }),
        ),
        required: true,
      },
    ],
    formulas: [],
    measurementModels: [
      {
        key: "erro",
        label: "Erro",
        measurand: "E",
        expression: ["i", ...shared].join(" - "),
        scope: { kind: "table_row", tableKey: "pontos" },
        coverageProbability: "0.9545",
        degreesOfFreedomRule: "truncated",
        dominantContributionCoverage: "distribution_factor",
        quantities: [
          {
            symbol: "i",
            source: column("y"),
            uncertainty: {
              kind: "standard",
              standardUncertainty: "u",
            },
          },
          ...shared.map((symbol) => ({
            symbol,
            source: { kind: "constant" as const, value: 0 },
            uncertainty: {
              kind: "standard" as const,
              standardUncertainty: `u_${symbol}`,
            },
          })),
        ],
        ...(relationships.length > 0
          ? { relationships: [...relationships] }
          : {}),
      },
    ],
    curveFits: [
      {
        key: "reta",
        label: "Reta",
        tableKey: "pontos",
        x: { kind: "column", columnKey: "x" },
        y: { kind: "model", key: "erro" },
        uncertainty: "stated",
        degree: 1,
        intercept: false,
        coverageProbability: "0.9545",
        degreesOfFreedomRule: "truncated",
        sharedQuantities: [...shared],
        ...fit,
      },
    ],
    acceptanceCriteria: [],
    previewScenarios: [],
    metadata: {},
  };
}

function executed(
  draft: MethodDraft,
  rows: readonly Record<string, string>[],
): CompiledMethodExecutionResult {
  const compiled = compileMethodDraft(draft, { engine });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return executeCompiledMethod(
    compiled.method,
    { inputs: { pontos: rows } },
    { engine },
  );
}

function fitOf(execution: CompiledMethodExecutionResult): CurveFitResult {
  const [fit] = execution.fitResults ?? [];
  if (!fit) throw new Error(JSON.stringify(execution.diagnostics));
  return fit;
}

const H1 = [
  { x: "0", y: "0", u: "0.000118", u_ref: "0" },
  { x: "50.0004", y: "0.0004", u: "0.000124", u_ref: "0.000107" },
  { x: "100.0006", y: "0.0007", u: "0.000134", u_ref: "0.000205" },
  { x: "150.0009", y: "0.0010", u: "0.000149", u_ref: "0.000312" },
  { x: "220.0014", y: "0.0013", u: "0.000175", u_ref: "0.000459" },
];

describe("EURAMET cg-18 v4.0 C2.2 on example H1, the reference values fully correlated, as validation/math-engine/v1.4.0/h1_gls.py works it in exact fractions", () => {
  const execution = executed(draftOf(["ref"], { evaluateAt: ["100"] }), H1);
  const fit = fitOf(execution);

  it("gives a1, u(a1), χ² and u(E_appr) at 100 g to every digit", () => {
    expect(execution.diagnostics).toEqual([]);
    expect(fit.parameters).toEqual([
      expect.objectContaining({
        power: 1,
        value: "0.000006425564185789341191619091055173721",
        standardUncertainty: "0.000002151065799589720316397762374372413",
      }),
    ]);
    expect(fit.residualSumOfSquares).toBe(
      "1.067278802293897524314097283540589",
    );
    expect(fit.consistent).toBe(true);
    expect(
      fit.predictions.find((prediction) => !prediction.atPoint),
    ).toMatchObject({
      x: "100",
      standardUncertainty: "0.0002151065799589720316397762374372413",
    });
  });

  it("states each point's own uncertainty and its influence on the shared quantity, and the value at every point", () => {
    expect(
      fit.points.map((point) => [
        point.ownStandardUncertainty,
        point.influences,
      ]),
    ).toEqual(
      H1.map((row, index) => [
        row.u,
        index === 0 ? {} : { ref: `-${row.u_ref}` },
      ]),
    );
    expect(fit.sharedQuantities).toEqual([
      { symbol: "ref", degreesOfFreedom: "Infinity" },
    ]);
    expect(
      fit.predictions.filter((prediction) => prediction.atPoint),
    ).toHaveLength(5);
  });

  it("without the shared quantity named, the weights take the whole u(E) and the points as independent: the guide's own weighted line", () => {
    const independent = fitOf(
      executed(draftOf(["ref"], { sharedQuantities: [] }), H1.slice(1)),
    );
    expect(independent.parameters[0]?.value).toBe(
      "0.000006709608780862972946061133681750844",
    );
    expect(independent.parameters[0]?.standardUncertainty).toBe(
      "0.00000124157687139450955716206382590899",
    );
    expect(independent.sharedQuantities).toBeUndefined();
  });
});

describe("points that scatter more than their own and their shared uncertainties explain, against an independent calculation (mpmath, 60 digits)", () => {
  const rows = [
    ["10", "0.12", "0.04", "0.01"],
    ["20", "0.05", "0.05", "0.02"],
    ["30", "0.31", "0.05", "0.03"],
    ["40", "0.18", "0.06", "0.04"],
    ["50", "0.52", "0.07", "0.05"],
  ].map(([x = "", y = "", u = "", u_a = ""]) => ({
    x,
    y,
    u,
    u_a,
    u_b: "0.02",
  }));
  const execution = executed(
    draftOf(["a", "b"], { intercept: true, evaluateAt: ["35"] }),
    rows,
  );
  const fit = fitOf(execution);
  const figure = (value: string | undefined, leading: string) =>
    expect(value?.slice(0, leading.length)).toBe(leading);

  it("adds s = √(Σv²/ν) to each point's own uncertainty and fits again with the shared influences stated", () => {
    figure(fit.refit?.firstChiSquared, "16.1674046605948544740405");
    figure(fit.refit?.standardDeviation, "0.1321992259313306942792");
    figure(fit.residualSumOfSquares, "2.44444667618995585197830");
    figure(fit.parameters[0]?.value, "-0.0368964826522151624820");
    figure(fit.parameters[0]?.standardUncertainty, "0.1488471851630434914669");
    figure(fit.parameters[1]?.value, "0.00909538398878567908733");
    figure(fit.parameters[1]?.standardUncertainty, "0.00465137039145501343887");
  });

  it("enlarges the scatter's part of each value by t(3)/z, so k differs between the points", () => {
    figure(fit.refit?.studentFactor, "3.306829");
    expect(fit.predictions).toHaveLength(6);
    const expected = [
      ["3.153945059992506", "0.348974092680997"],
      ["3.076475472194686", "0.2510113012581837"],
      ["2.914003639024908", "0.214102072273371"],
      ["2.881136026483470", "0.265107505249853"],
      ["2.931702344099087", "0.369233732645697"],
      ["2.875776386217062", "0.229912341657257"],
    ];
    expected.forEach(([k = "", expanded = ""], index) => {
      figure(fit.predictions[index]?.coverageFactor, k);
      figure(fit.predictions[index]?.expandedUncertainty, expanded);
    });
  });
});

describe("what a shared quantity may be related to", () => {
  const codes = (draft: MethodDraft) => {
    const result = compileMethodDraft(draft, { engine });
    return result.ok ? [] : result.diagnostics.map((item) => item.code);
  };
  const correlation = (a: string, b: string): ModelRelationship => ({
    kind: "correlation",
    between: [a, b],
    value: "0.5",
  });
  const rows = H1.slice(1).map((row) => ({
    ...row,
    u_a: row.u_ref,
    u_b: "0.0001",
  }));

  it("carries a correlation between two shared quantities into the fit", () => {
    const apart = fitOf(executed(draftOf(["a", "b"]), rows));
    const together = fitOf(
      executed(draftOf(["a", "b"], {}, [correlation("a", "b")]), rows),
    );
    expect(Number(together.parameters[0]?.standardUncertainty)).toBeGreaterThan(
      Number(apart.parameters[0]?.standardUncertainty),
    );
  });

  it("refuses a relationship with a quantity that is not shared, and a covariance, which is not one number at every point", () => {
    expect(
      codes(
        draftOf(["a", "b"], { sharedQuantities: ["a"] }, [
          correlation("a", "b"),
        ]),
      ),
    ).toContain("CURVE_FIT_SHARED_QUANTITY_RELATED");
    expect(
      codes(
        draftOf(["a", "b"], {}, [
          { kind: "covariance", between: ["a", "b"], value: "0.000001" },
        ]),
      ),
    ).toContain("CURVE_FIT_SHARED_QUANTITY_RELATED");
  });
});
