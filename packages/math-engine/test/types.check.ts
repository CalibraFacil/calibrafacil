// Type-level tests: requests the protocol refuses by construction do not
// compile, and an exhaustive switch over the codes is checked by the compiler.
// Nothing here is called; `pnpm --filter @calibra-facil/math-engine check-types`
// (tsrs, tsconfig.json) checks it: each `@ts-expect-error` must meet an
// error, so a type that became too permissive fails the type check.

import { loadMathEngine } from "../src/index.ts";
import type {
  ClientErrorCode,
  DominantCoverageFactorInput,
  EstimateResult,
  FitFitted,
  FitPoint,
  JointInput,
  JointOptions,
  Measurand,
  Diagnostic,
  DiagnosticCode,
  ErrorCode,
  ErrorParams,
  FormulaCheckOptions,
  LoadFailureReason,
  MathEngine,
  MathEngineAsync,
  MathEngineError,
  MathEngineLoadError,
  ModelInput,
  ModelOptions,
  MonteCarloOption,
  MonteCarloSide,
  MonteCarloVerdict,
  Outcome,
  Quantity,
  SyntaxNode,
  TypeBSource,
  UncertaintySource,
} from "../src/index.ts";

export function sourcesThatMustNotCompile(module: WebAssembly.Module): void {
  // @ts-expect-error a compiled module has no bytes to verify: its digest must be stated
  void loadMathEngine({ module });
  void loadMathEngine({ module, sha256: "0".repeat(64) });
}

export function contract12ShapesThatMustNotCompile(): void {
  // @ts-expect-error a standard uncertainty and its variance at once
  const both: UncertaintySource = { kind: "standard", standardUncertainty: 1, variance: 1 };
  void both;
  // @ts-expect-error a stated Type A source without the readings it averages
  const noReadings: UncertaintySource = { kind: "typeA", standardDeviation: "0.1" };
  void noReadings;
  // @ts-expect-error a stated Type A quantity without its degrees of freedom
  const noDof: Quantity = { estimate: 1, uncertainty: { kind: "typeA", standardDeviation: "0.1", averagedReadings: 3 } };
  void noDof;
  // @ts-expect-error a series and a stated standard deviation at once
  const seriesAndS: UncertaintySource = { kind: "typeA", observations: [1, 2], standardDeviation: 1, averagedReadings: 2 };
  void seriesAndS;
  // @ts-expect-error a trapezoid without its beta
  const noBeta: TypeBSource = { kind: "trapezoidal", halfWidth: 1 };
  void noBeta;
  // @ts-expect-error a stated result with degrees of freedom of its own
  const statedDof: Quantity = { estimate: 1, degreesOfFreedom: 3, uncertainty: { kind: "influences", sensitivities: { x: 1 } } };
  void statedDof;
  // @ts-expect-error a stated result is not a Type B source
  const statedTypeB: TypeBSource = { kind: "influences", sensitivities: { x: 1 } };
  void statedTypeB;
  const joint: JointInput = {
    quantities: { x: { estimate: 1, uncertainty: { kind: "standard", variance: "0.02" } } },
    measurands: [{ name: "a", formula: "2*x" }],
    coverageFactor: 2,
  };
  void joint;
  // @ts-expect-error a quantity of a joint evaluation with an explicit sensitivity
  const jointSensitivity: JointInput = { quantities: { x: { estimate: 1, sensitivity: 2, uncertainty: { kind: "standard", standardUncertainty: 1 } } }, measurands: [{ name: "a", formula: "x" }], coverageFactor: 2 };
  void jointSensitivity;
  const fine: Quantity = { estimate: 1, degreesOfFreedom: 9, uncertainty: { kind: "typeA", variance: "9e-8", averagedReadings: 3 } };
  void fine;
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

  // @ts-expect-error a coverage probability without the rule for the degrees of freedom: there is no default
  const noRule: ModelInput = { formula: "x", quantities: {}, coverageProbability: "0.95" };

  // @ts-expect-error the rule beside a fixed coverage factor
  const ruleWithFactor: ModelInput = { formula: "x", quantities: {}, coverageFactor: 2, degreesOfFreedomRule: "truncated" };

  // @ts-expect-error a rule that does not exist
  const unknownRule: ModelInput = { formula: "x", quantities: {}, coverageProbability: "0.95", degreesOfFreedomRule: "interpolated" };

  // @ts-expect-error statistics.coverageFactor states the rule too
  engine.coverageFactor({ coverageProbability: "0.95", degreesOfFreedom: 7.5 });

  // @ts-expect-error a Monte Carlo verdict is one of three texts, not a boolean
  const verdictFlag: MonteCarloVerdict = true;

  // @ts-expect-error an endpoint's side is one of three texts, not a sign
  const sideSign: MonteCarloSide = -1;

  // @ts-expect-error a point of a fit with a standard uncertainty and a weight at once
  engine.fitCurve({ model: { kind: "polynomial", degree: 1 }, points: [{ x: 1, y: 1, weight: 1, standardUncertainty: "0.1" }] });

  // @ts-expect-error a point of a fit with both x and regressors
  engine.fitCurve({ model: { kind: "polynomial", degree: 1 }, points: [{ x: 1, regressors: [1], y: 1 }] });

  // @ts-expect-error a fit's coverage probability without its rule
  engine.fitCurve({ model: { kind: "polynomial", degree: 1 }, points: [{ x: 1, y: 1 }], coverageProbability: "0.95" });

  // @ts-expect-error a fit takes no options
  engine.fitCurve({ model: { kind: "linear", regressors: 2 }, points: [{ regressors: [1, 2], y: 1 }] }, {});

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

  // @ts-expect-error `value` is not a member of a quantity: its estimate is `estimate`
  engine.evaluateModel({ formula: "x", quantities: { x: { value: 1, uncertainty: { kind: "standard", standardUncertainty: 1 } } }, coverageProbability: "0.95", degreesOfFreedomRule: "truncated" });

  // @ts-expect-error a result's number is text, not a number
  const value: number = engine.evaluateFormula({ formula: "1", values: {} }).value;

  // @ts-expect-error a batch request of an operation that does not exist
  engine.batch([{ op: "formula.explode", input: {} }]);

  // @ts-expect-error a metadata value is text, a boolean or null: a number is refused (PROTOCOL 4.1)
  const numericMetadata: Quantity = { estimate: 1, uncertainty: { kind: "standard", standardUncertainty: 1 }, metadata: { page: 3 } };

  // @ts-expect-error the tree option is a boolean
  engine.checkFormula({ formula: "x" }, { tree: "no" });

  // @ts-expect-error a formula.check without its tree has no tree to read
  const noTree: SyntaxNode = engine.checkFormula({ formula: "x" }, { tree: false }).tree;

  // @ts-expect-error options that may say tree: false leave the tree possibly absent
  const maybeTree: SyntaxNode = engine.checkFormula({ formula: "x" }, maybeTreeOptions()).tree;

  // @ts-expect-error ERR_WORK_EXCEEDED has maximumTrials or trials, never both
  const bothTrials: ErrorParams<"ERR_WORK_EXCEEDED"> = { maximumTrials: "1000", trials: "10" };

  void [numericMetadata, noTree, maybeTree, bothTrials, runProbability, misplacedProbability, twoKinds, normalWithObservations, limitsAndHalfWidth, noBound, halfLimits, noEstimate, bothCoverages, noCoverage, fixedWithDigits, adaptiveWithTrials, unknownRun, unknownOption, value];
}

