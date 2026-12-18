// Type-level tests: requests the protocol refuses by construction do not
// compile, and an exhaustive switch over the codes is checked by the compiler.
// Nothing here is called; `pnpm --filter @calibra-facil/math-engine check-types`
// (tsrs, client/tsconfig.json) checks it: each `@ts-expect-error` must meet an
// error, so a type that became too permissive fails the type check.

import { loadMathEngine } from "../src/index.ts";
import type {
  ClientErrorCode,
  DiagnosticCode,
  ErrorCode,
  MathEngine,
  MathEngineError,
  ModelInput,
  ModelOptions,
  MonteCarloOption,
  Outcome,
  Quantity,
  TypeBSource,
  UncertaintySource,
} from "../src/index.ts";

export function sourcesThatMustNotCompile(module: WebAssembly.Module): void {
  // @ts-expect-error a compiled module has no bytes to verify: its digest must be stated
  void loadMathEngine({ module });
  void loadMathEngine({ module, sha256: "0".repeat(64) });
}

export function requestsThatMustNotCompile(engine: MathEngine): void {
  // @ts-expect-error two uncertainty kinds at once: a standard uncertainty with a half-width
  const twoKinds: UncertaintySource = { kind: "standard", standardUncertainty: 1, halfWidth: 1 };

  // @ts-expect-error a normal source with an observation list
  const normalWithObservations: UncertaintySource = { kind: "normal", expandedUncertainty: 1, coverageFactor: 2, observations: [1, 2] };

  // @ts-expect-error a bound that is both a half-width and limits
  const limitsAndHalfWidth: TypeBSource = { kind: "rectangular", halfWidth: 1, limits: { lower: -1, upper: 1 } };

  // @ts-expect-error a bound that is neither
  const noBound: TypeBSource = { kind: "triangular" };

  // @ts-expect-error limits without their upper member
  const halfLimits: TypeBSource = { kind: "uShaped", limits: { lower: -1 } };

  // @ts-expect-error a Type B quantity without its estimate
  const noEstimate: Quantity = { uncertainty: { kind: "standard", standardUncertainty: 1 } };

  // @ts-expect-error both coverage members
  const bothCoverages: ModelInput = { formula: "x", quantities: {}, coverageProbability: "0.95", coverageFactor: 2 };

  // @ts-expect-error neither coverage member
  const noCoverage: ModelInput = { formula: "x", quantities: {} };

  // @ts-expect-error a Monte Carlo run's coverage probability is a decimal, not a boolean
  const runProbability: MonteCarloOption = { kind: "fixed", trials: 10_000, coverageProbability: true };

  // @ts-expect-error the run's coverage probability belongs to options.monteCarlo, not to the options
  const misplacedProbability: ModelOptions = { coverageProbability: "0.95" };

  // @ts-expect-error a fixed Monte Carlo run with significant digits
  const fixedWithDigits: MonteCarloOption = { kind: "fixed", trials: 10_000, significantDigits: 2 };

  // @ts-expect-error an adaptive run with a fixed number of trials
  const adaptiveWithTrials: MonteCarloOption = { kind: "adaptive", significantDigits: 2, trials: 10_000 };

  // @ts-expect-error a Monte Carlo kind that does not exist
  const unknownRun: MonteCarloOption = { kind: "batched", trials: 10_000 };

  // @ts-expect-error an option of another operation
  const unknownOption: ModelOptions = { secondOrder: true, decimalPrecision: 34 };

  // @ts-expect-error a formula limit that does not exist
  engine.evaluateFormula({ formula: "x", values: { x: 1 } }, { formulaLimits: { maxFoo: 3 } });

  // @ts-expect-error uncertainty.typeB takes no Type A source
  engine.typeB({ kind: "typeA", observations: [1, 2] });

  // @ts-expect-error statistics operations take no options
  engine.normalQuantile({ cumulativeProbability: "0.975" }, {});

  // @ts-expect-error a value that is not a number, bigint or decimal text
  engine.evaluateFormula({ formula: "x", values: { x: true } });

  // @ts-expect-error a name of 0.7.0: `value` for `estimate`
  engine.evaluateModel({ formula: "x", quantities: { x: { value: 1, uncertainty: { kind: "standard", standardUncertainty: 1 } } }, coverageProbability: "0.95" });

  // @ts-expect-error a result's number is text, not a number
  const value: number = engine.evaluateFormula({ formula: "1", values: {} }).value;

  // @ts-expect-error a batch request of an operation that does not exist
  engine.batch([{ op: "formula.explode", input: {} }]);

  void [runProbability, misplacedProbability, twoKinds, normalWithObservations, limitsAndHalfWidth, noBound, halfLimits, noEstimate, bothCoverages, noCoverage, fixedWithDigits, adaptiveWithTrials, unknownRun, unknownOption, value];
}

