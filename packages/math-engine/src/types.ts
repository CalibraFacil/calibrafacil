// The requests and results of the thirteen operations, member for member as
// PROTOCOL sections 4 and 5 name them.
//
// Requests: a number is a `DecimalInput` (number, bigint or decimal text);
// shapes the protocol refuses by construction are unrepresentable where the
// type system can say so (one uncertainty kind per source, a bound is a
// half-width or limits, a model states its coverage probability or its
// coverage factor, a Monte Carlo run is fixed or adaptive). What only a value
// can break (a negative uncertainty, a symbol that is not one, a probability
// of 1) is the engine's to refuse, with its code and path.
//
// Results: every number is `DecimalText` in the canonical form of SPEC 2.3,
// every count too; infinite degrees of freedom are `"Infinity"`; a quantity
// that does not exist is `null`; a member that is absent is absent (never
// `undefined`).

import type { DecimalInput, DecimalText, DegreesOfFreedomText } from "./decimal.ts";
import type { Diagnostic, StepError } from "./errors.ts";
import type { BoundaryLimit, FormulaLimit, Operation, UncertaintyKind } from "./protocol.ts";

/** A symbol: `[A-Za-z_][A-Za-z0-9_]*`, at most 256 bytes. The engine refuses any other with `ERR_INVALID_IDENTIFIER`. */
export type SymbolName = string;

/** Degrees of freedom in a request: a positive decimal, or the string `"Infinity"`. */
export type DegreesOfFreedomInput = DecimalInput;

/** `options.formulaLimits`: lowers any formula limit (PROTOCOL 9) down to its minimum; none can be raised above its ceiling. */
export type FormulaLimitsOption = { readonly [L in FormulaLimit]?: DecimalInput };

export interface FormulaOptions {
  readonly formulaLimits?: FormulaLimitsOption;
}

// ---------------------------------------------------------------- uncertainty sources (PROTOCOL 4.5)

/** A bound of a rectangular, triangular, U-shaped, custom, trapezoidal or curvilinear trapezoidal source: exactly one of a half-width and two limits. */
export type Bound =
  | { readonly halfWidth: DecimalInput; readonly limits?: never }
  | { readonly limits: { readonly lower: DecimalInput; readonly upper: DecimalInput }; readonly halfWidth?: never };

/** A standard uncertainty, or its variance (one input when they are one number; a variance keeps exact what no decimal root holds). */
export type StandardSource =
  | { readonly kind: "standard"; readonly standardUncertainty: DecimalInput; readonly variance?: never }
  | { readonly kind: "standard"; readonly variance: DecimalInput; readonly standardUncertainty?: never };

/** A Type A series. `averagedReadings`: the readings averaged now (default the observations' count); other than it, the series is a separate repeatability test and the quantity states its estimate. */
export interface TypeASeriesSource {
  readonly kind: "typeA";
  /** 2 to 10 000 observations. */
  readonly observations: readonly DecimalInput[];
  readonly averagedReadings?: DecimalInput;
  readonly standardDeviation?: never;
  readonly variance?: never;
}

/**
 * A Type A evaluation stated by the standard deviation of one reading (or its variance), of an earlier or a pooled
 * series (JCGM 101 6.4.9.6, EURAMET cg-18 7.1.1), and the readings averaged now: variance s²/m. The quantity states its
 * estimate and the degrees of freedom of s.
 */
export type TypeAStatedSource =
  | { readonly kind: "typeA"; readonly standardDeviation: DecimalInput; readonly averagedReadings: DecimalInput; readonly variance?: never; readonly observations?: never }
  | { readonly kind: "typeA"; readonly variance: DecimalInput; readonly averagedReadings: DecimalInput; readonly standardDeviation?: never; readonly observations?: never };

export type TypeASource = TypeASeriesSource | TypeAStatedSource;

export interface NormalSource {
  readonly kind: "normal";
  readonly expandedUncertainty: DecimalInput;
  readonly coverageFactor: DecimalInput;
}

export type RectangularSource = { readonly kind: "rectangular" } & Bound;
export type TriangularSource = { readonly kind: "triangular" } & Bound;
export type UShapedSource = { readonly kind: "uShaped" } & Bound;
export type CustomSource = { readonly kind: "custom"; readonly divisor: DecimalInput } & Bound;
/** JCGM 101 6.4.4 (GUM 4.3.9): `beta` from 0 to 1, the ratio of the top's half-width to the base's; variance a²(1 + β²)/6. */
export type TrapezoidalSource = { readonly kind: "trapezoidal"; readonly beta: DecimalInput } & Bound;
/** JCGM 101 6.4.3: limits each known to within ± `limitHalfWidth` (at most the half-width); variance a²/3 + d²/9. */
export type CurvilinearTrapezoidSource = { readonly kind: "curvilinearTrapezoid"; readonly limitHalfWidth: DecimalInput } & Bound;

