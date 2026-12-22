import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";

import { forceIndicationTemplate } from "./templates/force-indication";

const loaded = await loadMathEngine();

type Printed = {
  kilonewtons: number;
  meanError: string;
  wRep: string;
  wRes: string;
  wCal: string;
  wC: string;
  W: string;
};

const ANNEX_B: readonly Printed[] = [
  {
    kilonewtons: 2,
    meanError: "0.44",
    wRep: "0.024",
    wRes: "0.204",
    wCal: "0.160",
    wC: "0.267",
    W: "0.534",
  },
  {
    kilonewtons: 3,
    meanError: "0.55",
    wRep: "0.125",
    wRes: "0.136",
    wCal: "0.107",
    wC: "0.221",
    W: "0.442",
  },
  {
    kilonewtons: 4,
    meanError: "0.67",
    wRep: "0.119",
    wRes: "0.102",
    wCal: "0.089",
    wC: "0.189",
    W: "0.379",
  },
  {
    kilonewtons: 5,
    meanError: "0.51",
    wRep: "0.155",
    wRes: "0.082",
    wCal: "0.081",
    wC: "0.201",
    W: "0.403",
  },
  {
    kilonewtons: 6,
    meanError: "0.44",
    wRep: "0.137",
    wRes: "0.068",
    wCal: "0.075",
    wC: "0.180",
    W: "0.360",
  },
  {
    kilonewtons: 7,
    meanError: "0.55",
    wRep: "0.019",
    wRes: "0.058",
    wCal: "0.071",
    wC: "0.110",
    W: "0.220",
  },
  {
    kilonewtons: 8,
    meanError: "0.51",
    wRep: "0.088",
    wRes: "0.051",
    wCal: "0.068",
    wC: "0.135",
    W: "0.270",
  },
  {
    kilonewtons: 9,
    meanError: "0.54",
    wRep: "0.048",
    wRes: "0.045",
    wCal: "0.065",
    wC: "0.109",
    W: "0.219",
  },
  {
    kilonewtons: 10,
    meanError: "0.52",
    wRep: "0.057",
    wRes: "0.041",
    wCal: "0.063",
    wC: "0.111",
    W: "0.222",
  },
];

const PRINTED_ONE_DIGIT_BELOW_THE_ANNEX_A_EQUATION: Readonly<
  Record<number, number>
> = { 4: 0.08975, 10: 0.0635 };

function referenceUncertainty(kilonewtons: number): number {
  return kilonewtons < 3.2 ? 6.4 : (92 * kilonewtons + 350) / 100;
}

function reading(newtons: number, percent: number): number {
  return Number((newtons * (1 + percent / 100)).toFixed(10));
}

function rowOf(point: Printed) {
  const newtons = point.kilonewtons * 1000;
  const mean = Number(point.meanError);
  const spread = Number(point.wRep);
  return {
    valor_referencia: newtons,
    incerteza_referencia: referenceUncertainty(point.kilonewtons),
    k_referencia: 2,
    resolucao_zero: 10,
    resolucao: 10,
    u_aproximacao: 0,
    leitura_1: reading(newtons, mean + spread),
    leitura_2: reading(newtons, mean + spread),
    leitura_3: reading(newtons, mean - 2 * spread),
  };
}

function fixed3(value: number): string {
  return (Math.round(value * 1000 + 1e-9) / 1000).toFixed(3);
}

describe("the force budget on EURAMET cg-4 v3.0 Annex B, the testing machine verified with the instrument of Annex A", () => {
  const compiled = compileMethodDraft(forceIndicationTemplate.buildDraft(), {
    engine: loaded,
  });
  const execution = compiled.ok
    ? executeCompiledMethod(
        compiled.method,
        {
          inputs: {
            pontos_forca: ANNEX_B.map(rowOf),
            deriva_padrao: 0.1,
            coef_temperatura_padrao: 0.01,
            diferenca_temperatura: 0.5,
          },
        },
        { engine: loaded },
      )
    : null;
  const model = execution?.measurementModelResults.find(
    (entry) => entry.key === "erro_forca",
  );
  const rows = model && Array.isArray(model.result) ? model.result : [];

  const relative = (index: number, symbols: readonly string[]) => {
    const newtons = (ANNEX_B[index]?.kilonewtons ?? 0) * 1000;
    const variance = symbols.reduce((sum, symbol) => {
      const line = rows[index]?.budget.find((entry) => entry.symbol === symbol);
      const contribution =
        Number(line?.sensitivity) * Number(line?.standardUncertainty);
      return sum + contribution * contribution;
    }, 0);
    return (Math.sqrt(variance) / newtons) * 100;
  };

  it("evaluates the nine forces of the guide", () => {
    expect(compiled.ok).toBe(true);
    expect(execution?.ok).toBe(true);
    expect(rows).toHaveLength(9);
  });

  ANNEX_B.forEach((point, index) => {
    describe(`${point.kilonewtons} kN`, () => {
      it("carries the guide's mean error and repeatability", () => {
        const newtons = point.kilonewtons * 1000;
        expect(((Number(rows[index]?.value) / newtons) * 100).toFixed(2)).toBe(
          point.meanError,
        );
        expect(fixed3(relative(index, ["F_i"]))).toBe(point.wRep);
      });

      it("states the resolution, temperature and drift contributions as the guide prints them", () => {
        expect(fixed3(relative(index, ["dF_res_zero", "dF_res_carga"]))).toBe(
          point.wRes,
        );
        expect(fixed3(relative(index, ["dF_temperatura"]))).toBe("0.003");
        expect(fixed3(relative(index, ["dF_deriva"]))).toBe("0.058");
      });

      it("states the transfer standard's calibration contribution from the Annex A equation, ten times wider, where the guide prints one digit lower at 4 and 10 kN", () => {
        const equation =
          PRINTED_ONE_DIGIT_BELOW_THE_ANNEX_A_EQUATION[point.kilonewtons];
        const value = relative(index, ["F_ref"]);
        if (equation === undefined) {
          expect(fixed3(value)).toBe(point.wCal);
        } else {
          expect(Math.abs(value - equation)).toBeLessThan(1e-12);
          expect(Number(fixed3(value)) - Number(point.wCal)).toBeCloseTo(
            0.001,
            12,
          );
        }
      });

      it("combines to the printed w_c and W = 2·w_c, within the rounding of the printed repeatability", () => {
        const newtons = point.kilonewtons * 1000;
        const combined =
          (Number(rows[index]?.combinedStandardUncertainty) / newtons) * 100;
        const repeatability = Number(point.wRep);
        const others = combined * combined - repeatability * repeatability;
        const at = (w: number) => Math.sqrt(others + w * w);
        const low = at(repeatability - 0.0005);
        const high = at(repeatability + 0.0005);
        expect(Number(point.wC)).toBeGreaterThanOrEqual(Number(fixed3(low)));
        expect(Number(point.wC)).toBeLessThanOrEqual(Number(fixed3(high)));
        expect(Number(point.W)).toBeGreaterThanOrEqual(Number(fixed3(2 * low)));
        expect(Number(point.W)).toBeLessThanOrEqual(Number(fixed3(2 * high)));
      });
    });
  });

  it("takes k from Student's t at ν_eff, which is 2.00 where the guide's repeatability is small and larger where it dominates", () => {
    expect(Number(rows[0]?.coverageFactor).toFixed(2)).toBe("2.00");
    expect(Number(rows[3]?.coverageFactor)).toBeGreaterThan(2.1);
  });
});
