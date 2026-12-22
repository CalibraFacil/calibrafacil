import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
  type CompiledMethod,
  type MethodDraft,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";
import {
  compareDecimals,
  roundsToWrittenFigure,
  toExactDecimal,
} from "@calibra-facil/shared/decimal";

import { TEMPLATE_REGISTRY } from "./index";

const engine = await loadMathEngine();
const template = TEMPLATE_REGISTRY["weighing-instrument"];

function compiled(edit: (draft: MethodDraft) => void = () => {}) {
  const draft = template.buildDraft();
  edit(draft);
  const result = compileMethodDraft(draft, { engine });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.method;
}

const LOADS = [
  {
    carga_nominal: 100,
    m_ref: 99.999988,
    indicacao: 100.01,
    incerteza_padrao: 0.000165,
    u_empuxo: 0.00089,
    deriva: 0.000194,
  },
  {
    carga_nominal: 200,
    m_ref: 200,
    indicacao: 200.01,
    incerteza_padrao: 0.00031,
    u_empuxo: 0.00178,
    deriva: 0.000388,
  },
  {
    carga_nominal: 500,
    m_ref: 500.00006,
    indicacao: 500.01,
    incerteza_padrao: 0.000827,
    u_empuxo: 0.00445,
    deriva: 0.000969,
  },
  {
    carga_nominal: 1000,
    m_ref: 999.99988,
    indicacao: 1000,
    incerteza_padrao: 0.00165,
    u_empuxo: 0.0089,
    deriva: 0.00194,
  },
  {
    carga_nominal: 2000,
    m_ref: 2000,
    indicacao: 2000.01,
    incerteza_padrao: 0.0031,
    u_empuxo: 0.0178,
    deriva: 0.00388,
  },
];

function worksheet(indications: readonly number[]) {
  return {
    pontos_pesagem: LOADS.map((load, index) => ({
      ...load,
      indicacao: indications[index] ?? load.indicacao,
      k_referencia: 2,
      resolucao: 0.01,
    })),
    repetibilidade: [
      {
        carga: "2000 g",
        leitura_1: 2000.02,
        leitura_2: 2000.01,
        leitura_3: 2000.01,
        leitura_4: 2000.01,
        leitura_5: 2000.01,
      },
    ],
    excentricidade: [
      { posicao: "2", indicacao: 1000.01 },
      { posicao: "3", indicacao: 1000.01 },
      { posicao: "4", indicacao: 1000.02 },
      { posicao: "5", indicacao: 1000.01 },
    ],
    indicacao_centro: 1000.01,
    carga_excentricidade: 1000,
  };
}

const SEED_JOB = worksheet(LOADS.map((load) => load.indicacao));

function fitOf(method: CompiledMethod, inputs: Record<string, unknown>) {
  const execution = executeCompiledMethod(method, { inputs }, { engine });
  const [fit] = execution.fitResults ?? [];
  if (!fit) throw new Error(JSON.stringify(execution.diagnostics));
  return { execution, fit };
}

function figure(value: string | undefined, written: string) {
  expect(roundsToWrittenFigure(value ?? "", written)).toBe(true);
}

function atMost(left: string, right: string): boolean {
  const a = toExactDecimal(left);
  const b = toExactDecimal(right);
  if (a === null || b === null) throw new Error(`${left} ${right}`);
  return compareDecimals(a, b) <= 0;
}

