import { describe, it, expect } from "vitest";
import {
  typeAFromRepeatedObservations,
  typeBStandardUncertainty,
  coverageFactorForProbability,
  studentTQuantile,
  welchSatterthwaiteDegreesOfFreedom,
  createCalculationEngine,
  ENGINE_VERSION,
} from "@calibra-facil/math-engine";

const SQRT3 = Math.sqrt(3);
const SQRT6 = Math.sqrt(6);

describe("@calibra-facil/math-engine — GUM known-answer tests (real engine)", () => {
  it("pins the engine version this KAT was validated against", () => {
    expect(ENGINE_VERSION).toBe("0.7.0");
  });

  it("Type A: mean, sample s, standard uncertainty s/√n, dof = n − 1", () => {
    const a = typeAFromRepeatedObservations([9.8, 10.0, 10.2]);
    expect(Number(a.mean)).toBeCloseTo(10, 10);
    expect(Number(a.sampleStandardDeviation)).toBeCloseTo(0.2, 10);
    expect(Number(a.standardUncertainty)).toBeCloseTo(0.2 / SQRT3, 10);
    expect(a.degreesOfFreedom).toBe(2);
  });

  it("Type B rectangular uses divisor √3", () => {
    const b = typeBStandardUncertainty({
      distribution: "rectangular",
      halfWidth: 0.003,
    });
    expect(Number(b.standardUncertainty)).toBeCloseTo(0.003 / SQRT3, 12);
    expect(Number(b.divisor)).toBeCloseTo(SQRT3, 12);
  });

  it("Type B triangular uses divisor √6", () => {
    const b = typeBStandardUncertainty({
      distribution: "triangular",
      halfWidth: 0.003,
    });
    expect(Number(b.standardUncertainty)).toBeCloseTo(0.003 / SQRT6, 12);
    expect(Number(b.divisor)).toBeCloseTo(SQRT6, 12);
  });

  it("coverage factor at 95% with infinite dof is the normal quantile z₀.₉₇₅ ≈ 1.95996", () => {
    expect(coverageFactorForProbability(0.95, Infinity)).toBeCloseTo(
      1.959964,
      5,
    );
  });

  it("coverage factor at 95% with 10 dof equals Student-t t(0.975, 10) ≈ 2.22814", () => {
    expect(coverageFactorForProbability(0.95, 10)).toBeCloseTo(2.228139, 5);
    expect(studentTQuantile(0.975, 10)).toBeCloseTo(2.228139, 5);
  });

  it("Welch–Satterthwaite: two equal contributions (u=1, ν=10) give ν_eff = 20", () => {
    expect(welchSatterthwaiteDegreesOfFreedom(2, [1, 1], [10, 10])).toBeCloseTo(
      20,
      9,
    );
  });

  it("full measurement model (y = x, Type-A only) reproduces k = t(0.975, 2) = 4.30265", () => {
    const engine = createCalculationEngine();
    const r = engine.evaluateMeasurementModel({
      formula: "x",
      quantities: {
        x: { estimate: 10, repeatedObservations: [9.8, 10.0, 10.2] },
      },
      coverageProbability: 0.95,
    });
    expect(Number(r.value)).toBeCloseTo(10, 10);
    expect(Number(r.combinedStandardUncertainty)).toBeCloseTo(0.2 / SQRT3, 10);
    expect(Number(r.effectiveDegreesOfFreedom)).toBe(2);
    expect(Number(r.coverageFactor)).toBeCloseTo(4.30265, 4);
    expect(Number(r.expandedUncertainty)).toBeCloseTo(
      (0.2 / SQRT3) * 4.30265273,
      6,
    );
  });
});