export function requestsThatCompile(engine: MathEngine): void {
  const typeA: Quantity = { uncertainty: { kind: "typeA", observations: [1, 2n, "3"] } };
  const limits: TypeBSource = { kind: "custom", divisor: 2, limits: { lower: "-0.5", upper: 0.5 } };
  const run: MonteCarloOption = { kind: "adaptive", significantDigits: 2, maxTrials: 1_000_000, seed: 2n ** 64n - 1n };
  const model: ModelInput = { formula: "a + b", quantities: { a: typeA, b: { estimate: 0, uncertainty: limits, degreesOfFreedom: "Infinity" } }, coverageFactor: 2 };
  const truncated: ModelInput = { formula: "a", quantities: { a: typeA }, coverageProbability: "0.95", degreesOfFreedomRule: "truncated" };
  const atDegrees: string | undefined = engine.evaluateModel(truncated).coverageDegreesOfFreedom;
  const factorAt: string = engine.coverageFactor({ coverageProbability: 0.9545, degreesOfFreedom: "7.5", degreesOfFreedomRule: "fractional" }).coverageDegreesOfFreedom;
  const verdict: MonteCarloVerdict | undefined = engine.evaluateModel(truncated, { monteCarlo: { kind: "fixed", trials: 10_000 } }).monteCarlo?.againstGum?.verdict;
  void [atDegrees, factorAt, verdict];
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

  const textMetadata: Quantity = { estimate: 1, uncertainty: { kind: "standard", standardUncertainty: 1 }, metadata: { page: "3", checked: true, note: null } };
  const tree: SyntaxNode = engine.checkFormula({ formula: "x" }).tree;
  const limitedTree: SyntaxNode = engine.checkFormula({ formula: "x" }, { formulaLimits: { maxAstNodes: 10 } }).tree;
  const explicitTree: SyntaxNode = engine.checkFormula({ formula: "x" }, { tree: true }).tree;
  const without: undefined = engine.checkFormula({ formula: "x" }, { tree: false }).tree;
  const normalForm: string = engine.checkFormula({ formula: "x" }, { tree: false }).normalForm;
  const [checked, bare] = engine.batch([
    { op: "formula.check", input: { formula: "x" } },
    { op: "formula.check", input: { formula: "x" }, options: { tree: false } },
  ]);
  const batchTree: SyntaxNode | undefined = checked.ok ? checked.result.tree : undefined;
  const batchBare: undefined = bare.ok ? bare.result.tree : undefined;
  void [textMetadata, tree, limitedTree, explicitTree, without, normalForm, batchTree, batchBare];
}

