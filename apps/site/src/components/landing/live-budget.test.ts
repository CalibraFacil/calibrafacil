import { describe, expect, it } from "vitest";

import { loadMathEngine } from "@calibra-facil/math-engine";

import { BUDGET, BUDGET_POINT, POINTS } from "./calibration-example";
import {
  MAX_DIVISIONS,
  readingText,
  recompute,
  recordedDivisions,
  recordedResult,
} from "./live-budget";

const engine = await loadMathEngine();

function relative(actual: number, expected: number): number {
  if (expected === 0) return Math.abs(actual);
  return Math.abs(actual - expected) / Math.abs(expected);
}

describe("the live budget", () => {
  it("reads the certificate's five readings back from their divisions", () => {
    for (const point of POINTS) {
      const divisions = recordedDivisions(point);
      expect(
        divisions.map((count) => Number(readingText(point, count))),
      ).toEqual([...point.repeatability]);
      for (const count of divisions) {
        expect(Math.abs(count)).toBeLessThanOrEqual(MAX_DIVISIONS);
      }
    }
  });

  it("gets the certificate's own numbers from the certificate's readings, at every point", () => {
    for (const point of POINTS) {
      const recorded = recordedResult(point);
      const live = recompute(engine, point, recordedDivisions(point));
      for (const { key } of BUDGET) {
        expect(
          relative(
            live.components[key] ?? Number.NaN,
            recorded.components[key] ?? 0,
          ),
          `${point.nominal} g ${key}`,
        ).toBeLessThan(1e-9);
      }
      expect(relative(live.uc, recorded.uc)).toBeLessThan(1e-9);
      expect(relative(live.veff, recorded.veff)).toBeLessThan(1e-9);
      expect(relative(live.k, recorded.k)).toBeLessThan(1e-9);
      expect(relative(live.expanded, recorded.expanded)).toBeLessThan(1e-9);
    }
  });

  it("shows, before the engine loads, the same components as the page's budget", () => {
    const recorded = recordedResult(BUDGET_POINT);
    for (const component of BUDGET) {
      expect(
        relative(recorded.components[component.key] ?? Number.NaN, component.u),
        component.key,
      ).toBeLessThan(1e-12);
    }
  });

  it("falls back to the normal quantile when the five readings agree", () => {
    const live = recompute(engine, BUDGET_POINT, [0, 0, 0, 0, 0]);
    expect(live.components.u_repetibilidade).toBe(0);
    expect(live.veff).toBe(Number.POSITIVE_INFINITY);
    expect(live.k).toBeCloseTo(2, 4);
  });

  it("widens the uncertainty when the readings spread, at every point", () => {
    for (const point of POINTS) {
      const wide = [
        -MAX_DIVISIONS,
        MAX_DIVISIONS,
        0,
        -MAX_DIVISIONS,
        MAX_DIVISIONS,
      ];
      expect(recompute(engine, point, wide).expanded).toBeGreaterThan(
        recordedResult(point).expanded,
      );
    }
  });
});