export function requestsThatCompile(engine: MathEngine): void {
  const typeA: Quantity = { uncertainty: { kind: "typeA", observations: [1, 2n, "3"] } };
  const limits: TypeBSource = { kind: "custom", divisor: 2, limits: { lower: "-0.5", upper: 0.5 } };
  const run: MonteCarloOption = { kind: "adaptive", significantDigits: 2, maxTrials: 1_000_000, seed: 2n ** 64n - 1n };
  const model: ModelInput = { formula: "a + b", quantities: { a: typeA, b: { estimate: 0, uncertainty: limits, degreesOfFreedom: "Infinity" } }, coverageFactor: 2 };
  const result = engine.evaluateModel(model, { monteCarlo: { ...run, coverageProbability: "0.95" }, secondOrder: false });
  const fixedRun: MonteCarloOption = { kind: "fixed", trials: 20_000, seed: "18446744073709551615", coverageProbability: 0.99 };
  const cap: string | undefined = engine.evaluateModel(model, { monteCarlo: fixedRun }).monteCarlo?.trialCap;
  const verified: boolean = result.build.moduleVerified;
  void [cap, verified];
  const share: string | null = result.budget[0]?.share ?? null;
  const [first, second] = engine.batch([
    { op: "formula.evaluate", input: { formula: "1", values: {} } },
    { op: "statistics.normalQuantile", input: { cumulativeProbability: "0.5" } },
  ]);
  const quantile: string | undefined = second.ok ? second.result.quantile : undefined;
  const firstValue: string | undefined = first.ok ? first.result.value : undefined;
  void [share, quantile, firstValue];
}

