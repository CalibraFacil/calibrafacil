import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
} from "@calibra-facil/method-definition";
import { loadMathEngine } from "@calibra-facil/math-engine";
import {
  parseDecimal,
  plainDecimalText,
  roundToFractionDigits,
} from "@calibra-facil/shared/decimal";

import { humidityMagnusTemplate } from "./templates/humidity-magnus";

const loaded = await loadMathEngine();

function fixed(value: unknown, digits: number): string {
  const exact =
    typeof value === "string"
      ? parseDecimal(value)
      : typeof value === "number"
        ? parseDecimal(String(value))
        : null;
  if (exact === null) throw new Error(`not decimal text: ${String(value)}`);
  return plainDecimalText(roundToFractionDigits(exact, digits, "half-even"));
}

function evaluate(scenarioKey: string) {
  const scenario = humidityMagnusTemplate.previewScenarios.find(
    (entry) => entry.key === scenarioKey,
  );
  const compiled = compileMethodDraft(humidityMagnusTemplate.buildDraft(), {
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
  const row = (key: string) => {
    const model = execution?.measurementModelResults.find(
      (entry) => entry.key === key,
    );
    const [first] = model && Array.isArray(model.result) ? model.result : [];
    return first;
  };
  return { compiled, execution, row };
}

describe("the humidity budget on DKD-R 5-8 Appendix A, the calibration in a climatic chamber at 80 % and 20 °C", () => {
  const { compiled, execution, row } = evaluate("camara_80ur_dkd_r_5_8");

  it("evaluates the guide's data through four linked models", () => {
    expect(compiled.ok).toBe(true);
    expect(execution?.ok).toBe(true);
    for (const key of [
      "temperatura_gas",
      "ponto_orvalho_camara",
      "ur_camara",
      "erro_ur",
    ]) {
      expect(row(key)).toBeDefined();
    }
  });

  it("states the gas temperature and its uncertainty as Table 4 prints them", () => {
    expect(Number(fixed(row("temperatura_gas")?.value, 3))).toBe(19.94);
    expect(fixed(row("temperatura_gas")?.combinedStandardUncertainty, 3)).toBe(
      "0.135",
    );
  });

  it("states the dew point and its uncertainty as Table 5 prints them", () => {
    expect(fixed(row("ponto_orvalho_camara")?.value, 3)).toBe("16.248");
    expect(
      fixed(row("ponto_orvalho_camara")?.combinedStandardUncertainty, 3),
    ).toBe("0.084");
  });

  it("states the reference humidity and its uncertainty as Table 6 prints them", () => {
    expect(fixed(row("ur_camara")?.value, 2)).toBe("79.28");
    expect(fixed(row("ur_camara")?.combinedStandardUncertainty, 2)).toBe(
      "0.79",
    );
  });

  it("states the error of indication, u and U as Table 7 prints them, with k = 2.00", () => {
    const result = row("erro_ur");
    expect(fixed(result?.value, 1)).toBe("0.6");
    expect(fixed(result?.combinedStandardUncertainty, 2)).toBe("0.84");
    expect(Number(fixed(result?.coverageFactor, 2))).toBe(2);
    expect(fixed(result?.expandedUncertainty, 1)).toBe("1.7");
  });

  it("propagates the instrument's self-heating by the humidity's sensitivity to temperature, 0.28 % as Table 7 prints it", () => {
    const line = row("erro_ur")?.budget.find(
      (entry) => entry.symbol === "dT_sht_x",
    );
    const contribution = Math.abs(
      Number(line?.sensitivity) * Number(line?.standardUncertainty),
    );
    expect(contribution.toFixed(2)).toBe("0.28");
  });
});

describe("the same chamber point with three readings of the instrument", () => {
  const { row } = evaluate("camara_80ur_tres_leituras");

  it("takes k from Student's t at ν_eff instead of 2", () => {
    const result = row("erro_ur");
    expect(Number(result?.effectiveDegreesOfFreedom)).toBeLessThan(20);
    expect(Number(result?.coverageFactor)).toBeGreaterThan(2.2);
  });
});

describe("a dew point below 0 °C (DKD-R 5-8 5.3.3): the mirror carries dew or frost, and the reference humidity takes the equation of that phase (Hardy 1998, equations 2 and 3)", () => {
  const compiled = compileMethodDraft(humidityMagnusTemplate.buildDraft(), {
    engine: loaded,
  });
  const scenario = humidityMagnusTemplate.previewScenarios[0];
  const rows = scenario?.inputs.pontos_umidade;
  if (!compiled.ok || !Array.isArray(rows)) throw new Error("no template");
  const at = (layer: number) =>
    executeCompiledMethod(
      compiled.method,
      {
        inputs: {
          ...scenario?.inputs,
          camada_espelho: layer,
          pontos_umidade: [
            {
              ...rows[0],
              ur_nominal: 20,
              ponto_orvalho: -3.6,
              leitura_ur: 20.3,
            },
          ],
        },
      },
      { engine: loaded },
    );

  it("is refused without the phase, with a sentence that says what to state", () => {
    const execution = at(0);
    expect(execution.ok).toBe(false);
    expect(
      execution.diagnostics.find(
        (item) => item.code === "BLOCKING_ACCEPTANCE_CRITERION_FAILED",
      )?.message,
    ).toContain("informe se o espelho tinha orvalho");
  });

  it("over supercooled dew, 20.198 %rh, as before", () => {
    const execution = at(1);
    expect(execution.ok, JSON.stringify(execution.diagnostics)).toBe(true);
    expect(fixed(execution.outputs.ur_referencia?.[0], 3)).toBe("20.198");
  });

  it("over frost, 19.513 %rh: e_i(T_f)/e_w(T) by Hardy's equation over ice, 0.69 %rh lower, larger than the printed U of 0.44 %rh", () => {
    const execution = at(2);
    expect(execution.ok, JSON.stringify(execution.diagnostics)).toBe(true);
    expect(fixed(execution.outputs.ur_referencia?.[0], 3)).toBe("19.513");
    const model = execution.measurementModelResults.find(
      (entry) => entry.key === "ur_camara",
    );
    const [row] = model && Array.isArray(model.result) ? model.result : [];
    expect(fixed(row?.value, 2)).toBe("19.51");
  });

  it("refuses a phase that is neither 1 nor 2", () => {
    const execution = at(3);
    expect(execution.ok).toBe(false);
    expect(
      execution.diagnostics.some(
        (item) =>
          item.code === "BLOCKING_ACCEPTANCE_CRITERION_FAILED" &&
          item.message.includes("1 (orvalho, água) ou 2 (geada, gelo)"),
      ),
    ).toBe(true);
  });

  it("leaves a dew point above 0 °C over water whatever the statement", () => {
    const above = executeCompiledMethod(
      compiled.method,
      { inputs: { ...scenario?.inputs, camada_espelho: 2 } },
      { engine: loaded },
    );
    expect(fixed(above.outputs.ur_referencia?.[0], 2)).toBe("79.28");
  });
});
