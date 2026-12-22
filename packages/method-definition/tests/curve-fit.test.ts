import { describe, expect, it } from "vitest";
import { roundsToWrittenFigure } from "@calibra-facil/shared/decimal";

import {
  compileMethodDraft,
  executeCompiledMethod,
  type MethodCurveFit,
  type MethodDraft,
} from "../src";
import { engine } from "./support";

const READINGS = [
  "21.521",
  "22.012",
  "22.512",
  "23.003",
  "23.507",
  "23.999",
  "24.513",
  "25.002",
  "25.503",
  "26.010",
  "26.511",
];
const CORRECTIONS = [
  "-0.171",
  "-0.169",
  "-0.166",
  "-0.159",
  "-0.164",
  "-0.165",
  "-0.156",
  "-0.157",
  "-0.159",
  "-0.161",
  "-0.160",
];

const THERMOMETER_FIT: MethodCurveFit = {
  key: "curva",
  label: "Correção do termômetro",
  tableKey: "pontos",
  x: { kind: "column", columnKey: "t" },
  y: { kind: "formula", key: "correcao" },
  uncertainty: "residuals",
  degree: 1,
  intercept: true,
  center: "20",
  evaluateAt: ["30"],
  coverageProbability: "0.95",
  degreesOfFreedomRule: "fractional",
  outputUnit: "°C",
};

function thermometer(fit: Partial<MethodCurveFit> = {}): MethodDraft {
  return {
    id: "termometro",
    version: 1,
    status: "draft",
    name: "Termômetro",
    inputs: [
      {
        kind: "table",
        key: "pontos",
        label: "Pontos",
        columns: [
          { key: "t", label: "t", type: "number", unit: "°C" },
          { key: "b", label: "b", type: "number", unit: "°C" },
        ],
        required: true,
      },
    ],
    formulas: [
      {
        key: "correcao",
        label: "Correção",
        expression: "b",
        scope: { kind: "table_row", tableKey: "pontos" },
        required: true,
      },
    ],
    measurementModels: [],
    curveFits: [{ ...THERMOMETER_FIT, ...fit }],
    acceptanceCriteria: [],
    previewScenarios: [],
    metadata: {},
  };
}

const ROWS = READINGS.map((t, index) => ({ t, b: CORRECTIONS[index] }));

function codesOf(draft: MethodDraft): string[] {
  const result = compileMethodDraft(draft, { engine });
  return result.ok ? [] : result.diagnostics.map((item) => item.code);
}

describe("a fitted curve over the rows of a calibration-points table", () => {
  it("GUM H.3: the thermometer's corrections, a straight line about t0 = 20 °C with the uncertainty from the residuals, reproduce Table H.6 and the predicted correction at 30 °C", () => {
    const compiled = compileMethodDraft(thermometer(), { engine });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: { pontos: ROWS } },
      { engine },
    );
    expect(execution.diagnostics).toEqual([]);
    const [fit] = execution.fitResults ?? [];
    const [y1, y2] = fit?.parameters ?? [];
    expect(y1?.power).toBe(0);
    expect(roundsToWrittenFigure(y1?.value ?? "", "-0.1712")).toBe(true);
    expect(roundsToWrittenFigure(y1?.standardUncertainty ?? "", "0.0029")).toBe(
      true,
    );
    expect(roundsToWrittenFigure(y2?.value ?? "", "0.00218")).toBe(true);
    expect(
      roundsToWrittenFigure(fit?.correlation[0]?.[1] ?? "", "-0.930"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(fit?.residualStandardDeviation ?? "", "0.0035"),
    ).toBe(true);
    expect(fit?.degreesOfFreedom).toBe("9");
    expect(fit?.consistent).toBeNull();
    const at30 = fit?.predictions.find((prediction) => !prediction.atPoint);
    expect(at30?.x).toBe("30");
    expect(roundsToWrittenFigure(at30?.value ?? "", "-0.1494")).toBe(true);
    expect(
      roundsToWrittenFigure(at30?.standardUncertainty ?? "", "0.0041"),
    ).toBe(true);
    expect(
      fit?.predictions.filter((prediction) => prediction.atPoint),
    ).toHaveLength(11);
    expect(execution.calls.at(-1)).toMatchObject({
      op: "curve.fit",
      inputFingerprint: fit?.inputFingerprint,
      resultFingerprint: fit?.resultFingerprint,
    });
  });

  it("leaves out a row whose y could not be evaluated, says so, and fits the others", () => {
    const compiled = compileMethodDraft(thermometer(), { engine });
    if (!compiled.ok) throw new Error("compile");
    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: { pontos: [...ROWS, { t: "27" }] } },
      { engine },
    );
    expect(execution.diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: "CURVE_FIT_POINTS_LEFT_OUT",
          severity: "warning",
          details: { rows: "12" },
        }),
      ]),
    );
    expect(execution.fitResults?.[0]?.points).toHaveLength(11);
  });

  it("refuses points that do not determine the parameters as the engine's singular design, at the fit", () => {
    const compiled = compileMethodDraft(thermometer({ degree: 2 }), { engine });
    if (!compiled.ok) throw new Error("compile");
    const execution = executeCompiledMethod(
      compiled.method,
      {
        inputs: {
          pontos: [
            { t: "20", b: "0.1" },
            { t: "20", b: "0.2" },
            { t: "25", b: "0.1" },
            { t: "25", b: "0.3" },
          ],
        },
      },
      { engine },
    );
    expect(execution.diagnostics).toEqual([
      expect.objectContaining({
        code: "CURVE_FIT_FAILED",
        severity: "error",
        engine: expect.objectContaining({ code: "ERR_SINGULAR_DESIGN" }),
      }),
    ]);
    expect(execution.calls.at(-1)).toMatchObject({
      op: "curve.fit",
      refused: { code: "ERR_SINGULAR_DESIGN" },
    });
  });

  it("the compiler refuses a fit it cannot make, each with its own code: no default degree, no silent choice of weights", () => {
    expect(codesOf(thermometer({ tableKey: "outra" }))).toContain(
      "CURVE_FIT_TABLE_UNKNOWN",
    );
    expect(
      codesOf(thermometer({ x: { kind: "column", columnKey: "z" } })),
    ).toContain("CURVE_FIT_SOURCE_UNKNOWN");
    expect(codesOf(thermometer({ uncertainty: "stated" }))).toContain(
      "CURVE_FIT_STATED_REQUIRES_MODEL",
    );
    expect(codesOf(thermometer({ degree: 0, intercept: false }))).toContain(
      "CURVE_FIT_DEGREE_INVALID",
    );
    expect(codesOf(thermometer({ degree: 11 }))).toContain(
      "CURVE_FIT_DEGREE_INVALID",
    );
    expect(codesOf(thermometer({ sharedQuantities: ["m_ref"] }))).toContain(
      "CURVE_FIT_SHARED_QUANTITY_UNKNOWN",
    );
    expect(codesOf(thermometer({ key: "correcao" }))).toContain(
      "DUPLICATE_METHOD_KEY",
    );
  });

  it("the fit enters the method's fingerprint: another degree is another method", () => {
    const first = compileMethodDraft(thermometer(), { engine });
    const second = compileMethodDraft(thermometer({ degree: 2 }), { engine });
    if (!first.ok || !second.ok) throw new Error("compile");
    expect(first.method.methodFingerprint).not.toBe(
      second.method.methodFingerprint,
    );
    expect(first.method.curveFits?.[0]).toMatchObject({
      key: "curva",
      center: "20",
      evaluateAt: ["30"],
      coverageProbability: "0.95",
      sharedQuantities: [],
    });
  });
});