/** A Type B source: the whole `input` of `uncertainty.typeB`. */
export type TypeBSource =
  | StandardSource
  | NormalSource
  | RectangularSource
  | TriangularSource
  | UShapedSource
  | CustomSource
  | TrapezoidalSource
  | CurvilinearTrapezoidSource;

/**
 * A result of an earlier evaluation, stated by its sensitivities to elementary quantities of the same request (SPEC
 * 4.1): it is `estimate + Σ c_i·(X_i − x_i)`; its variance, degrees of freedom and relationships are computed.
 */
export interface InfluencesSource {
  readonly kind: "influences";
  /** 1 to 256 entries, each naming a quantity of the request with a source of its own. */
  readonly sensitivities: Readonly<Record<SymbolName, DecimalInput>>;
}

/** One source of one quantity, tagged by `kind`. */
export type UncertaintySource = TypeASource | TypeBSource | InfluencesSource;

// ---------------------------------------------------------------- the model (PROTOCOL 4.1, 4.4)

/**
 * A metadata value: carried to the budget untouched, in no fingerprint. Text, a boolean or `null` (PROTOCOL 4.1): a
 * number is refused (by the client, `CLIENT_METADATA_NUMBER`, before any call), so that no response holds a JSON
 * number; write it as text.
 */
export type MetadataValue = string | boolean | null;

interface QuantityCommon {
  /** Greater than 0, or `"Infinity"`; absent: `n − 1` for Type A, else infinite. */
  readonly degreesOfFreedom?: DegreesOfFreedomInput;
  /** An explicit sensitivity coefficient: replaces the computed one. */
  readonly sensitivity?: DecimalInput;
  readonly unit?: string;
  readonly source?: string;
  readonly certificateId?: string;
  readonly calibrationDate?: string;
  readonly notes?: string;
  /** At most 32 entries. */
  readonly metadata?: Readonly<Record<string, MetadataValue>>;
}

type QuantityMetadata = Omit<QuantityCommon, "degreesOfFreedom" | "sensitivity">;

/**
 * An input quantity: an estimate (optional for a Type A series whose readings are the ones averaged, whose estimate is
 * the mean) and one uncertainty source. A Type A source stated by its standard deviation needs its degrees of freedom;
 * a stated result (`influences`) has neither degrees of freedom nor an explicit sensitivity.
 */
export type Quantity =
  | (QuantityCommon & { readonly estimate: DecimalInput; readonly uncertainty: TypeBSource })
  | (QuantityCommon & { readonly estimate?: DecimalInput; readonly uncertainty: TypeASeriesSource })
  | (QuantityCommon & { readonly estimate: DecimalInput; readonly degreesOfFreedom: DegreesOfFreedomInput; readonly uncertainty: TypeAStatedSource })
  | (QuantityMetadata & { readonly estimate: DecimalInput; readonly uncertainty: InfluencesSource; readonly degreesOfFreedom?: never; readonly sensitivity?: never });

/** A quantity of `model.evaluateJoint`: no explicit sensitivity, which belongs to one formula. */
export type JointQuantity = Quantity extends infer Q ? (Q extends Quantity ? Omit<Q, "sensitivity"> & { readonly sensitivity?: never } : never) : never;

export interface Relationship {
  readonly kind: "correlation" | "covariance";
  /** Two different quantities; a pair is given once (`[a, b]` is `[b, a]`). */
  readonly between: readonly [SymbolName, SymbolName];
  /** A correlation is within [-1, 1]; a covariance is any decimal. */
  readonly value: DecimalInput;
}

interface ModelCommon {
  readonly formula: string;
  /** 1 to 256 quantities. */
  readonly quantities: Readonly<Record<SymbolName, Quantity>>;
  readonly relationships?: readonly Relationship[];
}

/**
 * The degrees of freedom a coverage factor is taken at (SPEC 4.3), stated wherever a coverage probability is, with no
 * default: `truncated`, the reported ν_eff truncated to the next lower integer (EA-4/02 M:2022 E2 c), NIT-DICLA-021,
 * GUM G.6.4), refused below 1 as `ERR_DEGREES_OF_FREEDOM_BELOW_ONE`; `fractional`, the reported ν_eff itself.
 */
export type DegreesOfFreedomRule = "truncated" | "fractional";

/**
 * A measurement model. It states exactly one of a coverage probability, with the rule for the degrees of freedom of
 * its coverage factor, and a coverage factor: there is no default.
 */
export type ModelInput =
  | (ModelCommon & { readonly coverageProbability: DecimalInput; readonly degreesOfFreedomRule: DegreesOfFreedomRule; readonly coverageFactor?: never })
  | (ModelCommon & { readonly coverageFactor: DecimalInput; readonly coverageProbability?: never; readonly degreesOfFreedomRule?: never });