declare function maybeTreeOptions(): FormulaCheckOptions;

export async function asyncCheckFormula(remote: MathEngineAsync): Promise<void> {
  const tree: SyntaxNode = (await remote.checkFormula({ formula: "x" })).tree;
  const without: undefined = (await remote.checkFormula({ formula: "x" }, { tree: false })).tree;
  void [tree, without];
}

/** The three shapes of ERR_WORK_EXCEEDED's parameters. */
export function workExceeded(params: ErrorParams<"ERR_WORK_EXCEEDED">): string {
  if (params.maximumTrials !== undefined) return `refused before the first draw: at most ${params.maximumTrials} trials`;
  if (params.trials !== undefined) return `spent while running, at trial ${params.trials}`;
  return "the work budget";
}

/** Every load failure reason handled, or the `never` below does not compile. */
export function describeLoadFailure(error: MathEngineLoadError): string {
  const reason: LoadFailureReason = error.reason;
  switch (reason) {
    case "fetch":
      return "the module could not be fetched";
    case "digest":
      return "the module is not the pinned one";
    case "policy":
      return "the page's Content-Security-Policy forbids WebAssembly";
    case "compile":
      return "the module is not WebAssembly";
    case "protocol":
      return "the module is not this client's engine";
    case "source":
      return "the call was malformed";
    default: {
      const unhandled: never = reason;
      return unhandled;
    }
  }
}

