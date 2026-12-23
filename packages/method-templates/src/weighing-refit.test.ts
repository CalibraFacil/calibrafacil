import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
  type CompiledMethod,
  type MethodDraft,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";
import { compareDecimals, toExactDecimal } from "@calibra-facil/shared/decimal";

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

function leading(value: string | undefined, digits: string) {
  expect(value?.slice(0, digits.length)).toBe(digits);
}

function atMost(left: string, right: string): boolean {
  const a = toExactDecimal(left);
  const b = toExactDecimal(right);
  if (a === null || b === null) throw new Error(`${left} ${right}`);
  return compareDecimals(a, b) <= 0;
}

describe("a weighing approximation whose points scatter more than their stated uncertainties explain is fitted again, as EURAMET cg-18 v4.0 C2.2.2.2 does", () => {
  const method = compiled();

  it("the demo seed's five loads (3200 g, d = 0,01 g): χ² = 6,565 for ν = 4; s_fit = √(Σv²/ν) = 0,007923 g, each point's own u combined with it, the refit's χ² = 2,479; every figure as an independent calculation gives it (mpmath, 60 digits)", () => {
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
    leading(refit.firstChiSquared, "6.5645652245033497513411190");
    leading(refit.standardDeviation, "0.0079225801099020270030227");
    leading(refit.chiSquared, "2.4787891221013555792304587");
    expect(fit.residualSumOfSquares).toBe(refit.chiSquared);
    const [a1] = fit.parameters;
    leading(a1?.value, "0.0000054478995321608362684590");
    leading(a1?.standardUncertainty, "0.000010231660156097506235256");
    const last = fit.predictions[4];
    leading(last?.value, "0.010895853543316994145280785");
    leading(last?.standardUncertainty, "0.020463422628796573445574852");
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

  it("the part of each value's uncertainty that comes from the scatter counts at its 4 degrees of freedom: k = 2,1175 and U = 0,0433 g at 2000 g, between the 2,00 of an uncertainty without it and the 2,87 of one that is all scatter", () => {
    const { fit } = fitOf(method, SEED_JOB);
    const last = fit.predictions[4];
    leading(fit.refit?.studentFactor, "2.8693");
    leading(last?.coverageFactor, "2.1175091852866430126471432");
    leading(last?.expandedUncertainty, "0.043331485378879286878921821");
  });

  it("leaves a fit whose condition holds at once as it was: H1 (χ² 1,061 for ν = 3) has no refit", () => {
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
    ).toHaveLength(2);
  }, 120_000);
});
