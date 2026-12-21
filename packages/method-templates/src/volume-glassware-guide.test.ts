import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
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

describe("the volume budget on EURAMET cg-19 v4.1 Example 1, the 1000 mL flask", () => {
  const scenario = volumeGlasswareTemplate.previewScenarios.find(
    (entry) => entry.key === "balao_1000mL_cg19",
  );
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
  const model = execution?.measurementModelResults.find(
    (entry) => entry.key === "volume_v0",
  );
  const [row] = model && Array.isArray(model.result) ? model.result : [];
  const contribution = (symbol: string) => {
    const line = row?.budget.find((entry) => entry.symbol === symbol);
    return Number(line?.sensitivity) * Number(line?.standardUncertainty);
  };

  it("evaluates the guide's data", () => {
    expect(compiled.ok).toBe(true);
    expect(execution?.ok).toBe(true);
    expect(row).toBeDefined();
  });

  it("states u, ν_eff and U as Table 2 prints them", () => {
    expect(significant(row?.combinedStandardUncertainty, 2)).toBe("0.017");
    expect(Math.trunc(Number(row?.effectiveDegreesOfFreedom))).toBe(19);
    expect(significant(row?.expandedUncertainty, 2)).toBe("0.036");
  });

  it("states the contributions that map one to one onto Table 2, to the two digits its own products of c and u agree on", () => {
    const mass = Math.hypot(contribution("I_L"), contribution("I_E"));
    expect(significant(mass, 2)).toBe("0.0013");
    expect(significant(Math.abs(contribution("rho_a")), 2)).toBe("0.0015");
    expect(significant(Math.abs(contribution("rho_b")), 2)).toBe("0.00065");
    expect(significant(Math.abs(contribution("gamma")), 2)).toBe("0.00026");
    expect(significant(Math.abs(contribution("dv_men")), 3)).toBe("0.00866");
    expect(significant(Math.abs(contribution("dv_rep")), 2)).toBe("0.014");
  });

  it("differs from the guide's volume and k for reasons in the guide, not in the model", () => {
    expect(significant(row?.value, 7)).toBe("999.6224");
    expect(significant(row?.coverageFactor, 3)).toBe("2.14");
  });
});