/** Every diagnostic handled, or the `never` below does not compile. */
export function describeDiagnostic(diagnostic: Diagnostic): string {
  switch (diagnostic.code) {
    case "DIAG_MONTE_CARLO_UNAVAILABLE":
      return diagnostic.params.reason;
    case "DIAG_MONTE_CARLO_NOT_STABILIZED":
      return `${diagnostic.params.trials} ${diagnostic.params.reason}`;
    case "DIAG_ZERO_COMBINED_UNCERTAINTY":
    case "DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE":
    case "DIAG_EXPLICIT_SENSITIVITY":
    case "DIAG_NON_SMOOTH_MODEL":
    case "DIAG_COVARIANCE_TERMS_INCLUDED":
    case "DIAG_DEGREES_OF_FREEDOM_CORRELATED":
    case "DIAG_COVERAGE_FACTOR_FIXED":
    case "DIAG_TYPE_A_ESTIMATE_GIVEN":
    case "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION":
    case "DIAG_SECOND_ORDER_SIGNIFICANT":
    case "DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE":
    case "DIAG_SECOND_ORDER_CORRELATED_INPUTS":
    case "DIAG_SECOND_ORDER_KURTOSIS_ASSUMED":
    case "DIAG_SECOND_ORDER_UNAVAILABLE":
    case "DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT":
    case "DIAG_SECOND_ORDER_VARIANCE_NEGATIVE":
    case "DIAG_SECOND_ORDER_RATIO_UNDEFINED":
    case "DIAG_MONTE_CARLO_NOT_VALIDATED":
    case "DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE":
    case "DIAG_MONTE_CARLO_MOMENTS_UNDEFINED":
    case "DIAG_MONTE_CARLO_UNDEFINED_DRAWS":
      return diagnostic.code;
    case "DIAG_MONTE_CARLO_NORMAL_MARGINALS":
      return diagnostic.params.quantities.join();
    case "DIAG_FIT_SHARED_DEGREES_OF_FREEDOM":
      return `${diagnostic.params.degreesOfFreedom} ${diagnostic.params.observations}`;
    case "DIAG_FIT_QUANTITIES_OMITTED":
      return `${diagnostic.params.points} ${diagnostic.params.maximum}`;
    default: {
      const unhandled: never = diagnostic;
      return unhandled;
    }
  }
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
    case "ERR_DERIVED_QUANTITY":
    case "ERR_UNUSED_QUANTITY":
    case "ERR_COVARIANCE_NOT_PSD":
      return detail.params.symbol;
    case "ERR_DEGREES_OF_FREEDOM_BELOW_ONE":
      return detail.params.degreesOfFreedom;
    case "ERR_DUPLICATE_RELATIONSHIP":
    case "ERR_INVALID_COVARIANCE":
      return `${detail.params.first} ${detail.params.second}`;
    case "ERR_FORMULA_SYNTAX":
      return `${detail.params.position} ${detail.params.found}`;
    case "ERR_FORMULA_LIMIT":
      return `${detail.params.limit} ${detail.params.maximum}`;
    case "ERR_UNKNOWN_IDENTIFIER":
      return `${detail.params.identifier} ${detail.params.identifiers.join()}`;
    case "ERR_UNKNOWN_FUNCTION":
    case "ERR_ROUNDING_UNDECIDED":
      return detail.params.function;
    case "ERR_WRONG_ARITY":
      return `${detail.params.function} ${detail.params.minimum} ${detail.params.maximum ?? "∞"} ${detail.params.found}`;
    case "ERR_DOMAIN":
      return `${detail.params.function} ${detail.params.argument}`;
    case "ERR_WORK_EXCEEDED":
      return detail.params.maximumTrials ?? detail.params.trials ?? "";
    case "ERR_NON_DIFFERENTIABLE_MODEL":
    case "ERR_DERIVATIVE_UNDEFINED":
      return `${detail.params.function} ${detail.params.quantity}`;
    case "ERR_DEPENDENCY_FAILED":
      return detail.params.step;
    case "ERR_INTERNAL":
      return detail.params.site;
    case "ERR_SINGULAR_DESIGN":
      return detail.params.parameters;
    case "CLIENT_NOT_FINITE":
      return detail.params.value;
    case "CLIENT_LONE_SURROGATE":
    case "CLIENT_LINE_BREAK":
      return detail.params.index;
    case "CLIENT_UNSUPPORTED_VALUE":
      return detail.params.type;
    case "CLIENT_CYCLE":
    case "CLIENT_UNREADABLE":
    case "CLIENT_METADATA_NUMBER":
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

export function contract14Shapes(engine: MathEngine): void {
  // A point's influences belong to a stated uncertainty.
  engine.fitCurve({
    model: { kind: "polynomial", degree: 1 },
    points: [
      { x: 0, y: 1, standardUncertainty: "0.1", influences: { o: 1 } },
      { x: 1, y: 2, standardUncertainty: "0.1" },
    ],
    quantities: { o: { estimate: 0, uncertainty: { kind: "standard", standardUncertainty: "0.1" } } },
  });
  // @ts-expect-error influences without a stated uncertainty
  const unstated: FitPoint = { x: 0, y: 1, weight: "2", influences: { o: 1 } };
  // A measurand's own coverage is a probability with its rule, or a factor, not both.
  const measurand: Measurand = { name: "a", formula: "x", coverageFactor: "2" };
  // @ts-expect-error a probability without its rule
  const ruleless: Measurand = { name: "a", formula: "x", coverageProbability: "0.95" };
  // @ts-expect-error a probability beside a factor
  const both: Measurand = { name: "a", formula: "x", coverageFactor: "2", coverageProbability: "0.95", degreesOfFreedomRule: "truncated" };
  // A joint run is a fixed one.
  const joint: JointOptions = { monteCarlo: { kind: "fixed", trials: 1000, maxWork: 1000000 } };
  // @ts-expect-error an adaptive joint run
  const adaptive: JointOptions = { monteCarlo: { kind: "adaptive", significantDigits: 2 } };
  // @ts-expect-error a distribution the operation does not know
  const unknown: DominantCoverageFactorInput = { distribution: "trapezoidal", coverageProbability: "0.95", ratio: "0.1" };
  const price: EstimateResult = engine.estimateModel(
    { formula: "a", quantities: { a: { estimate: 0, uncertainty: { kind: "standard", standardUncertainty: "1" } } }, coverageFactor: "2" },
    { monteCarlo: { kind: "fixed", trials: 1000, coverageProbability: "0.95" } },
  );
  const fitted: readonly FitFitted[] = engine.fitCurve({ model: { kind: "polynomial", degree: 0 }, points: [{ x: 0, y: 1 }, { x: 1, y: 2 }] }).fitted;
  void [unstated, measurand, ruleless, both, joint, adaptive, unknown, price, fitted];
}