interface MonteCarloCommon {
  /** 0 to 2^64 − 1; absent: derived from the input fingerprint. */
  readonly seed?: DecimalInput;
  /**
   * The probability of the run: required when the model fixes its coverage factor, refused when the model states a
   * coverage probability (`ERR_MISSING_FIELD`, `ERR_EXCLUSIVE_FIELDS`). At most 18 decimal places.
   */
  readonly coverageProbability?: DecimalInput;
  /** 1 to 500 000 000: the run's work limit, in units of one arithmetic instruction; absent: `monteCarloWork`. The run never exceeds it. */
  readonly maxWork?: DecimalInput;
}

/** `options.monteCarlo`: a fixed number of trials, or the adaptive procedure for a number of significant digits of u(y). */
export type MonteCarloOption =
  | (MonteCarloCommon & {
      readonly kind: "fixed";
      /** 1 000 to 10 000 000. */
      readonly trials: DecimalInput;
      readonly significantDigits?: never;
      readonly maxTrials?: never;
    })
  | (MonteCarloCommon & {
      readonly kind: "adaptive";
      /** 1 to 4. */
      readonly significantDigits: DecimalInput;
      /** 1 000 to 10 000 000. Absent: the model's own cap, the most trials the work limit allows it, at most 10 000 000; the result states it as `trialCap`. */
      readonly maxTrials?: DecimalInput;
      readonly trials?: never;
    });

interface MeasurandCommon {
  readonly name: SymbolName;
  readonly formula: string;
}

/**
 * One measurand of `model.evaluateJoint`: a name, a formula that may name the quantities and the measurands before it,
 * and its own coverage when it states one (the request's otherwise).
 */
export type Measurand =
  | (MeasurandCommon & { readonly coverageProbability?: never; readonly degreesOfFreedomRule?: never; readonly coverageFactor?: never })
  | (MeasurandCommon & { readonly coverageProbability: DecimalInput; readonly degreesOfFreedomRule: DegreesOfFreedomRule; readonly coverageFactor?: never })
  | (MeasurandCommon & { readonly coverageFactor: DecimalInput; readonly coverageProbability?: never; readonly degreesOfFreedomRule?: never });

interface JointCommon {
  /** 1 to 256 quantities, none with a `sensitivity`. */
  readonly quantities: Readonly<Record<SymbolName, JointQuantity>>;
  readonly relationships?: readonly Relationship[];
  /** 1 to 64, evaluated in order. */
  readonly measurands: readonly Measurand[];
}

/** Several measurands over one table of quantities (SPEC 4.4); the coverage of every measurand that states none. */
export type JointInput =
  | (JointCommon & { readonly coverageProbability: DecimalInput; readonly degreesOfFreedomRule: DegreesOfFreedomRule; readonly coverageFactor?: never })
  | (JointCommon & { readonly coverageFactor: DecimalInput; readonly coverageProbability?: never; readonly degreesOfFreedomRule?: never });

/** The model of `curve.fit` (PROTOCOL 4.8): a polynomial in x − center, or a linear combination of regressors. */
export type FitModel =
  | { readonly kind: "polynomial"; readonly degree: number; readonly intercept?: boolean; readonly center?: DecimalInput }
  | { readonly kind: "linear"; readonly regressors: number; readonly intercept?: boolean };

/**
 * One point of a fit: `x` (polynomial) or `regressors` (linear), `y`, and how the uncertainty of y enters, one way for
 * every point: `standardUncertainty` (stated), `weight` (relative, the uncertainty from the residuals) or neither.
 */
export type FitPoint = { readonly y: DecimalInput } & ({ readonly x: DecimalInput; readonly regressors?: never } | { readonly regressors: readonly DecimalInput[]; readonly x?: never }) &
  (
    | {
        readonly standardUncertainty: DecimalInput;
        readonly weight?: never;
        /** The observation's sensitivities to shared quantities of the fit (`quantities`); its `standardUncertainty` is then its own part's. */
        readonly influences?: Readonly<Record<SymbolName, DecimalInput>>;
      }
    | { readonly weight?: DecimalInput; readonly standardUncertainty?: never; readonly influences?: never }
  );

interface FitCommon {
  readonly model: FitModel;
  readonly points: readonly FitPoint[];
  /** A polynomial's x at which the fitted value is given. */
  readonly evaluateAt?: readonly DecimalInput[];
  /** A linear model's regressors at which the fitted value is given. */
  readonly evaluateAtRegressors?: readonly (readonly DecimalInput[])[];
  /** One name per parameter; default `b0`, `b1`, … */
  readonly parameterNames?: readonly string[];
  /** The prefix of the observations' names in `quantities`; default `y`. */
  readonly observationPrefix?: string;
  /** The quantities the observations share (generalised least squares, SPEC 4.5), each named by some point's `influences`. */
  readonly quantities?: Readonly<Record<SymbolName, JointQuantity>>;
  readonly relationships?: readonly Relationship[];
}

