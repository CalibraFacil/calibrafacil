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

import { guideInputs } from "./mass-balance-h1.fixture";
import { buildDraft } from "./templates/mass-balance";

const loaded = await loadMathEngine();

function significant(value: unknown, digits: number): string {
  const exact = typeof value === "string" ? parseDecimal(value) : null;
  if (exact === null) throw new Error(`not decimal text: ${String(value)}`);
  return plainDecimalText(roundToSignificantDigits(exact, digits, "half-even"));
}

describe("the mass-balance budget on the data of EURAMET cg-18 v4.0 Appendix H1/A, option 1, as printed", () => {
  const compiled = compileMethodDraft(buildDraft({ methodId: 6, version: 1 }), {
    engine: loaded,
  });
  const execution = compiled.ok
    ? executeCompiledMethod(
        compiled.method,
        { inputs: guideInputs() },
        { engine: loaded },
      )
    : null;

  it("compiles and evaluates the guide's five loads", () => {
    expect(compiled.ok).toBe(true);
    expect(execution?.diagnostics).toEqual([]);
    expect(execution?.ok).toBe(true);
  });

  const before = execution?.measurementModelResults.find(
    (entry) => entry.key === "erro_indicacao_antes",
  );
  const rows = before && Array.isArray(before.result) ? before.result : [];
  const budgetOf = (index: number, symbol: string) =>
    rows[index]?.budget.find((line) => line.symbol === symbol)
      ?.standardUncertainty;

  it("takes the differences from the centre as cg-18 6.3-1 defines them, and the largest, 0.0002 g, as the guide's eccentricity test prints", () => {
    expect(execution?.outputs.desvio_excentricidade_antes).toEqual([
      "0",
      "-0.0002",
      "-0.0001",
      "0.0001",
      "-0.0001",
    ]);
    expect(execution?.outputs.maior_desvio_excentricidade_antes).toBe(
      "0.0002",
    );
  });

  it("states each contribution of the guide's table from the guide's data: the error, the rounding, the weights, the drift (D = 1.25 U), the buoyancy and the eccentricity of 7.1.1-10", () => {
    const published = [
      {
        error: "0",
        weights: "0",
        drift: "0",
        buoyancy: "0",
        eccentricity: "0",
      },
      {
        error: "0.0004",
        weights: "0.000015",
        drift: "0.000022",
        buoyancy: "0.000447",
        eccentricity: "0.000029",
      },
      {
        error: "0.0007",
        weights: "0.000025",
        drift: "0.000036",
        buoyancy: "0.000889",
        eccentricity: "0.000058",
      },
      {
        error: "0.001",
        weights: "0.00004",
        drift: "0.000058",
        buoyancy: "0.00133",
        eccentricity: "0.000087",
      },
      {
        error: "0.0013",
        weights: "0.000062",
        drift: "0.000089",
        buoyancy: "0.00196",
        eccentricity: "0.000127",
      },
    ];
    published.forEach((row, index) => {
      const nonzero = (value: unknown, digits: number) =>
        row.error === "0" ? value : significant(value, digits);
      expect(rows[index]?.value).toBe(row.error);
      expect(significant(budgetOf(index, "dI_dig0"), 2)).toBe("0.000029");
      expect(nonzero(budgetOf(index, "m_c"), 2)).toBe(row.weights);
      expect(nonzero(budgetOf(index, "dm_D"), 2)).toBe(row.drift);
      expect(nonzero(budgetOf(index, "dm_B"), 3)).toBe(row.buoyancy);
      expect(
        nonzero(budgetOf(index, "dI_ecc"), index === 4 ? 3 : 2),
      ).toBe(row.eccentricity);
    });
  });

  it("has no load rounding at zero load and the guide's 0.000029 g elsewhere (H1.3/A)", () => {
    expect(budgetOf(0, "dI_digL")).toBe("0");
    for (const index of [1, 2, 3, 4]) {
      expect(significant(budgetOf(index, "dI_digL"), 2)).toBe("0.000029");
    }
  });

  it("takes the repeatability of the mean of the point's three readings, s/√3 = 0.0000658 g (7.1.1-6), where the guide's indication is one reading and the guide prints s = 0.000114 g (7.1.1-5)", () => {
    for (const index of [0, 1, 2, 3, 4]) {
      expect(significant(budgetOf(index, "dI_rep"), 3)).toBe("0.0000658");
      expect(
        rows[index]?.budget.find((line) => line.symbol === "dI_rep")
          ?.degreesOfFreedom,
      ).toBe("4");
    }
  });

  it("combines them into u(E): the guide's 0.00134 g and 0.00197 g at 150 g and 220 g, where buoyancy dominates; at 50 g 0.000455 g against the guide's 0.000465 g, and at zero load 0.0000719 g against 0.000118 g, the difference of the repeatability of a mean of three readings", () => {
    const stated = [
      { template: "0.0000719", guide: "0.000118" },
      { template: "0.000455", guide: "0.000465" },
      { template: "0.000895", guide: "0.000900" },
      { template: "0.00134", guide: "0.00134" },
      { template: "0.00197", guide: "0.00197" },
    ];
    stated.forEach((row, index) => {
      expect(significant(rows[index]?.combinedStandardUncertainty, 3)).toBe(
        row.template,
      );
    });
  });

  it("takes k from the dominant buoyancy term only where the others are at most 0.114 of it (DOMINANT_RATIO_LIMITS): 1.65 at 150 g and 220 g (0.102 and 0.094), with U 0.00221 g and 0.00325 g against the guide's 0.00268 g and 0.00394 g at Student's 2.00; Student's 2.00 at 50 g and 100 g (0.194 and 0.119), where the rectangular factor would cover less than 94.95 %", () => {
    const dominant = Array.isArray(before?.dominantDistribution)
      ? before.dominantDistribution
      : [];
    const ratioOf = (index: number) => {
      const diagnostic = rows[index]?.diagnostics.find(
        (entry) => entry.code === "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
      );
      return diagnostic?.code === "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION"
        ? significant(diagnostic.params.ratio, 3)
        : null;
    };
    expect([1, 2, 3, 4].map(ratioOf)).toEqual([
      "0.194",
      "0.119",
      "0.102",
      "0.0941",
    ]);
    expect(dominant[1]).toBeNull();
    expect(dominant[2]).toBeNull();
    expect(significant(rows[1]?.coverageFactor, 3)).toBe("2.00");
    expect(significant(rows[2]?.coverageFactor, 3)).toBe("2.00");
    expect(significant(rows[1]?.expandedUncertainty, 3)).toBe("0.000911");
    expect(significant(rows[2]?.expandedUncertainty, 3)).toBe("0.00179");
    expect(dominant[3]).toMatchObject({
      quantity: "dm_B",
      distribution: "rectangular",
    });
    expect(significant(dominant[3]?.studentT.expandedUncertainty, 3)).toBe(
      "0.00267",
    );
    expect(significant(rows[3]?.coverageFactor, 3)).toBe("1.65");
    expect(significant(rows[3]?.expandedUncertainty, 3)).toBe("0.00221");
    expect(significant(rows[4]?.expandedUncertainty, 3)).toBe("0.00325");
  });

  it("sums the weights' standard uncertainties, as the guide's 150 g column does (0.000025 + 0.000015 = 0.000040 g), where a sum of squares would understate them", () => {
    const quadrature = Math.hypot(0.000025, 0.000015);
    const stated = Number(budgetOf(3, "m_c"));
    expect(stated).toBeCloseTo(0.00004, 12);
    expect(stated / quadrature).toBeGreaterThan(1.37);
  });
});
