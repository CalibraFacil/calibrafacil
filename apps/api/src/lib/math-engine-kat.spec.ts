import { describe, expect, it } from "vitest";
import { CONTRACT_VERSION } from "@calibra-facil/math-engine";
import { testMethodEngine as engine } from "../../test/method-engine";

const U_TYPE_A = "0.1154700538379251529018297561003915";
const T_0975_NU2 = "4.302652729749463852320943892621175";
const T_0975_NU10 = "2.228138851986274748395490663201807";
const Z_0975 = "1.959963984540054235524594430520552";

describe("the calculation engine the API runs — GUM known answers to 34 digits", () => {
  it("is the module pinned with the client, verified, speaking the contract the client speaks", () => {
    expect(engine.identity.verified).toBe(true);
    expect(engine.identity.contractVersion).toBe(CONTRACT_VERSION);
    expect(engine.identity.moduleSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("Type A: mean, s, s/√n and n − 1 degrees of freedom of 9.8, 10.0, 10.2", () => {
    const result = engine.typeA({ observations: ["9.8", "10.0", "10.2"] });
    expect(result.count).toBe("3");
    expect(result.mean).toBe("10");
    expect(result.sampleVariance).toBe("0.04");
    expect(result.sampleStandardDeviation).toBe("0.2");
    expect(result.varianceOfMean).toBe("0.01333333333333333333333333333333333");
    expect(result.standardUncertainty).toBe(U_TYPE_A);
    expect(result.degreesOfFreedom).toBe("2");
  });

  it("Type B rectangular: a/√3 of a half-width of 0.003", () => {
    const result = engine.typeB({ kind: "rectangular", halfWidth: "0.003" });
    expect(result.variance).toBe("0.000003");
    expect(result.standardUncertainty).toBe(
      "0.001732050807568877293527446341505872",
    );
  });

  it("Type B triangular: a/√6 of a half-width of 0.003", () => {
    const result = engine.typeB({ kind: "triangular", halfWidth: "0.003" });
    expect(result.variance).toBe("0.0000015");
    expect(result.standardUncertainty).toBe(
      "0.001224744871391589049098642037352946",
    );
  });

  it("coverage factor at 95 % and infinite degrees of freedom is z(0.975) (GUM Table G.2)", () => {
    expect(
      engine.coverageFactor({
        coverageProbability: "0.95",
        degreesOfFreedom: "Infinity",
        degreesOfFreedomRule: "truncated",
      }).coverageFactor,
    ).toBe(Z_0975);
  });

  it("coverage factor at 95 % and 10 degrees of freedom is t(0.975; 10) (GUM Table G.2)", () => {
    expect(
      engine.coverageFactor({
        coverageProbability: "0.95",
        degreesOfFreedom: 10,
        degreesOfFreedomRule: "truncated",
      }).coverageFactor,
    ).toBe(T_0975_NU10);
    expect(
      engine.studentTQuantile({
        cumulativeProbability: "0.975",
        degreesOfFreedom: 10,
      }).quantile,
    ).toBe(T_0975_NU10);
  });

  it("Welch–Satterthwaite: two contributions of u = 1 and ν = 10 give ν_eff = 20", () => {
    const result = engine.welchSatterthwaite({
      terms: {
        a: { scaledUncertainty: "1", degreesOfFreedom: 10 },
        b: { scaledUncertainty: "1", degreesOfFreedom: 10 },
      },
    });
    expect(result.combinedVariance).toBe("2");
    expect(result.effectiveDegreesOfFreedom).toBe("20");
  });

  it("a whole model: y = x with Type A only gives k = t(0.975; 2) and U = RN34(k · u_c)", () => {
    const result = engine.evaluateModel({
      formula: "x",
      quantities: {
        x: {
          uncertainty: { kind: "typeA", observations: ["9.8", "10.0", "10.2"] },
        },
      },
      coverageProbability: "0.95",
      degreesOfFreedomRule: "truncated",
    });
    expect(result.value).toBe("10");
    expect(result.combinedVariance).toBe(
      "0.01333333333333333333333333333333333",
    );
    expect(result.combinedStandardUncertainty).toBe(U_TYPE_A);
    expect(result.effectiveDegreesOfFreedom).toBe("2");
    expect(result.coverageDegreesOfFreedom).toBe("2");
    expect(result.coverageFactor).toBe(T_0975_NU2);
    expect(result.coverageProbability).toBe("0.95");
    expect(result.expandedUncertainty).toBe(
      "0.4968275423500662142078782465201685",
    );
    expect(result.build.moduleSha256).toBe(engine.identity.moduleSha256);
    expect(result.build.moduleVerified).toBe(true);
  });

  it("a model that fixes k records no coverage probability", () => {
    const result = engine.evaluateModel({
      formula: "x",
      quantities: {
        x: {
          estimate: "3",
          uncertainty: { kind: "standard", standardUncertainty: "0.5" },
        },
      },
      coverageFactor: "2",
    });
    expect(result.coverageFactor).toBe("2");
    expect(result.coverageProbability).toBeUndefined();
    expect(result.expandedUncertainty).toBe("1");
  });
});