/** A least-squares fit of a calibration curve (SPEC 4.5); a coverage, when stated, is the predictions'. */
export type FitInput =
  | (FitCommon & { readonly coverageProbability: DecimalInput; readonly degreesOfFreedomRule: DegreesOfFreedomRule; readonly coverageFactor?: never })
  | (FitCommon & { readonly coverageFactor: DecimalInput; readonly coverageProbability?: never; readonly degreesOfFreedomRule?: never })
  | (FitCommon & { readonly coverageProbability?: never; readonly degreesOfFreedomRule?: never; readonly coverageFactor?: never });

/** The options of `model.evaluateJoint`: the joint Monte Carlo run is a fixed one (SPEC 4.4). */
export interface JointOptions extends FormulaOptions {
  /** The second-order assessment of SPEC 6, for each measurand. Default `true`. */
  readonly secondOrder?: boolean;
  /** Absent: no joint run. Its `coverageProbability` is required when a measurand fixes its factor, refused when none does. */
  readonly monteCarlo?: Extract<MonteCarloOption, { readonly kind: "fixed" }>;
}

export interface ModelOptions extends FormulaOptions {
  /** The second-order assessment of SPEC 6. Default `true`. */
  readonly secondOrder?: boolean;
  /** Absent: no Monte Carlo run. */
  readonly monteCarlo?: MonteCarloOption;
}

// ---------------------------------------------------------------- formulas (PROTOCOL 4.2, 4.3, 4.3.1)

/** The options of `formula.check`: the formula limits, and whether the result holds the tree (default `true`). */
export interface FormulaCheckOptions extends FormulaOptions {
  /** `false` leaves `tree` out of the result (it is in no fingerprint). Default `true`. */
  readonly tree?: boolean;
}

export interface FormulaCheckInput {
  readonly formula: string;
  /** The names the formula may use; none twice. */
  readonly variables?: readonly SymbolName[];
}

export interface FormulaEvaluateInput {
  readonly formula: string;
  /** Every value must be used by the formula (`{}` for a formula with no variable). */
  readonly values: Readonly<Record<SymbolName, DecimalInput>>;
}

export interface Step {
  readonly name: SymbolName;
  readonly formula: string;
}

export interface FormulaEvaluateStepsInput {
  /** At most 16 384 values: a context, not the arguments of one formula. */
  readonly values: Readonly<Record<SymbolName, DecimalInput>>;
  /** 1 to 4 096 steps, run in order; each may name the values and the earlier steps. */
  readonly steps: readonly Step[];
}

// ---------------------------------------------------------------- uncertainty and statistics (PROTOCOL 4.6, 4.7)

export interface TypeAInput {
  readonly observations: readonly DecimalInput[];
  /** The readings averaged now: `varianceOfMean` is s²/m (default the observations' count). */
  readonly averagedReadings?: DecimalInput;
}

export interface CoverageFactorInput {
  readonly coverageProbability: DecimalInput;
  /** Absent or `"Infinity"`: the normal quantile. */
  readonly degreesOfFreedom?: DegreesOfFreedomInput;
  /** Applied to `degreesOfFreedom`: `truncated` takes k at its integer part, and refuses one below 1. */
  readonly degreesOfFreedomRule: DegreesOfFreedomRule;
}

export interface StudentTQuantileInput {
  readonly cumulativeProbability: DecimalInput;
  readonly degreesOfFreedom: DegreesOfFreedomInput;
}

export interface StudentTCdfInput {
  readonly t: DecimalInput;
  readonly degreesOfFreedom: DegreesOfFreedomInput;
}

export interface NormalQuantileInput {
  readonly cumulativeProbability: DecimalInput;
}

export interface WelchSatterthwaiteTerm {
  /** The signed contribution c_i · u_i. */
  readonly scaledUncertainty: DecimalInput;
  /** Absent: infinite. */
  readonly degreesOfFreedom?: DegreesOfFreedomInput;
}

export interface WelchSatterthwaiteCorrelation {
  readonly between: readonly [SymbolName, SymbolName];
  readonly value: DecimalInput;
}

/** `statistics.dominantCoverageFactor` (SPEC 5): a dominant contribution's distribution, a probability and u_R/u_1. */
export interface DominantCoverageFactorInput {
  readonly distribution: "rectangular" | "triangular" | "uShaped";
  readonly coverageProbability: DecimalInput;
  /** At least 0: the standard uncertainty of the rest of the budget over the dominant contribution's. */
  readonly ratio: DecimalInput;
}

export interface WelchSatterthwaiteInput {
  /** 1 to 256 terms. */
  readonly terms: Readonly<Record<SymbolName, WelchSatterthwaiteTerm>>;
  readonly correlations?: readonly WelchSatterthwaiteCorrelation[];
}

// ---------------------------------------------------------------- results (PROTOCOL 5)

