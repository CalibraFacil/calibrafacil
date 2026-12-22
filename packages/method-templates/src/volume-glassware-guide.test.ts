import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
  type MethodDraft,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";
import {
  parseDecimal,
  plainDecimalText,
  roundToSignificantDigits,
} from "@calibra-facil/shared/decimal";

import { volumeGlasswareTemplate } from "./templates/volume-glassware";

const loaded = await loadMathEngine();

function significant(value: unknown, digits: number): string {
  const exact =
    typeof value === "string"
      ? parseDecimal(value)
      : typeof value === "number"
        ? parseDecimal(String(value))
        : null;
  if (exact === null) throw new Error(`not decimal text: ${String(value)}`);
  return plainDecimalText(roundToSignificantDigits(exact, digits, "half-even"));
}

function withGuideRepeatability(draft: MethodDraft): MethodDraft {
  return {
    ...draft,
    inputs: draft.inputs.map((input) =>
      input.kind === "table" && input.key === "determinacoes"
        ? { ...input, minRows: 1 }
        : input,
    ),
    formulas: draft.formulas.filter(
      (formula) =>
        formula.key !== "desvio_v0" && formula.key !== "n_enchimentos",
    ),
    pooledRepeatabilities: [
      {
        key: "cg19_exemplo_1",
        label: "s(V₀) of the ten fills of EURAMET cg-19 v4.1 Example 1",
        unit: "mL",
        standardDeviation: "0.044",
        degreesOfFreedom: "9",
        basis: "EURAMET cg-19 v4.1, Table 1 and 7.1.1.9",
      },
    ],
    measurementModels: draft.measurementModels.map((model) => ({
      ...model,
      quantities: model.quantities.map((quantity) =>
        quantity.symbol === "dv_rep"
          ? {
              symbol: "dv_rep",
              label: quantity.label,
              source: { kind: "constant", value: 0 },
              unit: "mL",
              uncertainty: {
                kind: "typeA",
                pooled: "cg19_exemplo_1",
                averagedReadings: 10,
              },
            }
          : quantity,
      ),
    })),
  };
}

const EXAMPLE_1 = {
  ponto: [{ volume_nominal: "1000" }],
  determinacoes: [{ I_L: "1396.9505", I_E: "400", t_w: "19.11" }],
  t_a: "19.31",
  amplitude_t_w: "0",
  pureza_agua: "5",
  u_evaporacao: "0",
  rho_a: "0.0012",
  rho_b: "8.0",
  gamma: "0.00001",
  u_balanca: "0.0009",
  u_termometro: "0.0045",
  u_rho_a: "0.00000176",
  u_rho_b: "0.03",
  gamma_semiamplitude: "0.0000005",
  menisco_semiamplitude: "0.015",
};

describe("the volume budget on EURAMET cg-19 v4.1 Example 1, the 1000 mL flask, with the guide's data as printed", () => {
  const compiled = compileMethodDraft(
    withGuideRepeatability(volumeGlasswareTemplate.buildDraft()),
    { engine: loaded },
  );
  const execution = compiled.ok
    ? executeCompiledMethod(
        compiled.method,
        { inputs: EXAMPLE_1 },
        { engine: loaded },
      )
    : null;
  const model = execution?.measurementModelResults.find(
    (entry) => entry.key === "volume_v0",
  );
  const [row] = model && Array.isArray(model.result) ? model.result : [];
  const contribution = (symbol: string) => {
    const line = row?.budget.find((entry) => entry.symbol === symbol);
    return Number(line?.sensitivity) * Number(line?.standardUncertainty);
  };

  it("evaluates the guide's Table 1, its averages as one row and its s(V₀) of ten fills as the method's declared repeatability (the guide does not print the fills)", () => {
    expect(
      compiled.ok,
      JSON.stringify(compiled.ok ? [] : compiled.diagnostics),
    ).toBe(true);
    expect(execution?.ok, JSON.stringify(execution?.diagnostics)).toBe(true);
    expect(row).toBeDefined();
  });

  it("states u, ν_eff and U as Table 2 prints them", () => {
    expect(significant(row?.combinedStandardUncertainty, 2)).toBe("0.017");
    expect(Math.trunc(Number(row?.effectiveDegreesOfFreedom))).toBe(19);
    expect(significant(row?.expandedUncertainty, 2)).toBe("0.036");
  });

  it("states the contributions that map one to one onto Table 2; u(ρ_B) is 0.03 g/mL as 7.1.1.5 computes it (0.06/2), which gives 0.00056 mL where Table 2, from 0.0346 g/mL, prints 0.00065 mL", () => {
    const mass = Math.hypot(contribution("I_L"), contribution("I_E"));
    expect(significant(mass, 2)).toBe("0.0013");
    expect(significant(Math.abs(contribution("rho_a")), 2)).toBe("0.0015");
    expect(significant(Math.abs(contribution("rho_b")), 2)).toBe("0.00056");
    expect(significant(Math.abs(contribution("gamma")), 2)).toBe("0.00026");
    expect(significant(Math.abs(contribution("dv_men")), 3)).toBe("0.00866");
    expect(significant(Math.abs(contribution("dv_rep")), 2)).toBe("0.014");
  });

  it("differs from the guide's volume and k for reasons in the guide, not in the model", () => {
    expect(significant(row?.value, 7)).toBe("999.6224");
    expect(significant(row?.coverageFactor, 3)).toBe("2.14");
  });
});

describe("the template's own example: a 10 mL pipette, three fills", () => {
  const scenario = volumeGlasswareTemplate.previewScenarios[0];
  const compiled = compileMethodDraft(volumeGlasswareTemplate.buildDraft(), {
    engine: loaded,
  });
  const execution =
    compiled.ok && scenario
      ? executeCompiledMethod(
          compiled.method,
          { inputs: scenario.inputs },
          { engine: loaded },
        )
      : null;
  const [row] = (() => {
    const model = execution?.measurementModelResults.find(
      (entry) => entry.key === "volume_v0",
    );
    return model && Array.isArray(model.result) ? model.result : [];
  })();

  it("takes the mean of the fills and s(V₀)/√3 from their own spread: s 0.0069 mL, u(δV_rep) 0.0040 mL, ν 2, k 4.53, U 0.018 mL, where the old template printed U 0.036 mL for each fill", () => {
    expect(execution?.ok).toBe(true);
    expect(significant(execution?.outputs.desvio_v0, 2)).toBe("0.0069");
    expect(execution?.outputs.n_enchimentos).toBe("3");
    expect(
      significant(
        row?.budget.find((line) => line.symbol === "dv_rep")
          ?.standardUncertainty,
        2,
      ),
    ).toBe("0.0040");
    expect(significant(row?.value, 6)).toBe("10.0000");
    expect(row?.coverageDegreesOfFreedom).toBe("2");
    expect(significant(row?.coverageFactor, 3)).toBe("4.53");
    expect(significant(row?.expandedUncertainty, 2)).toBe("0.018");
  });

  it("refuses a single fill: the repeatability of the mean needs at least two", () => {
    if (!compiled.ok || !scenario) throw new Error("no template");
    const fills = scenario.inputs.determinacoes;
    if (!Array.isArray(fills)) throw new Error("no fills");
    const single = executeCompiledMethod(
      compiled.method,
      { inputs: { ...scenario.inputs, determinacoes: fills.slice(0, 1) } },
      { engine: loaded },
    );
    expect(single.ok).toBe(false);
    expect(single.diagnostics.map((item) => item.code)).toContain(
      "PREVIEW_TABLE_ROW_COUNT_BELOW_MIN",
    );
  });
});
