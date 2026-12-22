import { describe, expect, it } from "vitest";

import { normalizedErrorOf } from "../src";
import { engine } from "./support";

describe("the normalized error of a laboratory's comparison, computed exactly", () => {
  it("states the difference exactly and decides agreement on the exact squares, so |Eₙ| = 1 agrees", () => {
    expect(
      normalizedErrorOf(engine, {
        value: "10.5",
        expandedUncertainty: "0.3",
        referenceValue: "10",
        referenceExpandedUncertainty: "0.4",
      }),
    ).toEqual({ difference: "0.5", normalizedError: "1", agrees: true });
  });

  it("a difference one unit in the last place beyond the combined U does not agree", () => {
    expect(
      normalizedErrorOf(engine, {
        value: "10.5000000000000001",
        expandedUncertainty: "0.3",
        referenceValue: "10",
        referenceExpandedUncertainty: "0.4",
      }),
    ).toEqual({
      difference: "0.5000000000000001",
      normalizedError: "1",
      agrees: false,
    });
  });

  it("states the difference where a binary subtraction would not, and no Eₙ without both expanded uncertainties", () => {
    expect(
      normalizedErrorOf(engine, {
        value: "0.3",
        expandedUncertainty: null,
        referenceValue: "0.1",
        referenceExpandedUncertainty: "0.05",
      }),
    ).toEqual({ difference: "0.2", normalizedError: null, agrees: null });
    expect(0.3 - 0.1).not.toBe(0.2);
  });

  it("rounds the printed Eₙ to six significant digits, ties to even", () => {
    expect(
      normalizedErrorOf(engine, {
        value: "1",
        expandedUncertainty: "3",
        referenceValue: "0",
        referenceExpandedUncertainty: "0",
      }).normalizedError,
    ).toBe("0.333333");
  });
});