/** What every result but `info`'s carries beside the operation's members (PROTOCOL 3, 8). */
export interface Provenance {
  readonly diagnostics: readonly Diagnostic[];
  /** SHA-256 of the canonical input document (PROTOCOL 8.1), 64 lower-case hex digits. */
  readonly inputFingerprint: string;
  /** SHA-256 of the input fingerprint, the numbers of the result and the diagnostics (PROTOCOL 8.2). */
  readonly resultFingerprint: string;
  /**
   * The build that ran (SPEC 9): the engine's version from the response; the SHA-256 of the module the client loaded;
   * and whether this process computed that digest from the bytes it compiled (`true`) or the caller stated it with a
   * compiled module (`false`). A record of a calculation should keep all three: it claims no more than was checked.
   */
  readonly build: { readonly engineVersion: string; readonly moduleSha256: string; readonly moduleVerified: boolean };
}

export interface InfoResult {
  readonly contractVersion: string;
  readonly engineVersion: string;
  readonly operations: readonly Operation[];
  readonly limits: { readonly [L in BoundaryLimit]: DecimalText };
  readonly formulaLimits: {
    readonly default: { readonly [L in FormulaLimit]: DecimalText };
    readonly ceiling: { readonly [L in FormulaLimit]: DecimalText };
  };
}

/** A node of a formula's tree (PROTOCOL 5); parentheses and unary plus are not nodes. */
export type SyntaxNode =
  | { readonly kind: "literal"; readonly value: DecimalText }
  | { readonly kind: "variable"; readonly name: string }
  | { readonly kind: "negate"; readonly operand: SyntaxNode }
  | { readonly kind: "binary"; readonly operator: "+" | "-" | "*" | "/" | "^"; readonly left: SyntaxNode; readonly right: SyntaxNode }
  | { readonly kind: "call"; readonly function: string; readonly arguments: readonly SyntaxNode[] };

/** `formula.check`'s result when `options.tree` is `false`: everything but the tree. */
export interface FormulaCheckResultWithoutTree extends Provenance {
  /** The distinct variables, in UTF-16 order. */
  readonly variables: readonly string[];
  readonly nodeCount: DecimalText;
  readonly depth: DecimalText;
  /** The text of the tree (PROTOCOL 8.1): equal exactly when the trees are equal. */
  readonly normalForm: string;
  readonly tree?: never;
}

/** `formula.check`'s result by default (`options.tree` absent or `true`): with the tree. */
export interface FormulaCheckResult extends Omit<FormulaCheckResultWithoutTree, "tree"> {
  readonly tree: SyntaxNode;
}

/**
 * The result of `formula.check` for options of type `O`: without the tree exactly when `O` says `tree: false`, with it
 * when `tree` is absent or `true`, and either when `O` only says `boolean`.
 */
export type FormulaCheckResultFor<O> = O extends unknown
  ? "tree" extends keyof O
    ? O extends { readonly tree: false }
      ? FormulaCheckResultWithoutTree
      : O extends { readonly tree?: true | undefined }
        ? FormulaCheckResult
        : FormulaCheckResult | FormulaCheckResultWithoutTree
    : FormulaCheckResult
  : never;

export interface FormulaEvaluateResult extends Provenance {
  readonly value: DecimalText;
}

/** One step of a worksheet: its value, or its own error (the later steps still run). */
export type StepOutcome = { readonly name: string; readonly value: DecimalText } | { readonly name: string; readonly error: StepError };

export interface FormulaEvaluateStepsResult extends Provenance {
  /** One per step, in the order of the request. */
  readonly steps: readonly StepOutcome[];
}

/** One line of the budget, in the UTF-16 order of the symbols, with the quantity's metadata as the request gave it. */
export interface BudgetEntry {
  readonly symbol: string;
  readonly kind: UncertaintyKind;
  readonly estimate: DecimalText;
  readonly variance: DecimalText;
  readonly standardUncertainty: DecimalText;
  readonly degreesOfFreedom: DegreesOfFreedomText;
  readonly sensitivity: DecimalText;
  readonly contribution: DecimalText;
  /** `null` when the combined variance is zero. */
  readonly share: DecimalText | null;
  readonly unit?: string;
  readonly source?: string;
  readonly certificateId?: string;
  readonly calibrationDate?: string;
  readonly notes?: string;
  readonly metadata?: Readonly<Record<string, MetadataValue>>;
}

/** The second-order assessment of SPEC 6, each figure to 6 significant digits. */
export interface SecondOrderResult {
  readonly estimateShift: DecimalText;
  readonly variance: DecimalText;
  /** `null` when the variance is negative. */
  readonly standardUncertainty: DecimalText | null;
  /** `null` when u_c is zero or the variance is negative. */
  readonly relativeIncrease: DecimalText | null;
}

export interface MonteCarloInterval {
  readonly low: DecimalText;
  readonly high: DecimalText;
}

