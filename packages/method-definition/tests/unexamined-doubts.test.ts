import { describe, expect, it } from "vitest";

import {
  COMPILED_EXECUTION_KEY,
  recordedFirstOrderDoubtCodes,
  unexaminedFirstOrderDoubtCodes,
} from "../src";

function results(rows: unknown[]): Record<string, unknown> {
  return {
    [COMPILED_EXECUTION_KEY]: {
      measurementModelResults: [
        { key: "erro", result: rows },
        { key: "outro", result: { diagnostics: [] } },
      ],
    },
  };
}

const DOMINANT = { code: "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION" };
const SECOND_ORDER = { code: "DIAG_SECOND_ORDER_SIGNIFICANT" };
const ZERO = { code: "DIAG_ZERO_COMBINED_UNCERTAINTY" };

describe("a calibration's own doubts about its first-order interval, against those its method's validation examined", () => {
  it("reads every doubt a recorded result carries, once, in a fixed order, and a zero u_c only where the second order has a spread", () => {
    expect(
      recordedFirstOrderDoubtCodes(
        results([
          { diagnostics: [DOMINANT] },
          { diagnostics: [SECOND_ORDER, DOMINANT] },
          { diagnostics: [ZERO], secondOrder: { variance: "0" } },
        ]),
      ),
    ).toEqual([
      "DIAG_SECOND_ORDER_SIGNIFICANT",
      "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
    ]);
    expect(
      recordedFirstOrderDoubtCodes(
        results([{ diagnostics: [ZERO], secondOrder: { variance: "1e-6" } }]),
      ),
    ).toEqual(["DIAG_ZERO_COMBINED_UNCERTAINTY"]);
    expect(recordedFirstOrderDoubtCodes({})).toEqual([]);
    expect(recordedFirstOrderDoubtCodes(null)).toEqual([]);
  });

  it("a doubt is unexamined unless the method version's approval recorded that its validation covered that kind", () => {
    const recorded = results([{ diagnostics: [DOMINANT, SECOND_ORDER] }]);
    expect(unexaminedFirstOrderDoubtCodes(recorded, null)).toEqual([
      "DIAG_SECOND_ORDER_SIGNIFICANT",
      "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
    ]);
    expect(
      unexaminedFirstOrderDoubtCodes(recorded, {
        examinedFirstOrderDoubts: ["DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION"],
      }),
    ).toEqual(["DIAG_SECOND_ORDER_SIGNIFICANT"]);
    expect(
      unexaminedFirstOrderDoubtCodes(recorded, {
        examinedFirstOrderDoubts: [
          "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
          "DIAG_SECOND_ORDER_SIGNIFICANT",
        ],
      }),
    ).toEqual([]);
  });
});
