import { describe, expect, it } from "vitest";

import type { MethodMeasurementModel as WireMethodMeasurementModel } from "@calibra-facil/schemas";
import type { MethodMeasurementModel } from "../src/types";

function asWireModel(
  model: MethodMeasurementModel,
): WireMethodMeasurementModel {
  return model;
}

describe("measurement model wire contract", () => {
  it("keeps the compiled model assignable to the schemas wire shape", () => {
    const model: MethodMeasurementModel = {
      key: "y",
      label: "Saída",
      measurand: "y",
      expression: "x1 + 2 * x2",
      quantities: [
        {
          symbol: "x1",
          source: { kind: "input", key: "x1" },
          uncertainty: { kind: "standard", standardUncertainty: "0.1" },
        },
      ],
      coverageProbability: "0.9545",
      degreesOfFreedomRule: "fractional",
      dominantContributionCoverage: "student_t",
    };

    expect(asWireModel(model)).toBe(model);
  });
});