/**
 * The verdict of a validation (SPEC 7): `validated` when both d plus twice the run's standard error of its endpoint
 * are at most δ, `notValidated` when a d minus twice its standard error is above δ, `inconclusive` otherwise.
 */
export type MonteCarloVerdict = "validated" | "notValidated" | "inconclusive";

/** What δ was formed from (SPEC 7): u_c of the GUM result, u₂ of the second-order one, or the run's u(y) where those are zero. */
export type MonteCarloDeltaBasis = "gum" | "secondOrder" | "monteCarlo";

/** Where an endpoint of the interval compared lies against the run's: `inside` (it is shorter there), `outside` (longer), `equal`. */
export type MonteCarloSide = "inside" | "outside" | "equal";

/** An endpoint's own state: `within` (d + 2s ≤ δ), `beyond` (d − 2s > δ), `undecided` (the draws cannot tell). */
export type MonteCarloEndpointState = "within" | "undecided" | "beyond";

/** The validation of JCGM 101 clause 8 of one interval against the probabilistically symmetric one, decided exactly. */
export interface MonteCarloValidation {
  readonly dLow: DecimalText;
  readonly dHigh: DecimalText;
  readonly delta: DecimalText;
  readonly deltaBasis: MonteCarloDeltaBasis;
  /** The standard errors of the run's two endpoints, from the order statistics around each. */
  readonly standardErrorLow: DecimalText;
  readonly standardErrorHigh: DecimalText;
  readonly sideLow: MonteCarloSide;
  readonly sideHigh: MonteCarloSide;
  readonly stateLow: MonteCarloEndpointState;
  readonly stateHigh: MonteCarloEndpointState;
  readonly verdict: MonteCarloVerdict;
}

/** A Monte Carlo run (SPEC 7), each figure to 6 significant digits. */
export interface MonteCarloResult {
  readonly trials: DecimalText;
  /** Adaptive runs only. */
  readonly stabilized?: boolean;
  /** Adaptive runs only: the cap on trials that held, the one stated or the model's own. */
  readonly trialCap?: DecimalText;
  /** Adaptive runs only: the tolerance the stopping test aimed at, δ/5 (JCGM 101 8.2); absent where δ does not exist. */
  readonly tolerance?: DecimalText;
  /** Adaptive runs only: the tolerance the run reached; `stabilized` is whether it is at most δ. */
  readonly achievedTolerance?: DecimalText;
  /** The seed used: the one given, or the one derived from the input fingerprint. */
  readonly seed: DecimalText;
  /** The work the run did, in units of one arithmetic instruction; never above `workLimit`. */
  readonly work: DecimalText;
  /** The run's work limit: `maxWork`, or `monteCarloWork`. */
  readonly workLimit: DecimalText;
  /** Absent where it does not exist (a t input with 2 degrees of freedom or fewer). */
  readonly mean?: DecimalText;
  readonly standardDeviation?: DecimalText;
  readonly median: DecimalText;
  readonly symmetricInterval: MonteCarloInterval;
  readonly shortestInterval: MonteCarloInterval;
  /** Absent at 3 degrees of freedom or fewer. */
  readonly skewness?: DecimalText;
  /** Absent at 4 degrees of freedom or fewer. */
  readonly excessKurtosis?: DecimalText;
  /** Absent where δ does not exist. */
  readonly againstGum?: MonteCarloValidation;
  /** Absent as `againstGum`, and where the second-order assessment was not made or u₂ does not exist. */
  readonly againstSecondOrder?: MonteCarloValidation;
}

export interface ModelResult extends Provenance {
  readonly value: DecimalText;
  /** u_c², exact. */
  readonly combinedVariance: DecimalText;
  readonly combinedStandardUncertainty: DecimalText;
  readonly effectiveDegreesOfFreedom: DegreesOfFreedomText;
  readonly coverageFactor: DecimalText;
  /** Absent when the model fixes k. */
  readonly coverageProbability?: DecimalText;
  /** The degrees of freedom k was taken at, after the model's rule; absent when the model fixes k. */
  readonly coverageDegreesOfFreedom?: DegreesOfFreedomText;
  readonly expandedUncertainty: DecimalText;
  readonly budget: readonly BudgetEntry[];
  /** Absent when `options.secondOrder` is false, or when it cannot be made (with a diagnostic). */
  readonly secondOrder?: SecondOrderResult;
  /**
   * Absent when no run was asked for, and when the run is not reported: binary64 cannot hold the model, or the model is
   * undefined in every trial; then `diagnostics` holds `DIAG_MONTE_CARLO_UNAVAILABLE` (with its `reason`) and the GUM
   * result stands.
   */
  readonly monteCarlo?: MonteCarloResult;
}

/**
 * One measurand of a joint evaluation: its name, its result as `model.evaluate` gives it (its `monteCarlo` its part of
 * the joint run, as its run alone gives it), its own diagnostics, and the fingerprints `model.evaluate` gives its formula
 * written out over its own quantities, relationships and coverage, without Monte Carlo: what a stored measurand is
 * verified by alone.
 */