describe("a weighing approximation whose points scatter more than their stated uncertainties explain is fitted again, as EURAMET cg-18 v4.0 C2.2.2.2 does", () => {
  const method = compiled();

  it("the demo seed's calibration that CI's approval refused (3200 g, d = 0,01 g, five loads): χ² = 5,170 for ν = 4; s_fit = √(Σv²/ν) = 0,008985 g, each u(E) combined with it, the refit's χ² = 1,902; every figure as an independent computation in exact fractions gives it, to 30 significant digits", () => {
    const { execution, fit } = fitOf(method, SEED_JOB);
    expect(fit.points.map((point) => [point.x, point.y])).toEqual([
      ["100.01", "0.010012"],
      ["200.01", "0.01"],
      ["500.01", "0.00994"],
      ["1000", "0.00012"],
      ["2000.01", "0.01"],
    ]);
    expect(fit.consistent).toBe(false);
    const refit = fit.refit;
    if (!refit) throw new Error("not refitted");
    figure(refit.firstChiSquared, "5.16995528429838227328869354090");
    figure(refit.standardDeviation, "0.00898468608444182308642622262008");
    figure(refit.chiSquared, "1.90210798283829015415088634352");
    expect(fit.residualSumOfSquares).toBe(refit.chiSquared);
    [
      "0.0108759391450483885034156938941",
      "0.0109985100674347040636033025759",
      "0.0118220614369968998734221807289",
      "0.0143829670919909940487102827337",
      "0.0217941632255854810216798227854",
    ].forEach((written, index) =>
      figure(fit.points[index]?.refitStandardUncertainty, written),
    );
    const [a1] = fit.parameters;
    figure(a1?.value, "0.00000667860252425629168847534507493");
    figure(a1?.fitStandardUncertainty, "0.00000804272073728819806301865011096");
    figure(fit.sharedSensitivity?.[0], "0.00000900549092010220421146655525822");
    figure(a1?.standardUncertainty, "0.0000120741137799032215696656473124");
    const at1000 = fit.predictions[3];
    figure(at1000?.value, "0.00667860252425629168847534507493");
    figure(at1000?.standardUncertainty, "0.0120741137799032215696656473124");
    expect(refit.firstInputFingerprint).not.toBe(fit.inputFingerprint);
    expect(execution.calls.map((call) => call.op)).toContain("curve.fit");
    expect(execution.diagnostics).toEqual([
      expect.objectContaining({
        code: "CURVE_FIT_SCATTER_ADDED",
        severity: "info",
        details: {
          chiSquared: refit.firstChiSquared,
          degreesOfFreedom: "4",
          standardDeviation: refit.standardDeviation,
          unit: "g",
        },
      }),
    ]);
  });

  it("the shared reference masses are added back once, from each point's own u(E) and share, through the refit's weights: g = U(â)·Σ x·u(E)·√share / (u²(E) + s²)", () => {
    const { fit } = fitOf(method, SEED_JOB);
    const [a1] = fit.parameters;
    const fitted = Number(a1?.fitStandardUncertainty);
    const g = Number(fit.sharedSensitivity?.[0]);
    const recomputed =
      fitted ** 2 *
      fit.points.reduce(
        (sum, point) =>
          sum +
          (Number(point.x) *
            Number(point.standardUncertainty) *
            Math.sqrt(Number(point.sharedVariance))) /
            Number(point.refitStandardUncertainty) ** 2,
        0,
      );
    expect(g / recomputed).toBeCloseTo(1, 12);
    expect(Number(a1?.standardUncertainty) ** 2).toBeCloseTo(
      fitted ** 2 + g ** 2,
      24,
    );
  });

  it("leaves a fit whose condition holds at once as it was: H1 (χ² 0,298 for ν = 3) has no refit", () => {
    const h1 = template.previewScenarios.find(
      (scenario) => scenario.key === "aproximacao_h1",
    );
    if (!h1) throw new Error("no H1");
    const { execution, fit } = fitOf(method, h1.inputs);
    expect(fit.consistent).toBe(true);
    expect(fit.refit).toBeUndefined();
    expect(fit.points.every((point) => !point.refitStandardUncertainty)).toBe(
      true,
    );
    expect(execution.diagnostics).toEqual([]);
  });
});

function randomGenerator(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296;
  };
  return {
    normal(sd: number) {
      return (
        sd * Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next())
      );
    },
  };
}

function randomIndications(seed: number): number[] {
  const random = randomGenerator(seed);
  const spread = 0.004 * (1 + (seed % 5));
  const slope = random.normal(0.00001);
  return LOADS.map((load) => {
    const value = load.m_ref * (1 + slope) + random.normal(spread);
    return Number((Math.round(value / 0.01) * 0.01).toFixed(2));
  });
}

describe("after the refit the condition χ² ≤ ν holds, on any data: the refit's minimum is at most the first residuals under the new weights, Σv²/(u² + s²) < Σv²/s² = ν", () => {
  it.each([
    ["a straight line through zero", () => {}],
    [
      "a parabola with its constant term",
      (draft: MethodDraft) => {
        const [fit] = draft.curveFits ?? [];
        if (fit) Object.assign(fit, { degree: 2, intercept: true });
      },
    ],
  ] as const)(
    "%s, over 150 random worksheets",
    (_, edit) => {
      const method = compiled(edit);
      let refitted = 0;
      for (let seed = 1; seed <= 150; seed += 1) {
        const { fit } = fitOf(method, worksheet(randomIndications(seed)));
        expect(
          atMost(fit.residualSumOfSquares, fit.residualDegreesOfFreedom),
        ).toBe(true);
        if (fit.refit === undefined) {
          expect(fit.consistent).toBe(true);
          continue;
        }
        refitted += 1;
        expect(
          atMost(fit.refit.firstChiSquared, fit.residualDegreesOfFreedom),
        ).toBe(false);
        expect(fit.refit.chiSquared).toBe(fit.residualSumOfSquares);
      }
      expect(refitted).toBeGreaterThan(30);
    },
    120_000,
  );
});

describe("a scattered fit over more than 64 points is refitted like any other", () => {
  it("200 points, the seed's five loads forty times: one refit, a prediction at every point, χ² within ν", () => {
    const method = compiled();
    const rows = SEED_JOB.pontos_pesagem;
    const points = Array.from({ length: 200 }, (_, index) => ({
      ...rows[index % rows.length],
    }));
    const { execution, fit } = fitOf(method, {
      ...SEED_JOB,
      pontos_pesagem: points,
    });
    expect(fit.refit).toBeDefined();
    expect(fit.predictions).toHaveLength(200);
    expect(fit.points.every((point) => point.refitStandardUncertainty)).toBe(
      true,
    );
    expect(atMost(fit.residualSumOfSquares, fit.residualDegreesOfFreedom)).toBe(
      true,
    );
    expect(
      execution.calls.filter((call) => call.op === "curve.fit"),
    ).toHaveLength(8);
  }, 120_000);
});
