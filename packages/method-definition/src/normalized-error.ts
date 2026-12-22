import {
  addDecimals,
  canonicalDecimalText,
  compareDecimals,
  multiplyDecimals,
  roundToSignificantDigits,
  signOfDecimal,
  subtractDecimals,
  toExactDecimal,
} from "@calibra-facil/shared/decimal";

import type { MethodEngine } from "./engine";

export const NORMALIZED_ERROR_SIGNIFICANT_DIGITS = 6;

export type NormalizedErrorInput = {
  readonly value: string;
  readonly expandedUncertainty: string | null;
  readonly referenceValue: string;
  readonly referenceExpandedUncertainty: string | null;
};

export type NormalizedErrorOutcome = {
  readonly difference: string | null;
  readonly normalizedError: string | null;
  readonly agrees: boolean | null;
};

export function normalizedErrorOf(
  engine: MethodEngine,
  input: NormalizedErrorInput,
): NormalizedErrorOutcome {
  const value = toExactDecimal(input.value);
  const reference = toExactDecimal(input.referenceValue);
  if (value === null || reference === null) {
    return { difference: null, normalizedError: null, agrees: null };
  }
  const difference = subtractDecimals(value, reference);
  const differenceText = canonicalDecimalText(difference);
  const expanded =
    input.expandedUncertainty === null
      ? null
      : toExactDecimal(input.expandedUncertainty);
  const referenceExpanded =
    input.referenceExpandedUncertainty === null
      ? null
      : toExactDecimal(input.referenceExpandedUncertainty);
  if (expanded === null || referenceExpanded === null) {
    return { difference: differenceText, normalizedError: null, agrees: null };
  }
  const spreadSquared = addDecimals(
    multiplyDecimals(expanded, expanded),
    multiplyDecimals(referenceExpanded, referenceExpanded),
  );
  if (signOfDecimal(spreadSquared) <= 0) {
    return { difference: differenceText, normalizedError: null, agrees: null };
  }
  const [outcome] = engine.batch([
    {
      op: "formula.evaluate",
      input: {
        formula: "d / sqrt(U ^ 2 + R ^ 2)",
        values: {
          d: differenceText,
          U: canonicalDecimalText(expanded),
          R: canonicalDecimalText(referenceExpanded),
        },
      },
    },
  ]);
  const exact = outcome?.ok ? toExactDecimal(outcome.result.value) : null;
  return {
    difference: differenceText,
    normalizedError:
      exact === null
        ? null
        : canonicalDecimalText(
            roundToSignificantDigits(
              exact,
              NORMALIZED_ERROR_SIGNIFICANT_DIGITS,
              "half-even",
            ),
          ),
    agrees:
      compareDecimals(
        multiplyDecimals(difference, difference),
        spreadSquared,
      ) <= 0,
  };
}