export type MeasurandResult = {
  readonly name: string;
  readonly diagnostics: readonly Diagnostic[];
  readonly inputFingerprint: string;
  readonly resultFingerprint: string;
} & Omit<ModelResult, "diagnostics" | "inputFingerprint" | "resultFingerprint" | "build">;

/** The joint Monte Carlo run (SPEC 4.4): the sample covariance beside the exact one, with each entry's standard error. */
export interface JointMonteCarloResult {
  readonly trials: DecimalText;
  /** The trials where every measurand run is defined: the covariance's. */
  readonly validTrials: DecimalText;
  readonly seed: DecimalText;
  readonly work: DecimalText;
  readonly workLimit: DecimalText;
  /** 6 significant digits; `null` in the row and column of a measurand whose run is not reported. */
  readonly covariance: readonly (readonly (DecimalText | null)[])[];
  readonly covarianceStandardError: readonly (readonly (DecimalText | null)[])[];
}

export interface JointResult extends Provenance {
  /** One per measurand, in the order of the request. */
  readonly measurands: readonly MeasurandResult[];
  /** The covariances of the results, rows and columns in the order of the measurands; u_c² on the diagonal; exact. */
  readonly covariance: readonly (readonly DecimalText[])[];
  /** Their correlation coefficients; `null` in the row and column of a measurand whose variance is zero. */
  readonly correlation: readonly (readonly (DecimalText | null)[])[];
  /** Absent when no joint run was asked for. */
  readonly monteCarlo?: JointMonteCarloResult;
}

/** `model.estimate`: the price of a Monte Carlo run before it is made, or why it would not be made. */
export type EstimateResult = Provenance &
  (
    | {
        /** The static work of one trial. */
        readonly trialWork: DecimalText;
        /** The most work one trial can do. */
        readonly trialWorkBound: DecimalText;
        /** A fixed run's trials, or an adaptive run's cap. */
        readonly trials: DecimalText;
        readonly workLimit: DecimalText;
        /** The most the run can spend: `trials` times `trialWorkBound`, at most `workLimit`. */
        readonly maximumWork: DecimalText;
        readonly unavailable?: never;
      }
    | { readonly unavailable: "precision" | "overflow"; readonly trialWork?: never }
  );

/** `statistics.dominantCoverageFactor` (SPEC 5). */
export interface DominantCoverageFactorResult extends Provenance {
  /** The k for which y ± k·u_c covers the probability under the convolution of the distribution with a normal rest. */
  readonly convolutionCoverageFactor: DecimalText;
  /** The distribution's own factor at the probability. */
  readonly distributionCoverageFactor: DecimalText;
  /** The coverage probability that factor, as written, gives under the convolution. */
  readonly distributionFactorCoverage: DecimalText;
}

/** The fitted value at one of the fit's own points: its uncertainty, the residual y − ŷ, and the coverage when stated. */
export interface FitFitted {
  readonly value: DecimalText;
  readonly standardUncertainty: DecimalText;
  readonly residual: DecimalText;
  readonly coverageFactor?: DecimalText;
  /** Absent for a fixed coverage factor. */
  readonly coverageDegreesOfFreedom?: DegreesOfFreedomText;
  readonly expandedUncertainty?: DecimalText;
}

/** One parameter of a fit. */
export interface FitParameter {
  readonly name: string;
  readonly value: DecimalText;
  readonly standardUncertainty: DecimalText;
}

/** The fitted value at a stated point, its standard uncertainty, and the expanded uncertainty when a coverage is stated. */
export type FitPrediction = ({ readonly x: DecimalText } | { readonly regressors: readonly DecimalText[] }) & {
  readonly value: DecimalText;
  readonly standardUncertainty: DecimalText;
  readonly coverageFactor?: DecimalText;
  /** Absent for a fixed coverage factor. */
  readonly coverageDegreesOfFreedom?: DegreesOfFreedomText;
  readonly expandedUncertainty?: DecimalText;
};

/** An observation or a parameter as a quantity of a later request (PROTOCOL 4.1). */
export type FitQuantity =
  | {
      readonly estimate: DecimalText;
      readonly uncertainty: { readonly kind: "standard"; readonly standardUncertainty: DecimalText } | { readonly kind: "standard"; readonly variance: DecimalText };
      readonly degreesOfFreedom: DegreesOfFreedomText;
    }
  | { readonly estimate: DecimalText; readonly uncertainty: { readonly kind: "influences"; readonly sensitivities: Readonly<Record<string, DecimalText>> } };