/** Every engine code handled, or the `never` below does not compile. */
export function describeRefusal(error: MathEngineError): string {
  const detail = error.detail;
  switch (detail.code) {
    case "ERR_REQUEST_TOO_LARGE":
    case "ERR_NESTING_TOO_DEEP":
    case "ERR_STRING_TOO_LONG":
    case "ERR_KEY_TOO_LONG":
      return `at most ${detail.params.maximum}`;
    case "ERR_JSON_SYNTAX":
      return `${detail.params.reason} at ${detail.params.offset}`;
    case "ERR_INVALID_UTF8":
    case "ERR_LONE_SURROGATE":
    case "ERR_TRAILING_DATA":
      return detail.params.offset;
    case "ERR_DUPLICATE_KEY":
      return detail.params.key;
    case "ERR_WRONG_TYPE":
      return `${detail.params.expected} ${detail.params.found}`;
    case "ERR_UNKNOWN_FIELD":
    case "ERR_MISSING_FIELD":
      return detail.params.field;
    case "ERR_MISSING_ONE_OF":
    case "ERR_EXCLUSIVE_FIELDS":
      return detail.params.fields.join();
    case "ERR_UNKNOWN_OPERATION":
    case "ERR_UNKNOWN_VARIANT":
      return `${detail.params.value} ${detail.params.allowed.join()}`;
    case "ERR_INVALID_NUMBER":
      return `${detail.params.reason} ${detail.params.maximum ?? detail.params.minimum ?? ""}`;
    case "ERR_INVALID_IDENTIFIER":
      return `${detail.params.reason} ${detail.params.maximum ?? ""}`;
    case "ERR_OUT_OF_RANGE":
      return `${detail.params.minimum}..${detail.params.maximum}`;
    case "ERR_COLLECTION_TOO_LARGE":
      return `${detail.params.maximum} ${detail.params.scope}`;
    case "ERR_TOO_FEW_ITEMS":
      return detail.params.minimum;
    case "ERR_DUPLICATE_ITEM":
      return detail.params.item;
    case "ERR_INVALID_PROBABILITY":
      return detail.params.reason ?? "";
    case "ERR_NOT_AN_INTEGER":
    case "ERR_NOT_POSITIVE":
    case "ERR_NEGATIVE_VALUE":
    case "ERR_INVALID_LIMITS":
    case "ERR_INVALID_CORRELATION":
    case "ERR_DIVISION_BY_ZERO":
    case "ERR_RESULT_RANGE":
      return "";
    case "ERR_UNKNOWN_SYMBOL":
    case "ERR_SELF_RELATIONSHIP":
    case "ERR_UNUSED_QUANTITY":
    case "ERR_COVARIANCE_NOT_PSD":
      return detail.params.symbol;
    case "ERR_DUPLICATE_RELATIONSHIP":
    case "ERR_INVALID_COVARIANCE":
      return `${detail.params.first} ${detail.params.second}`;
    case "ERR_FORMULA_SYNTAX":
      return `${detail.params.position} ${detail.params.found}`;
    case "ERR_FORMULA_LIMIT":
      return `${detail.params.limit} ${detail.params.maximum}`;
    case "ERR_UNKNOWN_IDENTIFIER":
      return detail.params.identifier;
    case "ERR_UNKNOWN_FUNCTION":
    case "ERR_ROUNDING_UNDECIDED":
      return detail.params.function;
    case "ERR_WRONG_ARITY":
      return `${detail.params.function} ${detail.params.minimum} ${detail.params.maximum ?? "∞"} ${detail.params.found}`;
    case "ERR_DOMAIN":
      return `${detail.params.function} ${detail.params.argument}`;
    case "ERR_WORK_EXCEEDED":
      return detail.params.maximumTrials ?? "";
    case "ERR_NON_DIFFERENTIABLE_MODEL":
    case "ERR_DERIVATIVE_UNDEFINED":
      return `${detail.params.function} ${detail.params.quantity}`;
    case "ERR_MONTE_CARLO_UNDEFINED":
      return detail.params.trials;
    case "ERR_DEPENDENCY_FAILED":
      return detail.params.step;
    case "ERR_INTERNAL":
      return detail.params.site;
    case "CLIENT_NOT_FINITE":
      return detail.params.value;
    case "CLIENT_LONE_SURROGATE":
    case "CLIENT_LINE_BREAK":
      return detail.params.index;
    case "CLIENT_UNSUPPORTED_VALUE":
      return detail.params.type;
    case "CLIENT_CYCLE":
    case "CLIENT_UNREADABLE":
      return "";
    case "CLIENT_NESTING_TOO_DEEP":
      return detail.params.maximum;
    case "CLIENT_INVALID_DECIMAL":
      return `${detail.params.reason} ${detail.params.maximum ?? detail.params.minimum ?? ""}`;
    default: {
      const unhandled: never = detail;
      return unhandled;
    }
  }
}

export function codesAreLiteralUnions(code: ErrorCode | ClientErrorCode | DiagnosticCode, outcome: Outcome<unknown>): void {
  // @ts-expect-error a code that does not exist
  const unknownCode: ErrorCode = "ERR_SOMETHING_ELSE";
  void [code, outcome, unknownCode];
}
