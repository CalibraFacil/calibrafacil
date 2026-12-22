import { describe, expect, it } from "vitest";

import {
  buildExecutionData,
  decimalsOf,
  displayDigitsResolution,
  e2MpeMg,
  hasExactStandardDeviation,
  limitRows,
  roundTo,
  weighingLoads,
  withSpread,
} from "./job-data";
import { createRng } from "./prng";

describe("number helpers", () => {
  it("counts the decimals of a resolution", () => {
    expect(decimalsOf(0.0001)).toBe(4);
    expect(decimalsOf(0.5)).toBe(1);
    expect(decimalsOf(1)).toBe(0);
  });

  it("rounds to the resolution without float noise", () => {
    expect(roundTo(100.00064, 0.0001)).toBe(100.0006);
    expect(roundTo(12.34, 0.5)).toBe(12.5);
  });
});

describe("physics helpers", () => {
  it("reads the class E2 maximum permissible error from OIML R 111-1 Table 1", () => {
    expect(e2MpeMg(1)).toBe(0.03);
    expect(e2MpeMg(100)).toBe(0.16);
    expect(e2MpeMg(20000)).toBe(30);
    expect(() => e2MpeMg(150)).toThrow();
  });

  it("picks the five largest ladder loads below the capacity", () => {
    expect(weighingLoads(220)).toEqual([10, 20, 50, 100, 200]);
    expect(weighingLoads(30000)).toEqual([1000, 2000, 5000, 10000, 20000]);
  });
});

describe("withSpread", () => {
  it("breaks up identical readings", () => {
    const result = withSpread([20, 20, 20, 20, 20], 0.001);
    expect(new Set(result).size).toBeGreaterThan(1);
  });

  it("removes exact standard deviations and keeps already-irrational ones", () => {
    expect(
      hasExactStandardDeviation(
        [200, 200.0002, 200.0002, 200.0001, 200],
        0.0001,
      ),
    ).toBe(true);
    const fixed = withSpread([200, 200.0002, 200.0002, 200.0001, 200], 0.0001);
    expect(hasExactStandardDeviation(fixed, 0.0001)).toBe(false);
    const fine = [10, 10, 10, 10, 10.0001];
    expect(withSpread(fine, 0.0001)).toEqual(fine);
  });
});

describe("buildExecutionData", () => {
  it("is reproducible for the same generator state", () => {
    const specs = { capacity: 220, resolution: 0.0001 };
    expect(
      buildExecutionData("weighing-instrument", specs, createRng(5)),
    ).toEqual(buildExecutionData("weighing-instrument", specs, createRng(5)));
  });

  it("never produces a repeatability test with identical readings", () => {
    const rng = createRng(31);
    for (let i = 0; i < 40; i += 1) {
      const { data } = buildExecutionData(
        "weighing-instrument",
        { capacity: 30000, resolution: 1 },
        rng,
      );
      const tests = data.repetibilidade;
      if (!Array.isArray(tests)) throw new Error("repeatability test missing");
      for (const test of tests) {
        const readings = [
          test.leitura_1,
          test.leitura_2,
          test.leitura_3,
          test.leitura_4,
          test.leitura_5,
        ];
        expect(hasExactStandardDeviation(readings, 1)).toBe(false);
      }
    }
  });

  it("fills every column of the weighing worksheet", () => {
    const { data, standardKeys } = buildExecutionData(
      "weighing-instrument",
      { capacity: 620, resolution: 0.001 },
      createRng(9),
    );
    const rows = data.pontos_pesagem;
    expect(Array.isArray(rows)).toBe(true);
    if (!Array.isArray(rows)) return;
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(Object.values(row).every((value) => Number.isFinite(value))).toBe(
        true,
      );
    }
    expect(standardKeys).toEqual(["pesos-e2"]);
    expect(data.excentricidade).toHaveLength(4);
    expect(Number.isFinite(data.indicacao_centro)).toBe(true);
  });

  it("covers every method the demo adopts", () => {
    for (const key of [
      "weighing-instrument",
      "electrical-indication",
      "force-indication",
      "frequency-indication",
    ] as const) {
      const { data, standardKeys } = buildExecutionData(key, {}, createRng(2));
      expect(Object.keys(data).length).toBeGreaterThan(0);
      expect(standardKeys.length).toBeGreaterThan(0);
    }
  });
});

describe("displayDigitsResolution", () => {
  it("reads the whole digits of every display-digits option", () => {
    expect(displayDigitsResolution("3½")).toBe(1e-3);
    expect(displayDigitsResolution("3¾")).toBe(1e-3);
    expect(displayDigitsResolution("4½")).toBe(1e-4);
    expect(displayDigitsResolution("4¾")).toBe(1e-4);
    expect(displayDigitsResolution("5½")).toBe(1e-5);
    expect(displayDigitsResolution("6½")).toBe(1e-6);
    expect(displayDigitsResolution("7½")).toBe(1e-6);
    expect(displayDigitsResolution(undefined)).toBe(1e-4);
    expect(displayDigitsResolution("¾")).toBe(1e-4);
  });
});

describe("a calibration left in progress", () => {
  it("fills only its first points and keeps the repeatability and eccentricity tests the method requires", () => {
    const { data } = buildExecutionData(
      "weighing-instrument",
      { capacity: 220, resolution: 0.0001 },
      createRng(3),
    );
    const partial = limitRows(data, { final: "IN_PROGRESS", filledPoints: 2 });
    expect(partial.pontos_pesagem).toHaveLength(2);
    expect(Object.keys(partial).toSorted()).toEqual(
      Object.keys(data).toSorted(),
    );
    expect(partial.repetibilidade).toEqual(data.repetibilidade);
    expect(limitRows(data, { final: "APPROVED", filledPoints: 2 })).toBe(data);
  });
});