export interface FitResult extends Provenance {
  readonly parameters: readonly FitParameter[];
  readonly covariance: readonly (readonly DecimalText[])[];
  /** `null` beside a variance of zero. */
  readonly correlation: readonly (readonly (DecimalText | null)[])[];
  /** n − p when the uncertainty is estimated from the residuals, `Infinity` when stated. */
  readonly degreesOfFreedom: DegreesOfFreedomText;
  readonly residualDegreesOfFreedom: DecimalText;
  /** Σ w r²; with stated uncertainties the observed chi-squared. */
  readonly residualSumOfSquares: DecimalText;
  /** Absent with stated uncertainties. */
  readonly residualStandardDeviation?: DecimalText;
  /** Absent when the total sum of squares is zero. */
  readonly rSquared?: DecimalText;
  readonly predictions: readonly FitPrediction[];
  /** The fitted value at each point of the fit, in their order. */
  readonly fitted: readonly FitFitted[];
  /** The fit as quantities of a later request; absent (with `DIAG_FIT_QUANTITIES_OMITTED`) beyond 256 quantities. */
  readonly quantities?: Readonly<Record<string, FitQuantity>>;
}

export interface TypeAResult extends Provenance {
  readonly count: DecimalText;
  readonly mean: DecimalText;
  readonly sampleVariance: DecimalText;
  readonly sampleStandardDeviation: DecimalText;
  readonly varianceOfMean: DecimalText;
  readonly standardUncertainty: DecimalText;
  readonly degreesOfFreedom: DegreesOfFreedomText;
}

export interface TypeBResult extends Provenance {
  /** Absent for a standard or normal source. */
  readonly halfWidth?: DecimalText;
  readonly variance: DecimalText;
  readonly standardUncertainty: DecimalText;
}

export interface CoverageFactorResult extends Provenance {
  readonly coverageFactor: DecimalText;
  /** The degrees of freedom after the rule. */
  readonly coverageDegreesOfFreedom: DegreesOfFreedomText;
}

export interface QuantileResult extends Provenance {
  readonly quantile: DecimalText;
}

export interface CdfResult extends Provenance {
  readonly cdf: DecimalText;
}

export interface WelchSatterthwaiteResult extends Provenance {
  readonly combinedVariance: DecimalText;
  readonly effectiveDegreesOfFreedom: DegreesOfFreedomText;
}

// ---------------------------------------------------------------- one request of a batch

/** Every operation with its input, its options and its result: the one table the engine object and `batch` are typed from. */
export interface OperationTypes {
  info: { input: undefined; options: undefined; result: InfoResult };
  "formula.check": { input: FormulaCheckInput; options: FormulaCheckOptions; result: FormulaCheckResult | FormulaCheckResultWithoutTree };
  "formula.evaluate": { input: FormulaEvaluateInput; options: FormulaOptions; result: FormulaEvaluateResult };
  "formula.evaluateSteps": { input: FormulaEvaluateStepsInput; options: FormulaOptions; result: FormulaEvaluateStepsResult };
  "model.evaluate": { input: ModelInput; options: ModelOptions; result: ModelResult };
  "model.evaluateJoint": { input: JointInput; options: JointOptions; result: JointResult };
  "model.estimate": { input: ModelInput; options: ModelOptions & { readonly monteCarlo: MonteCarloOption }; result: EstimateResult };
  "curve.fit": { input: FitInput; options: undefined; result: FitResult };
  "uncertainty.typeA": { input: TypeAInput; options: undefined; result: TypeAResult };
  "uncertainty.typeB": { input: TypeBSource; options: undefined; result: TypeBResult };
  "statistics.coverageFactor": { input: CoverageFactorInput; options: undefined; result: CoverageFactorResult };
  "statistics.studentTQuantile": { input: StudentTQuantileInput; options: undefined; result: QuantileResult };
  "statistics.studentTCdf": { input: StudentTCdfInput; options: undefined; result: CdfResult };
  "statistics.normalQuantile": { input: NormalQuantileInput; options: undefined; result: QuantileResult };
  "statistics.welchSatterthwaite": { input: WelchSatterthwaiteInput; options: undefined; result: WelchSatterthwaiteResult };
  "statistics.dominantCoverageFactor": { input: DominantCoverageFactorInput; options: undefined; result: DominantCoverageFactorResult };
}

/** One request of a batch, as the wire has it: `op`, then `input` and `options` where the operation has them. */
export type MathEngineRequest = {
  [O in Operation]: OperationTypes[O]["input"] extends undefined
    ? { readonly op: O }
    : OperationTypes[O]["options"] extends undefined
      ? { readonly op: O; readonly input: OperationTypes[O]["input"] }
      : { readonly op: O; readonly input: OperationTypes[O]["input"]; readonly options?: OperationTypes[O]["options"] };
}[Operation];

/** The result of one batch request: its operation's, and for `formula.check` with or without the tree as its options say. */
export type ResultOf<R extends { readonly op: Operation }> = R extends { readonly op: "formula.check" }
  ? R extends { readonly options?: infer O }
    ? FormulaCheckResultFor<O>
    : FormulaCheckResult
  : OperationTypes[R["op"]]["result"];
