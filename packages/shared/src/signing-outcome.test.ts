import { describe, expect, it } from "vitest";

import { SIGNING_OUTCOME_CASES } from "./signing-outcome.fixtures";
import { signingOutcome } from "./signing-outcome";

describe("signingOutcome", () => {
  it.each(SIGNING_OUTCOME_CASES)("%s", (_name, input, outcome) => {
    expect(signingOutcome(input)).toBe(outcome);
  });
});
