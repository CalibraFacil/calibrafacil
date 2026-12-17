import type { CanonicalJsonValue } from "../audit/canonical-json.js";
import { canonicalJson } from "../audit/canonical-json.js";
import { fingerprintText } from "../audit/fingerprint.js";
import { evaluateAst } from "../evaluator/evaluate.js";
import { ERROR_CODES } from "../errors/codes.js";
import { isCalculationEngineError, makeError } from "../errors/errors.js";
import type { CalculationDiagnostic } from "../formula/diagnostics.js";
import {
  numericalDerivative,
  symbolicDerivative,
} from "../formula/derivative.js";
import {
  CompiledFormula,
  compileFormulaInternal,
  isCompiledFormula,
} from "../formula/compiled.js";
import {
  canonicalRoundTripNumber,
  DecimalBackend,
  NumberBackend,
} from "../numeric/backend.js";
import { withArithmeticBudget, type DeterministicDecimal } from "../numeric/decimal.js";
import type { NumericInput, NumericOutput } from "../numeric/types.js";
import {
  safeNumberFromInput,
  validateNumericInput,
} from "../numeric/validation.js";
import {
  assertSafeIdentifier,
  assertSafeIdentifierRecord,
} from "../parser/identifiers.js";
import type { FormulaAstNode, SafeFunctionName } from "../parser/ast.js";
import type { NormalizedCalculationEngineOptions } from "../engine/options.js";
import type {
  TypeBDistribution,
  TypeBStandardUncertaintyInput,
} from "../uncertainty/type-b.js";
import {
  assertSupportedTypeBDistribution,
  typeBStandardUncertainty,
} from "../uncertainty/type-b.js";
import {
  typeAFromRepeatedObservations,
  type TypeAUncertaintyResult,
} from "../uncertainty/type-a.js";
import type { NumericValidationOptionSubset } from "../uncertainty/type-a.js";
import { correlationMatrixDefect } from "./psd.js";
import {
  coverageFactorForProbability,
  welchSatterthwaiteDegreesOfFreedom,
  generalizedWelchSatterthwaiteDegreesOfFreedom,
} from "./statistics.js";
import {
  assertAllowedKeys,
  assertBoolean,
  assertDenseArray,
  assertNoDangerousKeys,
  assertPlainRecord,
  assertString,
  deepFreezeJsonLike,
  hasOwn,
  isDangerousKey,
  valueKind,
} from "../validation/shape.js";

export type AuditMetadataValue = string | number | boolean | null;
export type QuantityDegreesOfFreedom = NumericInput | "Infinity";

export interface QuantityMetadata {
  readonly [key: string]: AuditMetadataValue | undefined;
}

export interface InputQuantity {
  readonly estimate?: NumericInput;
  readonly value?: NumericInput;
  readonly unit?: string;
  readonly standardUncertainty?: NumericInput;
  readonly degreesOfFreedom?: QuantityDegreesOfFreedom;
  readonly distribution?: TypeBDistribution;
  readonly sensitivityCoefficient?: NumericInput;
  readonly repeatedObservations?: readonly NumericInput[];
  readonly typeB?: TypeBStandardUncertaintyInput;
  readonly halfWidth?: NumericInput;
  readonly lowerLimit?: NumericInput;
  readonly upperLimit?: NumericInput;
  readonly expandedUncertainty?: NumericInput;
  readonly coverageFactor?: NumericInput;
  readonly source?: string;
  readonly certificateId?: string;
  readonly calibrationDate?: string;
  readonly notes?: string;
  readonly metadata?: QuantityMetadata;
}

export interface PairwiseCorrelationObject {
  readonly symbols: readonly [string, string];
  readonly coefficient?: NumericInput;
  readonly correlation?: NumericInput;
}

export interface PairwiseCovarianceObject {
  readonly symbols: readonly [string, string];
  readonly covariance: NumericInput;
}

export type PairwiseCorrelation =
  | readonly [string, string, NumericInput]
  | PairwiseCorrelationObject;
export type PairwiseCovariance =
  | readonly [string, string, NumericInput]
  | PairwiseCovarianceObject;
export type PairwiseMatrixInput = Readonly<
  Record<string, Readonly<Record<string, NumericInput>>>
>;

export interface MeasurementModelInput {
  readonly formula: string | CompiledFormula;
  readonly quantities: Readonly<Record<string, InputQuantity>>;
  readonly correlations?: readonly PairwiseCorrelation[] | PairwiseMatrixInput;
  readonly covariances?: readonly PairwiseCovariance[] | PairwiseMatrixInput;
  readonly coverageProbability?: number;
  readonly coverageFactor?: NumericInput;
  readonly allowNonSmoothWithExplicitSensitivities?: boolean;
  /**
   * How ν_eff is obtained when correlations/covariances are declared.
   * `"generalized"` (default) uses the Welch–Satterthwaite generalization for
   * correlated components; `"diagonal"` keeps GUM Eq. G.2b on the diagonal
   * contributions only (the pre-0.4.0 behaviour) and emits a warning.
   * Ignored — and not fingerprinted differently — when no relationship is declared.
   */
  readonly correlatedDegreesOfFreedom?: CorrelatedDegreesOfFreedomPolicy;
}

export type CorrelatedDegreesOfFreedomPolicy = "generalized" | "diagonal";

export interface UncertaintyBudgetEntry {
  readonly symbol: string;
  readonly estimate: NumericOutput;
  readonly standardUncertainty: NumericOutput;
  readonly sensitivityCoefficient: NumericOutput;
  readonly contributionVariance: NumericOutput;
  readonly contributionPercent: NumericOutput;
  readonly degreesOfFreedom: NumericOutput | "Infinity";
  readonly distribution?: TypeBDistribution;
  readonly unit?: string;
  readonly metadata?: QuantityMetadata;
}

export interface MeasurementModelResult {
  readonly value: NumericOutput;
  readonly combinedStandardUncertainty: NumericOutput;
  readonly expandedUncertainty: NumericOutput;
  readonly coverageFactor: NumericOutput;
  readonly coverageProbability: number;
  readonly effectiveDegreesOfFreedom: NumericOutput | "Infinity";
  readonly sensitivityCoefficients: Record<string, NumericOutput>;
  readonly uncertaintyBudget: readonly UncertaintyBudgetEntry[];
  readonly diagnostics: readonly CalculationDiagnostic[];
  readonly formulaFingerprint: string;
  readonly calculationFingerprint: string;
  readonly canonicalResultJson: string;
  readonly normalizedFormula: string;
  readonly normalizedAst: string;
}

interface ResolvedQuantity {
  readonly symbol: string;
  readonly estimateInput: NumericInput;
  readonly estimateOutput: NumericOutput;
  readonly estimateCanonical: string;
  readonly standardUncertainty: number;
  readonly degreesOfFreedom: number;
  readonly distribution: TypeBDistribution;
  readonly unit?: string;
  readonly sensitivityCoefficient?: number;
  readonly typeA?: TypeAUncertaintyResult;
  readonly metadata?: QuantityMetadata;
}

interface PairIndexes {
  readonly i: number;
  readonly j: number;
  readonly key: string;
  readonly symbolA: string;
  readonly symbolB: string;
}

interface RelationshipEntry {
  readonly key: string;
  readonly symbolA: string;
  readonly symbolB: string;
  readonly i: number;
  readonly j: number;
  readonly value: number;
  readonly source: "correlation" | "covariance";
}

const NON_SMOOTH_FUNCTIONS: ReadonlySet<SafeFunctionName> = new Set([
  "abs",
  "floor",
  "ceil",
  "round",
  "min",
  "max",
  "if_zero",
]);
const MEASUREMENT_MODEL_INPUT_KEYS = new Set([
  "formula",
  "quantities",
  "correlations",
  "covariances",
  "coverageProbability",
  "coverageFactor",
  "allowNonSmoothWithExplicitSensitivities",
  "correlatedDegreesOfFreedom",
]);

const CORRELATED_DOF_POLICIES: ReadonlySet<string> = new Set(["generalized", "diagonal"]);

function resolveCorrelatedDegreesOfFreedomPolicy(
  record: Record<string, unknown>,
): CorrelatedDegreesOfFreedomPolicy {
  if (!hasOwn(record, "correlatedDegreesOfFreedom")) return "generalized";
  const value = record.correlatedDegreesOfFreedom;
  if (value === "generalized" || value === "diagonal") return value;
  throw makeError(
    ERROR_CODES.INVALID_INPUT_SHAPE,
    "correlatedDegreesOfFreedom must be \"generalized\" or \"diagonal\".",
    {
      path: "correlatedDegreesOfFreedom",
      value: typeof value === "string" ? value : valueKind(value),
      allowed: [...CORRELATED_DOF_POLICIES],
    },
  );
}

function numericLimits(
  options: NormalizedCalculationEngineOptions,
  label: string,
  requireNumberSafeForDouble = false,
) {
  return {
    maxExponentMagnitude: options.maxExponentMagnitude,
    maxInputLength: options.maxNumericInputLength,
    maxSignificantDigits: options.maxSignificantDigits,
    label,
    requireNumberSafeForDouble,
  };
}

function numericInputToNumber(
  value: NumericInput,
  label: string,
  options: NormalizedCalculationEngineOptions,
  requireSafe = false,
): number {
  return safeNumberFromInput(value, numericLimits(options, label, requireSafe));
}

function parseDegreesOfFreedom(
  value: QuantityDegreesOfFreedom | undefined,
  fallback: number,
  options: NormalizedCalculationEngineOptions,
  label: string,
): number {
  if (value === undefined) return fallback;
  if (value === "Infinity" || value === Number.POSITIVE_INFINITY)
    return Number.POSITIVE_INFINITY;
  const parsed = numericInputToNumber(value, label, options);
  if (!Number.isFinite(parsed)) return Number.POSITIVE_INFINITY;
  if (!(parsed > 0)) {
    throw makeError(
      ERROR_CODES.INVALID_UNCERTAINTY,
      "Degrees of freedom must be positive or Infinity.",
      { path: label, value: parsed },
    );
  }
  return parsed;
}

function assertFiniteNonNegative(value: number, label: string): number {
  if (!Number.isFinite(value) || value < 0) {
    throw makeError(
      ERROR_CODES.INVALID_UNCERTAINTY,
      `${label} must be finite and non-negative.`,
      { path: label, value },
    );
  }
  return value;
}

function getEstimateInput(quantity: InputQuantity): NumericInput | undefined {
  return quantity.estimate ?? quantity.value;
}

function assertSafeMetadataPrimitive(
  value: unknown,
  path: string,
): AuditMetadataValue {
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw makeError(
        ERROR_CODES.INVALID_METADATA,
        "Metadata numbers must be finite.",
        { path, value: String(value) },
      );
    }
    return Object.is(value, -0) ? 0 : value;
  }
  throw makeError(
    ERROR_CODES.INVALID_METADATA,
    "Metadata values must be string, finite number, boolean, or null.",
    {
      path,
      valueType: valueKind(value),
      suggestedRemediation:
        "Keep core audit metadata flat and JSON-serializable. Nested objects, arrays, functions, symbols, and undefined are not accepted.",
    },
  );
}

function copyOptionalMetadataString(
  metadata: Record<string, AuditMetadataValue>,
  key: string,
  value: unknown,
  path: string,
): void {
  if (value === undefined) return;
  metadata[key] = assertString(value, path, ERROR_CODES.INVALID_METADATA);
}

function metadataForQuantity(
  quantity: InputQuantity,
  symbol: string,
): QuantityMetadata | undefined {
  const metadata: Record<string, AuditMetadataValue> = Object.create(
    null,
  ) as Record<string, AuditMetadataValue>;
  copyOptionalMetadataString(
    metadata,
    "source",
    quantity.source,
    `${symbol}.source`,
  );
  copyOptionalMetadataString(
    metadata,
    "certificateId",
    quantity.certificateId,
    `${symbol}.certificateId`,
  );
  copyOptionalMetadataString(
    metadata,
    "calibrationDate",
    quantity.calibrationDate,
    `${symbol}.calibrationDate`,
  );
  copyOptionalMetadataString(
    metadata,
    "notes",
    quantity.notes,
    `${symbol}.notes`,
  );
  if (quantity.metadata !== undefined) {
    const metadataRecord = assertPlainRecord(
      quantity.metadata,
      `${symbol}.metadata`,
      ERROR_CODES.INVALID_METADATA,
      "Quantity metadata must be a flat plain object.",
    );
    assertNoDangerousKeys(
      metadataRecord,
      `${symbol}.metadata`,
      ERROR_CODES.INVALID_METADATA,
    );
    for (const key of Object.keys(metadataRecord).sort()) {
      if (isDangerousKey(key)) {
        throw makeError(
          ERROR_CODES.INVALID_METADATA,
          "Metadata contains an unsafe key.",
          { path: `${symbol}.metadata.${key}`, key },
        );
      }
      metadata[key] = assertSafeMetadataPrimitive(
        metadataRecord[key],
        `${symbol}.metadata.${key}`,
      );
    }
  }
  return Object.keys(metadata).length === 0
    ? undefined
    : deepFreezeJsonLike(metadata);
}

function canonicalizeEstimate(
  value: NumericInput,
  options: NormalizedCalculationEngineOptions,
  label: string,
): { input: NumericInput; output: NumericOutput; canonical: string } {
  if (options.numericMode === "number") {
    const backend = new NumberBackend(
      options.decimalPrecision,
      options.maxExponentMagnitude,
      options.maxNumericInputLength,
      options.maxSignificantDigits,
    );
    const parsed = backend.fromInput(value, label);
    return {
      input: parsed,
      output: backend.toOutput(parsed),
      canonical: backend.toInputText(parsed),
    };
  }
  const backend = new DecimalBackend(
    options.decimalPrecision,
    options.maxExponentMagnitude,
    options.maxNumericInputLength,
    options.maxSignificantDigits,
  );
  const parsed = backend.fromInput(value, label);
  return { input: value, output: backend.toOutput(parsed), canonical: backend.toInputText(parsed) };
}

const ALLOWED_QUANTITY_FIELDS = new Set([
  "estimate",
  "value",
  "unit",
  "standardUncertainty",
  "degreesOfFreedom",
  "distribution",
  "sensitivityCoefficient",
  "repeatedObservations",
  "typeB",
  "halfWidth",
  "lowerLimit",
  "upperLimit",
  "expandedUncertainty",
  "coverageFactor",
  "source",
  "certificateId",
  "calibrationDate",
  "notes",
  "metadata",
]);

const TYPE_B_SOURCE_FIELDS = [
  "standardUncertainty",
  "halfWidth",
  "lowerLimit",
  "upperLimit",
  "expandedUncertainty",
  "coverageFactor",
  "divisor",
] as const;

function assertQuantityShape(value: unknown, symbol: string): InputQuantity {
  const quantity = assertPlainRecord(
    value,
    `quantities.${symbol}`,
    ERROR_CODES.INVALID_QUANTITY,
    "Each quantity must be a plain object.",
  );
  assertNoDangerousKeys(
    quantity,
    `quantities.${symbol}`,
    ERROR_CODES.INVALID_QUANTITY,
  );
  for (const key of Object.keys(quantity)) {
    if (!ALLOWED_QUANTITY_FIELDS.has(key)) {
      throw makeError(
        ERROR_CODES.INVALID_QUANTITY,
        "Quantity contains an unsupported field.",
        { path: `quantities.${symbol}.${key}`, symbol, field: key },
      );
    }
  }
  if (hasOwn(quantity, "unit"))
    assertString(quantity.unit, `${symbol}.unit`, ERROR_CODES.INVALID_QUANTITY);
  for (const key of [
    "source",
    "certificateId",
    "calibrationDate",
    "notes",
  ] as const) {
    if (hasOwn(quantity, key))
      assertString(
        quantity[key],
        `${symbol}.${key}`,
        ERROR_CODES.INVALID_METADATA,
      );
  }
  if (hasOwn(quantity, "metadata")) {
    assertPlainRecord(
      quantity.metadata,
      `${symbol}.metadata`,
      ERROR_CODES.INVALID_METADATA,
      "Quantity metadata must be a flat plain object.",
    );
  }
  if (hasOwn(quantity, "repeatedObservations")) {
    if (!Array.isArray(quantity.repeatedObservations)) {
      throw makeError(
        ERROR_CODES.INVALID_QUANTITY,
        "repeatedObservations must be an array.",
        {
          path: `quantities.${symbol}.repeatedObservations`,
          valueType: valueKind(quantity.repeatedObservations),
        },
      );
    }
    assertDenseArray(
      quantity.repeatedObservations,
      `quantities.${symbol}.repeatedObservations`,
      ERROR_CODES.INVALID_QUANTITY,
    );
  }
  if (hasOwn(quantity, "typeB")) {
    assertPlainRecord(
      quantity.typeB,
      `${symbol}.typeB`,
      ERROR_CODES.INVALID_INPUT_SHAPE,
      "Quantity typeB must be a plain object.",
    );
  }
  // `value` is another name for `estimate`. Given both, the estimate was used
  // and the value dropped without a word, whatever it said (review).
  if (quantity.estimate !== undefined && quantity.value !== undefined) {
    throw makeError(
      ERROR_CODES.INVALID_QUANTITY,
      "Quantity estimate and value are the same field; give one of them.",
      { path: `quantities.${symbol}.value`, symbol },
    );
  }
  if (
    !hasOwn(quantity, "estimate") &&
    !hasOwn(quantity, "value") &&
    !hasOwn(quantity, "repeatedObservations")
  ) {
    throw makeError(
      ERROR_CODES.INVALID_QUANTITY,
      "Quantity estimate, value, or repeatedObservations is required.",
      { path: `quantities.${symbol}.estimate`, symbol },
    );
  }
  return quantity as InputQuantity;
}

function quantityHasExternalTypeBSource(quantity: InputQuantity): boolean {
  return (
    quantity.halfWidth !== undefined ||
    quantity.lowerLimit !== undefined ||
    quantity.upperLimit !== undefined ||
    quantity.expandedUncertainty !== undefined ||
    quantity.coverageFactor !== undefined
  );
}

function typeBRecordHasSource(
  typeB: TypeBStandardUncertaintyInput | undefined,
): boolean {
  if (typeB === undefined) return false;
  const record = typeB as unknown as Record<string, unknown>;
  return TYPE_B_SOURCE_FIELDS.some((field) => hasOwn(record, field));
}

function resolveDistribution(
  quantity: InputQuantity,
  symbol: string,
): TypeBDistribution {
  const outer =
    quantity.distribution === undefined
      ? undefined
      : assertSupportedTypeBDistribution(
          quantity.distribution,
          `${symbol}.distribution`,
        );
  const typeBDistribution =
    quantity.typeB?.distribution === undefined
      ? undefined
      : assertSupportedTypeBDistribution(
          quantity.typeB.distribution,
          `${symbol}.typeB.distribution`,
        );
  if (
    outer !== undefined &&
    typeBDistribution !== undefined &&
    outer !== typeBDistribution
  ) {
    throw makeError(
      ERROR_CODES.INVALID_TYPE_B_CONFIGURATION,
      "Quantity distribution and typeB.distribution must not conflict.",
      {
        path: `${symbol}.distribution`,
        distribution: outer,
        typeBDistribution,
      },
    );
  }
  return outer ?? typeBDistribution ?? "custom";
}

function numericValidationOptionsFromEngine(
  options: NormalizedCalculationEngineOptions,
): NumericValidationOptionSubset {
  return {
    decimalPrecision: options.decimalPrecision,
    maxExponentMagnitude: options.maxExponentMagnitude,
    maxNumericInputLength: options.maxNumericInputLength,
    maxSignificantDigits: options.maxSignificantDigits,
  };
}

function resolveQuantity(
  symbol: string,
  quantity: InputQuantity,
  options: NormalizedCalculationEngineOptions,
): ResolvedQuantity {
  const helperOptions = numericValidationOptionsFromEngine(options);
  if (
    quantity.repeatedObservations !== undefined &&
    (quantity.standardUncertainty !== undefined ||
      quantityHasExternalTypeBSource(quantity) ||
      typeBRecordHasSource(quantity.typeB))
  ) {
    throw makeError(
      ERROR_CODES.INVALID_UNCERTAINTY,
      "Repeated observations must not be combined with another uncertainty source on the same quantity.",
      {
        symbol,
        path: `${symbol}.repeatedObservations`,
        suggestedRemediation:
          "Represent repeatability and other uncertainty sources as separate quantities in the measurement formula.",
      },
    );
  }
  let typeA: TypeAUncertaintyResult | undefined;
  if (quantity.repeatedObservations !== undefined) {
    typeA = typeAFromRepeatedObservations(
      quantity.repeatedObservations,
      helperOptions,
    );
  }

  // A Type A mean enters the model as its exact rational rendered at engine
  // precision in decimal mode (0.4.0); the double view only in number mode.
  const estimateInput =
    getEstimateInput(quantity) ??
    (options.numericMode === "decimal" ? typeA?.canonicalMean : typeA?.mean);
  if (estimateInput === undefined) {
    throw makeError(
      ERROR_CODES.INVALID_QUANTITY,
      "Quantity estimate is required and must be finite.",
      { symbol, path: `${symbol}.estimate` },
    );
  }
  validateNumericInput(
    estimateInput,
    numericLimits(options, `${symbol}.estimate`),
  );
  const estimate = canonicalizeEstimate(
    estimateInput,
    options,
    `${symbol}.estimate`,
  );

  let standardUncertainty: number;
  let distribution: TypeBDistribution = resolveDistribution(quantity, symbol);
  if (quantity.standardUncertainty !== undefined) {
    if (
      quantityHasExternalTypeBSource(quantity) ||
      typeBRecordHasSource(quantity.typeB)
    ) {
      throw makeError(
        ERROR_CODES.INVALID_TYPE_B_CONFIGURATION,
        "standardUncertainty must not be combined with Type B source fields on the same quantity.",
        {
          path: `${symbol}.standardUncertainty`,
          symbol,
        },
      );
    }
    standardUncertainty = numericInputToNumber(
      quantity.standardUncertainty,
      `${symbol}.standardUncertainty`,
      options,
    );
  } else if (
    typeA !== undefined &&
    !quantityHasExternalTypeBSource(quantity) &&
    !typeBRecordHasSource(quantity.typeB)
  ) {
    standardUncertainty = typeA.standardUncertainty;
    distribution =
      quantity.distribution === undefined &&
      quantity.typeB?.distribution === undefined
        ? "normal"
        : distribution;
  } else if (
    quantity.typeB !== undefined ||
    quantity.distribution !== undefined ||
    quantityHasExternalTypeBSource(quantity)
  ) {
    if (
      quantity.typeB !== undefined &&
      quantityHasExternalTypeBSource(quantity) &&
      typeBRecordHasSource(quantity.typeB)
    ) {
      throw makeError(
        ERROR_CODES.INVALID_TYPE_B_CONFIGURATION,
        "Do not split Type B source fields between quantity-level fields and quantity.typeB.",
        {
          path: `${symbol}.typeB`,
          symbol,
        },
      );
    }
    const typeBBase = quantity.typeB === undefined ? {} : quantity.typeB;
    const typeBInput: TypeBStandardUncertaintyInput = {
      ...(typeBBase as TypeBStandardUncertaintyInput),
      distribution,
      ...(quantity.halfWidth === undefined
        ? {}
        : { halfWidth: quantity.halfWidth }),
      ...(quantity.lowerLimit === undefined
        ? {}
        : { lowerLimit: quantity.lowerLimit }),
      ...(quantity.upperLimit === undefined
        ? {}
        : { upperLimit: quantity.upperLimit }),
      ...(quantity.expandedUncertainty === undefined
        ? {}
        : { expandedUncertainty: quantity.expandedUncertainty }),
      ...(quantity.coverageFactor === undefined
        ? {}
        : { coverageFactor: quantity.coverageFactor }),
    };
    const typeB = typeBStandardUncertainty(typeBInput, helperOptions);
    standardUncertainty = typeB.standardUncertainty;
    distribution = typeB.distribution;
  } else {
    throw makeError(
      ERROR_CODES.INVALID_UNCERTAINTY,
      "Quantity standard uncertainty is required.",
      { symbol, path: `${symbol}.standardUncertainty` },
    );
  }

  standardUncertainty = assertFiniteNonNegative(
    standardUncertainty,
    `${symbol}.standardUncertainty`,
  );
  const degreesOfFreedom = parseDegreesOfFreedom(
    quantity.degreesOfFreedom,
    typeA === undefined ? Number.POSITIVE_INFINITY : typeA.degreesOfFreedom,
    options,
    `${symbol}.degreesOfFreedom`,
  );
  const sensitivityCoefficient =
    quantity.sensitivityCoefficient === undefined
      ? undefined
      : numericInputToNumber(
          quantity.sensitivityCoefficient,
          `${symbol}.sensitivityCoefficient`,
          options,
        );
  if (
    sensitivityCoefficient !== undefined &&
    !Number.isFinite(sensitivityCoefficient)
  ) {
    throw makeError(
      ERROR_CODES.INVALID_INPUT,
      "Sensitivity coefficient must be finite.",
      { symbol, path: `${symbol}.sensitivityCoefficient` },
    );
  }

  const metadata = metadataForQuantity(quantity, symbol);
  return {
    symbol,
    estimateInput: estimate.input,
    estimateOutput: estimate.output,
    estimateCanonical: estimate.canonical,
    standardUncertainty,
    degreesOfFreedom,
    distribution,
    ...(quantity.unit === undefined ? {} : { unit: quantity.unit }),
    ...(sensitivityCoefficient === undefined ? {} : { sensitivityCoefficient }),
    ...(typeA === undefined ? {} : { typeA }),
    ...(metadata === undefined ? {} : { metadata }),
  };
}

function quantityCanonical(quantity: ResolvedQuantity): CanonicalJsonValue {
  return {
    symbol: quantity.symbol,
    estimate: quantity.estimateCanonical,
    standardUncertainty: quantity.standardUncertainty,
    degreesOfFreedom: Number.isFinite(quantity.degreesOfFreedom)
      ? quantity.degreesOfFreedom
      : "Infinity",
    distribution: quantity.distribution,
    unit: quantity.unit,
    sensitivityCoefficient: quantity.sensitivityCoefficient,
    metadata: quantity.metadata as CanonicalJsonValue | undefined,
  };
}

function resolveCompiledFormula(
  formula: unknown,
  symbols: readonly string[],
  options: NormalizedCalculationEngineOptions,
): CompiledFormula {
  if (typeof formula === "string") {
    return compileFormulaInternal(formula, options, {
      allowedVariables: symbols,
    });
  }
  if (!isCompiledFormula(formula)) {
    throw makeError(
      ERROR_CODES.INVALID_INPUT_SHAPE,
      "Measurement model formula must be a string or a CompiledFormula created by this package.",
      {
        path: "formula",
        valueType: valueKind(formula),
      },
    );
  }
  formula.assertCompatibleWithOptions(options);
  const symbolSet = new Set(symbols);
  for (const variable of formula.variables) {
    if (!symbolSet.has(variable)) {
      throw makeError(
        ERROR_CODES.UNKNOWN_IDENTIFIER,
        "Compiled formula references a variable not present in quantities.",
        {
          identifier: variable,
          variable,
          path: `formula.variables.${variable}`,
        },
      );
    }
  }
  return formula;
}

function outputNumber(
  value: number,
  options: NormalizedCalculationEngineOptions,
): NumericOutput {
  if (options.numericMode === "number") {
    const backend = new NumberBackend(
      options.decimalPrecision,
      options.maxExponentMagnitude,
      options.maxNumericInputLength,
      options.maxSignificantDigits,
    );
    return backend.toOutput(backend.fromNumber(value, "output"));
  }
  const backend = new DecimalBackend(
    options.decimalPrecision,
    options.maxExponentMagnitude,
    options.maxNumericInputLength,
    options.maxSignificantDigits,
  );
  return backend.toOutput(backend.fromNumber(value, "output"));
}

function outputDegreesOfFreedom(
  value: number,
  options: NormalizedCalculationEngineOptions,
): NumericOutput | "Infinity" {
  return Number.isFinite(value) ? outputNumber(value, options) : "Infinity";
}

function createZeroMatrix(size: number): number[][] {
  return Array.from({ length: size }, () =>
    Array.from({ length: size }, () => 0),
  );
}

function pairKey(symbolA: string, symbolB: string): string {
  return symbolA < symbolB
    ? `${symbolA}\u0000${symbolB}`
    : `${symbolB}\u0000${symbolA}`;
}

function assertRelationshipSymbol(
  value: unknown,
  path: string,
  symbolToIndex: ReadonlyMap<string, number>,
): string {
  if (typeof value !== "string") {
    throw makeError(
      ERROR_CODES.INVALID_RELATIONSHIP,
      "Relationship symbol must be a string.",
      { path, valueType: valueKind(value) },
    );
  }
  assertSafeIdentifier(value, 1024);
  if (!symbolToIndex.has(value)) {
    throw makeError(
      ERROR_CODES.UNKNOWN_RELATIONSHIP_SYMBOL,
      "Correlation or covariance references an unknown quantity.",
      { path, symbol: value },
    );
  }
  return value;
}

function validatePair(
  symbolAInput: unknown,
  symbolBInput: unknown,
  symbolToIndex: ReadonlyMap<string, number>,
  path: string,
  allowDiagonal: boolean,
): PairIndexes {
  const symbolA = assertRelationshipSymbol(
    symbolAInput,
    `${path}.symbols[0]`,
    symbolToIndex,
  );
  const symbolB = assertRelationshipSymbol(
    symbolBInput,
    `${path}.symbols[1]`,
    symbolToIndex,
  );
  if (!allowDiagonal && symbolA === symbolB) {
    throw makeError(
      ERROR_CODES.INVALID_RELATIONSHIP,
      "Pairwise relationship symbols must reference two different quantities.",
      { path, symbols: [symbolA, symbolB] },
    );
  }
  const i = symbolToIndex.get(symbolA);
  const j = symbolToIndex.get(symbolB);
  if (i === undefined || j === undefined) {
    throw makeError(
      ERROR_CODES.UNKNOWN_RELATIONSHIP_SYMBOL,
      "Correlation or covariance references an unknown quantity.",
      { path, symbolA, symbolB },
    );
  }
  return { i, j, key: pairKey(symbolA, symbolB), symbolA, symbolB };
}

function assertAlmostSame(
  existing: RelationshipEntry,
  next: RelationshipEntry,
  tolerance: number,
): void {
  if (Math.abs(existing.value - next.value) > tolerance) {
    throw makeError(
      ERROR_CODES.DUPLICATE_RELATIONSHIP,
      "Duplicate correlation/covariance relationship has conflicting values.",
      {
        path: `${next.source}(${next.symbolA},${next.symbolB})`,
        pair: [next.symbolA, next.symbolB],
        firstValue: existing.value,
        secondValue: next.value,
        source: next.source,
      },
    );
  }
}

function assertRelationshipSymbols(
  value: unknown,
  path: string,
  symbolToIndex: ReadonlyMap<string, number>,
  allowDiagonal: boolean,
): PairIndexes {
  if (!Array.isArray(value) || value.length !== 2) {
    throw makeError(
      ERROR_CODES.INVALID_RELATIONSHIP,
      "Relationship symbols must be an array with exactly two entries.",
      {
        path,
        valueType: valueKind(value),
        actualLength: Array.isArray(value) ? value.length : undefined,
      },
    );
  }
  assertDenseArray(value, path, ERROR_CODES.INVALID_RELATIONSHIP);
  return validatePair(value[0], value[1], symbolToIndex, path, allowDiagonal);
}

function assertNoUnsupportedRelationshipKeys(
  record: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  path: string,
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      throw makeError(
        ERROR_CODES.INVALID_RELATIONSHIP,
        "Relationship object contains an unsupported field.",
        { path: `${path}.${key}`, field: key },
      );
    }
  }
}

function collectRelationships(
  input:
    | MeasurementModelInput["correlations"]
    | MeasurementModelInput["covariances"],
  source: "correlation" | "covariance",
  symbolToIndex: ReadonlyMap<string, number>,
  options: NormalizedCalculationEngineOptions,
): Map<string, RelationshipEntry> {
  const map = new Map<string, RelationshipEntry>();
  if (input === undefined) return map;

  const apply = (
    pair: PairIndexes,
    valueInput: NumericInput,
    valuePath: string,
  ): void => {
    const value = numericInputToNumber(valueInput, valuePath, options);
    if (source === "correlation" && !(value >= -1 && value <= 1)) {
      throw makeError(
        ERROR_CODES.INVALID_CORRELATION,
        "Correlation coefficients must be between -1 and 1.",
        {
          path: valuePath,
          symbolA: pair.symbolA,
          symbolB: pair.symbolB,
          coefficient: value,
        },
      );
    }
    if (!Number.isFinite(value)) {
      throw makeError(
        ERROR_CODES.INVALID_UNCERTAINTY,
        "Covariance/correlation must be finite.",
        {
          path: valuePath,
          symbolA: pair.symbolA,
          symbolB: pair.symbolB,
          value,
        },
      );
    }
    const entry: RelationshipEntry = {
      key: pair.key,
      symbolA: pair.symbolA,
      symbolB: pair.symbolB,
      i: pair.i,
      j: pair.j,
      value,
      source,
    };
    const existing = map.get(pair.key);
    if (existing !== undefined)
      assertAlmostSame(existing, entry, options.covarianceMatrixTolerance);
    else map.set(pair.key, entry);
  };

  const parseObjectEntry = (entry: unknown, index: number): void => {
    const path = `${source}s[${index}]`;
    const record = assertPlainRecord(
      entry,
      path,
      ERROR_CODES.INVALID_RELATIONSHIP,
      "Relationship entry must be a tuple or plain object.",
    );
    assertNoDangerousKeys(record, path, ERROR_CODES.INVALID_RELATIONSHIP);
    const pair = assertRelationshipSymbols(
      record.symbols,
      `${path}.symbols`,
      symbolToIndex,
      false,
    );
    if (source === "correlation") {
      if (hasOwn(record, "covariance")) {
        throw makeError(
          ERROR_CODES.CONFLICTING_RELATIONSHIP_FIELDS,
          "Correlation entries must not contain covariance.",
          { path: `${path}.covariance` },
        );
      }
      const hasCoefficient = hasOwn(record, "coefficient");
      const hasCorrelation = hasOwn(record, "correlation");
      if (hasCoefficient && hasCorrelation) {
        throw makeError(
          ERROR_CODES.CONFLICTING_RELATIONSHIP_FIELDS,
          "Correlation entry must use exactly one of coefficient or correlation.",
          { path },
        );
      }
      if (!hasCoefficient && !hasCorrelation) {
        throw makeError(
          ERROR_CODES.INVALID_RELATIONSHIP,
          "Correlation entry requires coefficient or correlation.",
          { path },
        );
      }
      assertNoUnsupportedRelationshipKeys(
        record,
        new Set(["symbols", hasCoefficient ? "coefficient" : "correlation"]),
        path,
      );
      apply(
        pair,
        (hasCoefficient
          ? record.coefficient
          : record.correlation) as NumericInput,
        `${path}.${hasCoefficient ? "coefficient" : "correlation"}`,
      );
      return;
    }

    if (hasOwn(record, "coefficient") || hasOwn(record, "correlation")) {
      throw makeError(
        ERROR_CODES.CONFLICTING_RELATIONSHIP_FIELDS,
        "Covariance entries must not contain coefficient or correlation.",
        { path },
      );
    }
    if (!hasOwn(record, "covariance")) {
      throw makeError(
        ERROR_CODES.INVALID_RELATIONSHIP,
        "Covariance entry requires covariance.",
        { path },
      );
    }
    assertNoUnsupportedRelationshipKeys(
      record,
      new Set(["symbols", "covariance"]),
      path,
    );
    apply(pair, record.covariance as NumericInput, `${path}.covariance`);
  };

  if (Array.isArray(input)) {
    assertDenseArray(input, `${source}s`, ERROR_CODES.INVALID_RELATIONSHIP);
    for (let index = 0; index < input.length; index += 1) {
      const entry = input[index];
      if (Array.isArray(entry)) {
        const path = `${source}s[${index}]`;
        if (entry.length !== 3) {
          throw makeError(
            ERROR_CODES.INVALID_RELATIONSHIP,
            "Tuple relationship entries must have exactly three elements.",
            { path, actualLength: entry.length },
          );
        }
        assertDenseArray(entry, path, ERROR_CODES.INVALID_RELATIONSHIP);
        const pair = validatePair(
          entry[0],
          entry[1],
          symbolToIndex,
          path,
          false,
        );
        apply(pair, entry[2] as NumericInput, `${path}[2]`);
      } else {
        parseObjectEntry(entry, index);
      }
    }
  } else {
    const matrix = assertPlainRecord(
      input,
      `${source}s`,
      ERROR_CODES.INVALID_RELATIONSHIP,
      "Relationship matrix must be a plain object.",
    ) as PairwiseMatrixInput;
    assertNoDangerousKeys(
      matrix as unknown as Record<string, unknown>,
      `${source}s`,
      ERROR_CODES.INVALID_RELATIONSHIP,
    );
    for (const symbolA of Object.keys(matrix).sort()) {
      assertRelationshipSymbol(symbolA, `${source}s.${symbolA}`, symbolToIndex);
      const row = matrix[symbolA];
      const rowRecord = assertPlainRecord(
        row,
        `${source}s.${symbolA}`,
        ERROR_CODES.INVALID_RELATIONSHIP,
        "Relationship matrix row must be a plain object.",
      );
      assertNoDangerousKeys(
        rowRecord,
        `${source}s.${symbolA}`,
        ERROR_CODES.INVALID_RELATIONSHIP,
      );
      for (const symbolB of Object.keys(rowRecord).sort()) {
        const pair = validatePair(
          symbolA,
          symbolB,
          symbolToIndex,
          `${source}s.${symbolA}.${symbolB}`,
          true,
        );
        apply(
          pair,
          rowRecord[symbolB] as NumericInput,
          `${source}s.${symbolA}.${symbolB}`,
        );
      }
    }
  }
  return map;
}

interface CovarianceFromRelationships {
  readonly covariance: number[][];
  /**
   * Off-diagonal correlation/covariance entries actually declared. Empty
   * `correlations: []` / `covariances: []` collections count as none: they
   * declare no relationship, so the model is uncorrelated (review).
   */
  readonly relationshipCount: number;
  /**
   * The relationships as the calculation used them, for the canonical input:
   * one entry per pair, the value in canonical number text. `undefined` when
   * the field was not given at all.
   */
  readonly canonicalCorrelations: CanonicalJsonValue | undefined;
  readonly canonicalCovariances: CanonicalJsonValue | undefined;
}

function offDiagonalCount(relationships: ReadonlyMap<string, RelationshipEntry>): number {
  let count = 0;
  for (const entry of relationships.values()) if (entry.i !== entry.j) count += 1;
  return count;
}

function covarianceFromRelationships(
  quantities: readonly ResolvedQuantity[],
  input: MeasurementModelInput,
  symbolToIndex: ReadonlyMap<string, number>,
  options: NormalizedCalculationEngineOptions,
  diagnostics: CalculationDiagnostic[],
): CovarianceFromRelationships {
  const covariance = createZeroMatrix(quantities.length);
  for (let i = 0; i < quantities.length; i += 1) {
    const standardUncertainty = quantities[i]!.standardUncertainty;
    covariance[i]![i] = standardUncertainty * standardUncertainty;
  }

  const correlations = collectRelationships(
    input.correlations,
    "correlation",
    symbolToIndex,
    options,
  );
  const covariances = collectRelationships(
    input.covariances,
    "covariance",
    symbolToIndex,
    options,
  );

  for (const entry of [...correlations.values(), ...covariances.values()]) {
    if (entry.i === entry.j) {
      if (entry.source === "correlation") {
        if (Math.abs(entry.value - 1) > options.covarianceMatrixTolerance) {
          throw makeError(
            ERROR_CODES.INVALID_CORRELATION,
            "Correlation matrix diagonal entries must be 1.",
            { symbol: entry.symbolA, value: entry.value },
          );
        }
      } else {
        const expected = covariance[entry.i]![entry.i]!;
        // Relative tolerance: the variance diagonal scales as u² (audit H3).
        if (
          Math.abs(entry.value - expected) >
          options.covarianceMatrixTolerance *
            Math.max(Math.abs(expected), Number.MIN_VALUE)
        ) {
          throw makeError(
            ERROR_CODES.INVALID_COVARIANCE_MATRIX,
            "Covariance matrix diagonal contradicts quantity uncertainty.",
            { symbol: entry.symbolA, expected, actual: entry.value },
          );
        }
      }
    }
  }

  for (const [key, corr] of correlations) {
    if (corr.i === corr.j) continue;
    const expectedCovariance =
      corr.value *
      quantities[corr.i]!.standardUncertainty *
      quantities[corr.j]!.standardUncertainty;
    const cov = covariances.get(key);
    if (cov !== undefined) {
      // Relative tolerance: covariance scales as u_i·u_j (audit H3).
      const covScale =
        quantities[corr.i]!.standardUncertainty *
        quantities[corr.j]!.standardUncertainty;
      if (
        Math.abs(cov.value - expectedCovariance) >
        options.covarianceMatrixTolerance * Math.max(covScale, Number.MIN_VALUE)
      ) {
        throw makeError(
          ERROR_CODES.INVALID_COVARIANCE_MATRIX,
          "Correlation and covariance for the same pair are inconsistent.",
          {
            pair: [corr.symbolA, corr.symbolB],
            correlation: corr.value,
            covariance: cov.value,
            expectedCovariance,
          },
        );
      }
      continue;
    }
    covariance[corr.i]![corr.j] = expectedCovariance;
    covariance[corr.j]![corr.i] = expectedCovariance;
  }

  for (const cov of covariances.values()) {
    if (cov.i === cov.j) continue;
    covariance[cov.i]![cov.j] = cov.value;
    covariance[cov.j]![cov.i] = cov.value;
  }

  validateCovarianceMatrix(
    covariance,
    quantities,
    options.covarianceMatrixTolerance,
  );
  if (correlations.size > 0 || covariances.size > 0) {
    diagnostics.push({
      code: "COVARIANCE_TERMS_INCLUDED",
      severity: "info",
      message:
        "Combined standard uncertainty includes validated covariance/correlation terms.",
      details: {
        // Pairs, as in the canonical input: a matrix that also spells out its
        // diagonal declares no more relationships than a list of the pairs.
        correlations: offDiagonalCount(correlations),
        covariances: offDiagonalCount(covariances),
        covarianceMatrix: covariance.map((row) =>
          row.map((value) => numberText(value, options)),
        ),
      },
    });
  }
  const relationshipCount = offDiagonalCount(correlations) + offDiagonalCount(covariances);
  return {
    covariance,
    relationshipCount,
    canonicalCorrelations:
      input.correlations === undefined ? undefined : canonicalRelationships(correlations),
    canonicalCovariances:
      input.covariances === undefined ? undefined : canonicalRelationships(covariances),
  };
}

function validateCovarianceMatrix(
  matrix: readonly (readonly number[])[],
  quantities: readonly ResolvedQuantity[],
  tolerance: number,
): void {
  // Validate in dimensionless correlation space: a large variance elsewhere
  // must not relax the bounds or PSD test for a small-uncertainty pair.
  const normalized = createZeroMatrix(matrix.length);
  for (let i = 0; i < matrix.length; i += 1) {
    const row = matrix[i]!;
    if (row.length !== matrix.length) {
      throw makeError(
        ERROR_CODES.INVALID_COVARIANCE_MATRIX,
        "Covariance matrix must be square.",
        { row: i },
      );
    }
    for (let j = 0; j < matrix.length; j += 1) {
      const a = row[j] ?? Number.NaN;
      const b = matrix[j]?.[i] ?? Number.NaN;
      const bound =
        quantities[i]!.standardUncertainty * quantities[j]!.standardUncertainty;
      if (
        !Number.isFinite(a) ||
        !Number.isFinite(b) ||
        Math.abs(a - b) > tolerance * bound
      ) {
        throw makeError(
          ERROR_CODES.INVALID_COVARIANCE_MATRIX,
          "Covariance matrix must be symmetric and finite.",
          { i, j, a, b },
        );
      }
      if ((bound === 0 && a !== 0) || Math.abs(a) - bound > tolerance * bound) {
        throw makeError(
          ERROR_CODES.INVALID_COVARIANCE_MATRIX,
          "Covariance magnitude exceeds the product of standard uncertainties.",
          { i, j, covariance: a, bound },
        );
      }
      normalized[i]![j] = bound === 0 ? 0 : a / bound;
    }
  }
  const defect = correlationMatrixDefect(normalized, tolerance);
  if (defect === null) return;
  if (defect.kind === "negative_pivot") {
    throw makeError(
      ERROR_CODES.INVALID_COVARIANCE_MATRIX,
      "Covariance matrix is not positive semidefinite.",
      { pivot: defect.pivot, value: defect.value },
    );
  }
  throw makeError(
    ERROR_CODES.INVALID_COVARIANCE_MATRIX,
    "Covariance matrix is not positive semidefinite near a singular pivot.",
    { i: defect.row, j: defect.column, residual: defect.residual },
  );
}

function variablesInAst(
  ast: FormulaAstNode,
  variables = new Set<string>(),
): Set<string> {
  switch (ast.kind) {
    case "Variable":
      variables.add(ast.name);
      break;
    case "UnaryExpression":
      variablesInAst(ast.argument, variables);
      break;
    case "BinaryExpression":
      variablesInAst(ast.left, variables);
      variablesInAst(ast.right, variables);
      break;
    case "CallExpression":
      for (const arg of ast.args) variablesInAst(arg, variables);
      break;
    case "NumberLiteral":
      break;
  }
  return variables;
}

function nonSmoothFunctionsInAst(
  ast: FormulaAstNode,
  functions = new Set<SafeFunctionName>(),
): Set<SafeFunctionName> {
  if (ast.kind === "CallExpression") {
    if (NON_SMOOTH_FUNCTIONS.has(ast.functionName))
      functions.add(ast.functionName);
    for (const arg of ast.args) nonSmoothFunctionsInAst(arg, functions);
  } else if (ast.kind === "UnaryExpression")
    nonSmoothFunctionsInAst(ast.argument, functions);
  else if (ast.kind === "BinaryExpression") {
    nonSmoothFunctionsInAst(ast.left, functions);
    nonSmoothFunctionsInAst(ast.right, functions);
  }
  return functions;
}

function getNumberScopeForAst(
  ast: FormulaAstNode,
  quantities: readonly ResolvedQuantity[],
  options: NormalizedCalculationEngineOptions,
): Record<string, number> {
  const required = variablesInAst(ast);
  const scope: Record<string, number> = Object.create(null) as Record<
    string,
    number
  >;
  for (const quantity of quantities) {
    if (required.has(quantity.symbol)) {
      scope[quantity.symbol] = numericInputToNumber(
        quantity.estimateInput,
        `${quantity.symbol}.estimate`,
        options,
        true,
      );
    }
  }
  return scope;
}

function getDecimalScopeForAst(
  ast: FormulaAstNode,
  quantities: readonly ResolvedQuantity[],
  options: NormalizedCalculationEngineOptions,
): Record<string, DeterministicDecimal> {
  const required = variablesInAst(ast);
  const backend = new DecimalBackend(
    options.decimalPrecision,
    options.maxExponentMagnitude,
    options.maxNumericInputLength,
    options.maxSignificantDigits,
  );
  // Object.create(null) is typed `any`, so the annotation applies without an
  // assertion; a null prototype keeps dangerous keys out of the scope.
  const scope: Record<string, DeterministicDecimal> = Object.create(null);
  for (const quantity of quantities) {
    if (required.has(quantity.symbol)) {
      scope[quantity.symbol] = backend.fromInput(
        quantity.estimateInput,
        `${quantity.symbol}.estimate`,
      );
    }
  }
  return scope;
}

function assertGumFormulaSmoothness(
  input: MeasurementModelInput,
  formula: CompiledFormula,
  quantities: readonly ResolvedQuantity[],
): void {
  const nonSmooth = [...nonSmoothFunctionsInAst(formula.ast)].sort();
  if (nonSmooth.length === 0) return;
  const formulaVariables = new Set(formula.variables);
  const missing = quantities
    .filter(
      (q) =>
        formulaVariables.has(q.symbol) &&
        q.sensitivityCoefficient === undefined,
    )
    .map((q) => q.symbol);
  if (
    input.allowNonSmoothWithExplicitSensitivities === true &&
    missing.length === 0
  )
    return;
  throw makeError(
    ERROR_CODES.NON_DIFFERENTIABLE_MODEL,
    "GUM uncertainty propagation requires a differentiable model unless explicit sensitivities are supplied and explicitly allowed.",
    {
      functions: nonSmooth,
      variablesMissingExplicitSensitivity: missing,
      suggestedRemediation:
        "Provide sensitivityCoefficient for all variables affected by non-smooth functions and set allowNonSmoothWithExplicitSensitivities: true, or replace the model with a differentiable approximation.",
    },
  );
}

// Domain checks must see the same value the runtime sees: in decimal mode the
// argument is evaluated exactly (so an if_zero discriminator follows the branch
// the nominal evaluation takes, and an estimate a double cannot carry is not
// rejected for a domain probe — review of the pass-2 fix); only the resulting
// value is converted to a double for the range comparisons.
function evaluateDomainArgument(
  ast: FormulaAstNode,
  quantities: readonly ResolvedQuantity[],
  options: NormalizedCalculationEngineOptions,
): number {
  if (options.numericMode === "decimal") {
    const backend = new DecimalBackend(
      options.decimalPrecision,
      options.maxExponentMagnitude,
      options.maxNumericInputLength,
      options.maxSignificantDigits,
    );
    const scope = getDecimalScopeForAst(ast, quantities, options);
    return backend.toNumber(evaluateAst(ast, scope, backend));
  }
  const backend = new NumberBackend(
    options.decimalPrecision,
    options.maxExponentMagnitude,
    options.maxNumericInputLength,
    options.maxSignificantDigits,
  );
  const scope = getNumberScopeForAst(ast, quantities, options);
  return backend.toNumber(evaluateAst(ast, scope, backend));
}

function assertSmoothDomains(
  ast: FormulaAstNode,
  quantities: readonly ResolvedQuantity[],
  options: NormalizedCalculationEngineOptions,
): void {
  if (ast.kind === "CallExpression") {
    // if_zero only evaluates the taken branch at runtime, so domain checks must
    // follow the same branch — otherwise a benign untaken branch like
    // if_zero(x, 1, log(x)) at x = 0 would be falsely rejected (audit).
    if (ast.functionName === "if_zero" && ast.args.length === 3) {
      const discriminator = ast.args[0]!;
      assertSmoothDomains(discriminator, quantities, options);
      const discriminatorValue = evaluateDomainArgument(
        discriminator,
        quantities,
        options,
      );
      assertSmoothDomains(
        discriminatorValue === 0 ? ast.args[1]! : ast.args[2]!,
        quantities,
        options,
      );
      return;
    }
    for (const arg of ast.args) assertSmoothDomains(arg, quantities, options);
    const arg = ast.args[0];
    if (arg === undefined) return;
    if (
      ["sqrt", "log", "log10", "asin", "acos", "tan"].includes(ast.functionName)
    ) {
      const value = evaluateDomainArgument(arg, quantities, options);
      if (ast.functionName === "sqrt" && value < 0)
        throw makeError(
          ERROR_CODES.DOMAIN_ERROR,
          "sqrt domain requires x >= 0.",
          { value },
        );
      if (
        (ast.functionName === "log" || ast.functionName === "log10") &&
        value <= 0
      )
        throw makeError(
          ERROR_CODES.DOMAIN_ERROR,
          `${ast.functionName} domain requires x > 0.`,
          { value },
        );
      if (
        (ast.functionName === "asin" || ast.functionName === "acos") &&
        !(value >= -1 && value <= 1)
      )
        throw makeError(
          ERROR_CODES.DOMAIN_ERROR,
          `${ast.functionName} domain requires -1 <= x <= 1.`,
          { value },
        );
      if (ast.functionName === "tan" && Math.abs(Math.cos(value)) < 1e-12)
        throw makeError(
          ERROR_CODES.DOMAIN_ERROR,
          "tan argument is too close to a pole for GUM linearization.",
          { value },
        );
    }
    return;
  }
  if (ast.kind === "UnaryExpression")
    assertSmoothDomains(ast.argument, quantities, options);
  if (ast.kind === "BinaryExpression") {
    assertSmoothDomains(ast.left, quantities, options);
    assertSmoothDomains(ast.right, quantities, options);
  }
}

function resolveSensitivityCoefficients(
  formula: CompiledFormula,
  quantities: readonly ResolvedQuantity[],
  options: NormalizedCalculationEngineOptions,
  diagnostics: CalculationDiagnostic[],
): readonly number[] {
  const numberBackend = new NumberBackend(
    options.decimalPrecision,
    options.maxExponentMagnitude,
    options.maxNumericInputLength,
    options.maxSignificantDigits,
  );
  const decimalBackend = new DecimalBackend(
    options.decimalPrecision,
    options.maxExponentMagnitude,
    options.maxNumericInputLength,
    options.maxSignificantDigits,
  );
  const formulaVariableSet = new Set(formula.variables);

  return quantities.map((quantity) => {
    if (quantity.sensitivityCoefficient !== undefined) {
      diagnostics.push({
        code: "SENSITIVITY_USER_PROVIDED",
        severity: "info",
        message: `Sensitivity coefficient for ${quantity.symbol} was provided by the caller.`,
        details: { symbol: quantity.symbol },
      });
      return quantity.sensitivityCoefficient;
    }
    if (!formulaVariableSet.has(quantity.symbol)) {
      diagnostics.push({
        code: "QUANTITY_NOT_IN_FORMULA",
        severity: "warning",
        message: `Quantity ${quantity.symbol} is not referenced by the formula and has zero sensitivity.`,
        details: { symbol: quantity.symbol },
      });
      return 0;
    }

    const derivativeAst = symbolicDerivative(formula.ast, quantity.symbol);
    if (derivativeAst !== null) {
      try {
        // The derivative is evaluated with the mode's backend, like the
        // nominal value: exact rational arithmetic in decimal mode (0.4.0 —
        // up to 0.3.0 this went through doubles and silently rounded estimates
        // a double cannot carry, audit), IEEE doubles in number mode.
        const value =
          options.numericMode === "decimal"
            ? decimalBackend.toNumber(
                evaluateAst(
                  derivativeAst,
                  getDecimalScopeForAst(derivativeAst, quantities, options),
                  decimalBackend,
                ),
              )
            : numberBackend.toNumber(
                evaluateAst(
                  derivativeAst,
                  getNumberScopeForAst(derivativeAst, quantities, options),
                  numberBackend,
                ),
              );
        if (Number.isFinite(value)) {
          diagnostics.push({
            code: "SENSITIVITY_SYMBOLIC",
            severity: "info",
            message: `Sensitivity coefficient for ${quantity.symbol} was computed with symbolic differentiation.`,
            details: { symbol: quantity.symbol },
          });
          return value;
        }
      } catch (error) {
        // The work budget is the calculation's, not this derivative's: spent,
        // it ends the calculation. Anything else falls through to numerical
        // differentiation, with a diagnostic.
        if (isCalculationEngineError(error) && error.code === ERROR_CODES.ARITHMETIC_WORK_EXCEEDED) throw error;
      }
    }

    const estimates = getNumberScopeForAst(formula.ast, quantities, options);
    // The stencil spans the estimate ± its standard uncertainty (JCGM 100:2008,
    // 5.1.3, note 2): that is the interval the linearization has to hold over,
    // whatever the magnitude of the quantity. Up to 0.5.0 the step was
    // 1e-6·max(|x|, 1), absolute below 1: at x = 1e-6 it reached x = 0 (review).
    // A quantity with no uncertainty contributes nothing and keeps that step.
    //
    // The step is never below numericalDerivativeRelativeStep·|x|: a double
    // carries 16 digits, so a difference taken over x ± u with u/|x| = 1e-13
    // has three of them left, and below 1e-16 the stencil does not move at all.
    // Over an interval that narrow the wider stencil sees the same slope.
    const halfUncertainty = quantity.standardUncertainty / 2;
    const resolvableStep =
      options.numericalDerivativeRelativeStep * Math.abs(estimates[quantity.symbol] ?? 0);
    const uncertaintyStep = halfUncertainty > 0 ? Math.max(halfUncertainty, resolvableStep) : 0;
    const stepBasis =
      uncertaintyStep === 0 ? "relative" : uncertaintyStep === halfUncertainty ? "standardUncertainty" : "relativeFloor";
    const derivativeOptions = {
      maxExponentMagnitude: options.maxExponentMagnitude,
      decimalPrecision: options.decimalPrecision,
    };
    const numerical = numericalDerivative(formula.ast, quantity.symbol, estimates, {
      ...derivativeOptions,
      ...(uncertaintyStep > 0
        ? { step: uncertaintyStep }
        : { relativeStep: options.numericalDerivativeRelativeStep }),
    });
    const numericalHalfStep = numericalDerivative(formula.ast, quantity.symbol, estimates, {
      ...derivativeOptions,
      ...(uncertaintyStep > 0
        ? { step: uncertaintyStep / 2 }
        : { relativeStep: options.numericalDerivativeRelativeStep / 2 }),
    });
    // Relative to the sensitivities themselves: a floor of 1 hid the
    // instability of any coefficient well below 1.
    const sensitivityScale = Math.max(Math.abs(numerical), Math.abs(numericalHalfStep));
    const relativeDifference =
      sensitivityScale === 0 ? 0 : Math.abs(numerical - numericalHalfStep) / sensitivityScale;
    diagnostics.push({
      code: "SENSITIVITY_NUMERICAL_FALLBACK",
      severity: "warning",
      message: `Sensitivity coefficient for ${quantity.symbol} used deterministic numerical differentiation in double precision.`,
      details: {
        symbol: quantity.symbol,
        stepBasis,
        ...(uncertaintyStep > 0
          ? { step: uncertaintyStep }
          : { relativeStep: options.numericalDerivativeRelativeStep }),
        precision: "IEEE-754 double",
        relativeDifference,
      },
    });
    if (relativeDifference > 1e-4) {
      diagnostics.push({
        code: "LINEARIZATION_NUMERICAL_INSTABILITY",
        severity: "warning",
        message:
          "Finite-difference sensitivity appears unstable; GUM first-order linearization may be unreliable.",
        details: { symbol: quantity.symbol, relativeDifference },
      });
    }
    return numerical;
  });
}

// The most quantities for which every pair is probed (four evaluations a pair,
// 1 104 of them at this size); beyond it only each quantity on its own.
const SECOND_ORDER_MAX_PAIRED_QUANTITIES = 24;

// The second-order variance, as a fraction of the first-order one, from which
// leaving it out understates u_c by more than 5 %: 1/0.95² − 1. Five per cent
// is the most EA-4/02 M:2022 (6.3) lets the rounding of an uncertainty take
// away.
const SECOND_ORDER_SIGNIFICANT_FROM = 1 / (0.95 * 0.95) - 1;

/**
 * Whether first-order propagation is enough for this model at these estimates.
 *
 * GUM propagation keeps the linear term of the model. Where a sensitivity
 * vanishes, or changes over the reach of an input's uncertainty, that term
 * says little: y = x² at x = 0 with u(x) = 0.1 has c = 0 and came out with
 * u_c = 0 and U = 0 and nothing to say so, though y spreads by √2·u² = 0.014;
 * so did a·b with both estimates at 0, and cos θ at θ = 0, the cosine error of
 * an alignment (review). JCGM 100:2008, 5.1.2, note, gives the next terms; for
 * independent inputs with symmetric distributions the leading one is
 * Σ_i Σ_j ½ (∂²f/∂x_i∂x_j)² u_i² u_j².
 *
 * It is estimated here from the model itself: f at each estimate ± u gives
 * f_ii·u_i², and the four corners of each pair give f_ij·u_i·u_j. This runs in
 * double precision on the model as written, whatever the sensitivities came
 * from, and changes no result: when the term would raise u_c by more than 5 %
 * the model gets a warning with both figures. An estimate within one standard
 * uncertainty of where the model stops being defined (√x at x = 0.01 with
 * u = 0.02) gets one too.
 *
 * Left out: quantities with a sensitivity given by the caller, and models
 * with non-smooth functions, which only run on such sensitivities.
 */
function assessSecondOrderTerms(
  formula: CompiledFormula,
  quantities: readonly ResolvedQuantity[],
  combinedVariance: number,
  options: NormalizedCalculationEngineOptions,
  diagnostics: CalculationDiagnostic[],
): void {
  if (nonSmoothFunctionsInAst(formula.ast).size > 0) return;
  const backend = new NumberBackend(
    options.decimalPrecision,
    options.maxExponentMagnitude,
    options.maxNumericInputLength,
    options.maxSignificantDigits,
  );
  const formulaVariables = new Set(formula.variables);
  const scope: Record<string, number> = Object.create(null);
  const evaluateShifted = (shifts: readonly (readonly [string, number])[]): number | null => {
    const saved = shifts.map(([symbol]) => scope[symbol] ?? 0);
    try {
      for (const [symbol, shift] of shifts) scope[symbol] = (scope[symbol] ?? 0) + shift;
      return backend.toNumber(evaluateAst(formula.ast, scope, backend));
    } catch {
      return null;
    } finally {
      shifts.forEach(([symbol], index) => {
        scope[symbol] = saved[index] ?? 0;
      });
    }
  };

  let nominal: number | null;
  try {
    for (const quantity of quantities) {
      if (formulaVariables.has(quantity.symbol)) {
        scope[quantity.symbol] = numericInputToNumber(quantity.estimateInput, `${quantity.symbol}.estimate`, options);
      }
    }
    nominal = evaluateShifted([]);
  } catch {
    return;
  }
  if (nominal === null) return;

  const candidates = quantities.filter(
    (quantity) =>
      formulaVariables.has(quantity.symbol) &&
      quantity.sensitivityCoefficient === undefined &&
      quantity.standardUncertainty > 0,
  );
  const outsideDomain: string[] = [];
  const probed: ResolvedQuantity[] = [];
  const curvatures: number[] = [];
  let largest = Math.abs(nominal);
  for (const quantity of candidates) {
    const up = evaluateShifted([[quantity.symbol, quantity.standardUncertainty]]);
    const down = evaluateShifted([[quantity.symbol, -quantity.standardUncertainty]]);
    if (up === null || down === null) {
      outsideDomain.push(quantity.symbol);
      continue;
    }
    probed.push(quantity);
    curvatures.push(up + down - 2 * nominal);
    largest = Math.max(largest, Math.abs(up), Math.abs(down));
  }

  const pairsProbed = probed.length <= SECOND_ORDER_MAX_PAIRED_QUANTITIES;
  const mixedTerms: { readonly i: number; readonly j: number; readonly value: number }[] = [];
  if (pairsProbed) {
    for (let i = 0; i < probed.length; i += 1) {
      for (let j = i + 1; j < probed.length; j += 1) {
        const a = probed[i]!;
        const b = probed[j]!;
        const upUp = evaluateShifted([[a.symbol, a.standardUncertainty], [b.symbol, b.standardUncertainty]]);
        const upDown = evaluateShifted([[a.symbol, a.standardUncertainty], [b.symbol, -b.standardUncertainty]]);
        const downUp = evaluateShifted([[a.symbol, -a.standardUncertainty], [b.symbol, b.standardUncertainty]]);
        const downDown = evaluateShifted([[a.symbol, -a.standardUncertainty], [b.symbol, -b.standardUncertainty]]);
        if (upUp === null || upDown === null || downUp === null || downDown === null) continue;
        mixedTerms.push({ i, j, value: (upUp - upDown - downUp + downDown) / 4 });
        largest = Math.max(largest, Math.abs(upUp), Math.abs(upDown), Math.abs(downUp), Math.abs(downDown));
      }
    }
  }

  // A second difference of values of size `largest` carries a few units of
  // rounding in their last place: below that it is noise, not curvature.
  const resolution = 8 * Number.EPSILON * largest;
  const share = probed.map(() => 0);
  let secondOrderVariance = 0;
  curvatures.forEach((curvature, index) => {
    if (Math.abs(curvature) <= resolution) return;
    const term = 0.5 * curvature * curvature;
    secondOrderVariance += term;
    share[index] = (share[index] ?? 0) + term;
  });
  for (const { i, j, value } of mixedTerms) {
    if (Math.abs(value) <= resolution) continue;
    const term = value * value;
    secondOrderVariance += term;
    share[i] = (share[i] ?? 0) + term;
    share[j] = (share[j] ?? 0) + term;
  }

  for (const symbol of outsideDomain) {
    diagnostics.push({
      code: "LINEARIZATION_INTERVAL_OUTSIDE_DOMAIN",
      severity: "warning",
      message: `The model cannot be evaluated at the estimate of ${symbol} plus or minus its standard uncertainty; the linearization does not hold over that interval.`,
      details: { symbol, precision: "IEEE-754 double" },
    });
  }
  if (
    Number.isFinite(secondOrderVariance) &&
    secondOrderVariance > 0 &&
    secondOrderVariance > SECOND_ORDER_SIGNIFICANT_FROM * combinedVariance
  ) {
    diagnostics.push({
      code: "LINEARIZATION_SECOND_ORDER_SIGNIFICANT",
      severity: "warning",
      message:
        "Second-order terms of the model are significant over the estimates plus or minus their standard uncertainties: the first-order combined standard uncertainty understates the dispersion of the result by more than 5 % (JCGM 100:2008, 5.1.2, note).",
      details: {
        firstOrderStandardUncertainty: Math.sqrt(combinedVariance),
        secondOrderStandardUncertainty: Math.sqrt(secondOrderVariance),
        symbols: probed
          .filter((_, index) => (share[index] ?? 0) > 0.01 * secondOrderVariance)
          .map((quantity) => quantity.symbol),
        pairsProbed,
        precision: "IEEE-754 double",
      },
    });
  }
}

function estimateInputs(
  quantities: readonly ResolvedQuantity[],
): Record<string, NumericInput> {
  const estimates: Record<string, NumericInput> = Object.create(null) as Record<
    string,
    NumericInput
  >;
  for (const quantity of quantities)
    estimates[quantity.symbol] = quantity.estimateInput;
  return estimates;
}

function coverageProbabilityFromInput(input: MeasurementModelInput): number {
  const coverageProbability = input.coverageProbability ?? 0.95;
  if (
    typeof coverageProbability !== "number" ||
    !Number.isFinite(coverageProbability) ||
    !(coverageProbability > 0 && coverageProbability < 1)
  ) {
    throw makeError(
      ERROR_CODES.INVALID_PROBABILITY,
      "Coverage probability must be finite, greater than 0, and less than 1.",
      {
        path: "coverageProbability",
        coverageProbability:
          typeof coverageProbability === "number" ? String(coverageProbability) : valueKind(coverageProbability),
      },
    );
  }
  return coverageProbability;
}

export function evaluateMeasurementModelInternal(
  input: MeasurementModelInput,
  options: NormalizedCalculationEngineOptions,
): MeasurementModelResult {
  return withArithmeticBudget(() => evaluateMeasurementModelWithinBudget(input, options));
}

function evaluateMeasurementModelWithinBudget(
  input: MeasurementModelInput,
  options: NormalizedCalculationEngineOptions,
): MeasurementModelResult {
  const inputRecord = assertPlainRecord(
    input,
    "input",
    ERROR_CODES.INVALID_INPUT_SHAPE,
    "Measurement model input must be a plain object.",
  );
  assertNoDangerousKeys(inputRecord, "input", ERROR_CODES.INVALID_INPUT_SHAPE);
  assertAllowedKeys(
    inputRecord,
    MEASUREMENT_MODEL_INPUT_KEYS,
    "input",
    ERROR_CODES.UNSUPPORTED_INPUT_FIELD,
  );
  if (hasOwn(inputRecord, "allowNonSmoothWithExplicitSensitivities")) {
    assertBoolean(
      inputRecord.allowNonSmoothWithExplicitSensitivities,
      "allowNonSmoothWithExplicitSensitivities",
      ERROR_CODES.INVALID_INPUT_SHAPE,
    );
  }
  const quantitiesRecord = assertPlainRecord(
    inputRecord.quantities,
    "quantities",
    ERROR_CODES.INVALID_INPUT_SHAPE,
    "Measurement model quantities must be a plain object.",
  ) as Record<string, unknown>;
  assertNoDangerousKeys(
    quantitiesRecord,
    "quantities",
    ERROR_CODES.INVALID_INPUT_SHAPE,
  );
  assertSafeIdentifierRecord(quantitiesRecord, options.maxIdentifierLength);
  const symbols = Object.keys(quantitiesRecord).sort();
  if (symbols.length === 0)
    throw makeError(
      ERROR_CODES.INVALID_INPUT_SHAPE,
      "Measurement model requires at least one quantity.",
      { path: "quantities" },
    );
  // A formula of maxAstNodes nodes has at most half that many leaves, so no
  // formula can reference more quantities than this. Quantities outside the
  // formula are accepted, and the covariance matrix, its factorization and the
  // generalized Welch–Satterthwaite sums grow with the square and the cube of
  // their number: unbounded, a few thousand of them were minutes of work.
  const maxQuantities = Math.ceil(options.maxAstNodes / 2);
  if (symbols.length > maxQuantities)
    throw makeError(
      ERROR_CODES.INVALID_INPUT_SHAPE,
      "Measurement model declares more quantities than a formula within maxAstNodes can reference.",
      { path: "quantities", count: symbols.length, maxQuantities },
    );

  const typedInput = inputRecord as unknown as MeasurementModelInput;
  const quantities = symbols.map((symbol) =>
    resolveQuantity(
      symbol,
      assertQuantityShape(quantitiesRecord[symbol], symbol),
      options,
    ),
  );
  const compiledFormula = resolveCompiledFormula(
    inputRecord.formula,
    symbols,
    options,
  );
  const diagnostics: CalculationDiagnostic[] = [
    {
      code: "MEASUREMENT_MODEL_AUDIT_CONTEXT",
      severity: "info",
      message: "Measurement model audit context captured.",
      details: {
        variables: compiledFormula.variables,
        normalizedFormula: compiledFormula.normalizedFormula,
        normalizedAst: compiledFormula.normalizedAst,
      },
    },
  ];

  assertGumFormulaSmoothness(typedInput, compiledFormula, quantities);
  assertSmoothDomains(compiledFormula.ast, quantities, options);
  const yEvaluation = compiledFormula.evaluate(estimateInputs(quantities), {
    rejectUnusedInputs: false,
  });
  const sensitivities = resolveSensitivityCoefficients(
    compiledFormula,
    quantities,
    options,
    diagnostics,
  );

  const symbolToIndex = new Map<string, number>(
    quantities.map((quantity, index) => [quantity.symbol, index]),
  );
  const { covariance, relationshipCount, canonicalCorrelations, canonicalCovariances } = covarianceFromRelationships(
    quantities,
    typedInput,
    symbolToIndex,
    options,
    diagnostics,
  );

  let combinedVariance = 0;
  for (let i = 0; i < quantities.length; i += 1) {
    for (let j = 0; j < quantities.length; j += 1) {
      combinedVariance +=
        sensitivities[i]! * sensitivities[j]! * (covariance[i]?.[j] ?? 0);
    }
  }
  // Squares are written as products: `**` is not required to round a square
  // the way a multiplication does.
  const diagonalVarianceContributions = quantities.map((quantity, index) => {
    const sensitivity = sensitivities[index] ?? 0;
    return sensitivity * sensitivity * (quantity.standardUncertainty * quantity.standardUncertainty);
  });
  // Only absorb a NEGATIVE combined variance that is negligible RELATIVE to the
  // variance scale (rounding noise). An absolute clamp would silently turn a
  // genuinely non-PSD model into U = 0 on a certificate (audit H3); a large
  // negative value still falls through to the hard error below.
  const varianceReference = diagonalVarianceContributions.reduce(
    (sum, value) => sum + value,
    0,
  );
  if (
    combinedVariance < 0 &&
    Math.abs(combinedVariance) <=
      options.covarianceMatrixTolerance *
        Math.max(varianceReference, Number.MIN_VALUE)
  ) {
    combinedVariance = 0;
  }
  if (!Number.isFinite(combinedVariance) || combinedVariance < 0) {
    throw makeError(
      ERROR_CODES.INVALID_COVARIANCE_MATRIX,
      "Combined variance is negative or non-finite; check covariance/correlation inputs.",
      { combinedVariance },
    );
  }
  const combinedStandardUncertainty = Math.sqrt(combinedVariance);
  assessSecondOrderTerms(compiledFormula, quantities, combinedVariance, options, diagnostics);

  const rowContributionVariances = quantities.map((_, i) => {
    let row = 0;
    for (let j = 0; j < quantities.length; j += 1)
      row += sensitivities[j]! * (covariance[i]?.[j] ?? 0);
    return sensitivities[i]! * row;
  });

  const quantityDegreesOfFreedom = quantities.map(
    (quantity) => quantity.degreesOfFreedom,
  );
  const correlatedDegreesOfFreedom =
    resolveCorrelatedDegreesOfFreedomPolicy(inputRecord);
  // Based on the parsed entries, not on the presence of the fields: a model
  // that passes `correlations: []` declares no relationship and must take the
  // ordinary uncorrelated path, without the generalized diagnostic or a
  // fingerprinted policy (review). `volume-glassware` and `humidity-magnus`
  // ship exactly those empty collections.
  const hasDeclaredRelationships = relationshipCount > 0;
  let effectiveDegreesOfFreedom: number;
  if (hasDeclaredRelationships && correlatedDegreesOfFreedom === "generalized") {
    // Generalized Welch–Satterthwaite (0.4.0): b_i = c_i·u_i and the
    // correlation matrix recovered from the validated covariance matrix.
    const scaledUncertainties = quantities.map(
      (quantity, index) => sensitivities[index]! * quantity.standardUncertainty,
    );
    const correlationMatrix = quantities.map((rowQuantity, i) =>
      quantities.map((columnQuantity, j) => {
        if (i === j) return 1;
        const product =
          rowQuantity.standardUncertainty * columnQuantity.standardUncertainty;
        return product === 0 ? 0 : (covariance[i]?.[j] ?? 0) / product;
      }),
    );
    effectiveDegreesOfFreedom = generalizedWelchSatterthwaiteDegreesOfFreedom(
      combinedVariance,
      scaledUncertainties,
      correlationMatrix,
      quantityDegreesOfFreedom,
    );
    diagnostics.push({
      code: "EFFECTIVE_DEGREES_OF_FREEDOM_GENERALIZED",
      severity: "info",
      message:
        "Effective degrees of freedom computed with the Welch-Satterthwaite generalization for correlated input quantities (Castrup 2010/2020 Eq. 46; Willink 2007).",
      details: {
        policy: correlatedDegreesOfFreedom,
        effectiveDegreesOfFreedom: Number.isFinite(effectiveDegreesOfFreedom)
          ? effectiveDegreesOfFreedom
          : "Infinity",
      },
    });
  } else {
    effectiveDegreesOfFreedom = welchSatterthwaiteDegreesOfFreedom(
      combinedVariance,
      diagonalVarianceContributions,
      quantityDegreesOfFreedom,
    );
    if (hasDeclaredRelationships) {
      diagnostics.push({
        code: "WELCH_SATTERTHWAITE_CORRELATION_LIMITATION",
        severity: "warning",
        message:
          "Effective degrees of freedom uses diagonal variance contributions only (correlatedDegreesOfFreedom: \"diagonal\"); correlated models may require laboratory-specific validation.",
        details: {
          policy: correlatedDegreesOfFreedom,
          effectiveDegreesOfFreedom: Number.isFinite(effectiveDegreesOfFreedom)
            ? effectiveDegreesOfFreedom
            : "Infinity",
        },
      });
    }
  }

  const coverageProbability = coverageProbabilityFromInput(typedInput);
  const coverageFactor =
    typedInput.coverageFactor === undefined
      ? coverageFactorForProbability(
          coverageProbability,
          effectiveDegreesOfFreedom,
        )
      : numericInputToNumber(
          typedInput.coverageFactor,
          "coverageFactor",
          options,
        );
  if (!Number.isFinite(coverageFactor) || !(coverageFactor > 0))
    throw makeError(
      ERROR_CODES.INVALID_UNCERTAINTY,
      "Coverage factor must be positive and finite.",
      { coverageFactor },
    );
  const expandedUncertainty = coverageFactor * combinedStandardUncertainty;

  const sensitivityCoefficients: Record<string, NumericOutput> = Object.create(
    null,
  ) as Record<string, NumericOutput>;
  for (let i = 0; i < quantities.length; i += 1)
    sensitivityCoefficients[quantities[i]!.symbol] = outputNumber(
      sensitivities[i]!,
      options,
    );

  const uncertaintyBudget: UncertaintyBudgetEntry[] = quantities.map(
    (quantity, index) => {
      const contributionVariance = rowContributionVariances[index] as number;
      const contributionPercent =
        combinedVariance === 0
          ? 0
          : (100 * contributionVariance) / combinedVariance;
      return {
        symbol: quantity.symbol,
        estimate: quantity.estimateOutput,
        standardUncertainty: outputNumber(
          quantity.standardUncertainty,
          options,
        ),
        sensitivityCoefficient: outputNumber(sensitivities[index]!, options),
        contributionVariance: outputNumber(contributionVariance, options),
        contributionPercent: outputNumber(contributionPercent, options),
        degreesOfFreedom: outputDegreesOfFreedom(
          quantity.degreesOfFreedom,
          options,
        ),
        distribution: quantity.distribution,
        ...(quantity.unit === undefined ? {} : { unit: quantity.unit }),
        ...(quantity.metadata === undefined
          ? {}
          : { metadata: quantity.metadata }),
      };
    },
  );

  const canonicalCalculationInput: CanonicalJsonValue = {
    kind: "measurementModel",
    formulaFingerprint: compiledFormula.formulaFingerprint,
    quantities: quantities.map(quantityCanonical),
    correlations: canonicalCorrelations,
    covariances: canonicalCovariances,
    ...(hasDeclaredRelationships ? { correlatedDegreesOfFreedom } : {}),
    options: {
      numericMode: options.numericMode,
      angleMode: options.angleMode,
      decimalPrecision: options.decimalPrecision,
      maxExponentMagnitude: options.maxExponentMagnitude,
      maxNumericInputLength: options.maxNumericInputLength,
      maxSignificantDigits: options.maxSignificantDigits,
      coverageProbability,
      coverageFactor,
      engineVersion: options.engineVersion,
    },
  };

  const resultWithoutFingerprint: CanonicalJsonValue = {
    value: yEvaluation.valueText,
    combinedStandardUncertainty: numberText(
      combinedStandardUncertainty,
      options,
    ),
    expandedUncertainty: numberText(expandedUncertainty, options),
    coverageFactor: numberText(coverageFactor, options),
    coverageProbability,
    effectiveDegreesOfFreedom: Number.isFinite(effectiveDegreesOfFreedom)
      ? numberText(effectiveDegreesOfFreedom, options)
      : "Infinity",
    sensitivityCoefficients: outputRecordText(
      sensitivities,
      quantities,
      options,
    ),
    uncertaintyBudget: uncertaintyBudget.map((entry) =>
      budgetEntryCanonical(entry),
    ),
    diagnostics: diagnostics.map((diagnostic) =>
      diagnosticCanonical(diagnostic),
    ),
    formulaFingerprint: compiledFormula.formulaFingerprint,
    normalizedAst: compiledFormula.normalizedAst,
    normalizedFormula: compiledFormula.normalizedFormula,
  };
  const calculationFingerprint = fingerprintText(
    canonicalJson({
      input: canonicalCalculationInput,
      result: resultWithoutFingerprint,
    }),
  );
  const canonicalResultJson = canonicalJson({
    ...resultWithoutFingerprint,
    calculationFingerprint,
  });

  const result: MeasurementModelResult = {
    value: yEvaluation.value,
    combinedStandardUncertainty: outputNumber(
      combinedStandardUncertainty,
      options,
    ),
    expandedUncertainty: outputNumber(expandedUncertainty, options),
    coverageFactor: outputNumber(coverageFactor, options),
    coverageProbability,
    effectiveDegreesOfFreedom: outputDegreesOfFreedom(
      effectiveDegreesOfFreedom,
      options,
    ),
    sensitivityCoefficients: Object.freeze(sensitivityCoefficients),
    uncertaintyBudget: Object.freeze(
      uncertaintyBudget.map((entry) => freezeBudgetEntry(entry)),
    ),
    diagnostics: Object.freeze(
      diagnostics.map((diagnostic) => freezeDiagnostic(diagnostic)),
    ),
    formulaFingerprint: compiledFormula.formulaFingerprint,
    calculationFingerprint,
    canonicalResultJson,
    normalizedFormula: compiledFormula.normalizedFormula,
    normalizedAst: compiledFormula.normalizedAst,
  };
  validateMeasurementResult(result);
  return Object.freeze(result);
}

function freezeBudgetEntry(
  entry: UncertaintyBudgetEntry,
): UncertaintyBudgetEntry {
  return Object.freeze({
    ...entry,
    ...(entry.metadata === undefined
      ? {}
      : { metadata: deepFreezeJsonLike(entry.metadata) }),
  });
}

function freezeDiagnostic(
  diagnostic: CalculationDiagnostic,
): CalculationDiagnostic {
  return Object.freeze({
    ...diagnostic,
    ...(diagnostic.details === undefined
      ? {}
      : {
          details: deepFreezeJsonLike(diagnostic.details) as Record<
            string,
            unknown
          >,
        }),
  });
}

function validateMeasurementResult(result: MeasurementModelResult): void {
  const numbers: Array<[string, NumericOutput | "Infinity"]> = [
    ["value", result.value],
    ["combinedStandardUncertainty", result.combinedStandardUncertainty],
    ["expandedUncertainty", result.expandedUncertainty],
    ["coverageFactor", result.coverageFactor],
    ["effectiveDegreesOfFreedom", result.effectiveDegreesOfFreedom],
  ];
  for (const [path, value] of numbers) {
    if (value === "Infinity") continue;
    const numeric = Number(value);
    if (!Number.isFinite(numeric))
      throw makeError(
        ERROR_CODES.NON_FINITE_RESULT,
        "Measurement result contains a non-finite numeric field.",
        { path, value: String(value) },
      );
  }
  for (const [symbol, value] of Object.entries(
    result.sensitivityCoefficients,
  )) {
    if (!Number.isFinite(Number(value)))
      throw makeError(
        ERROR_CODES.NON_FINITE_RESULT,
        "Measurement result contains a non-finite sensitivity coefficient.",
        { symbol, value: String(value) },
      );
  }
  for (const entry of result.uncertaintyBudget) {
    for (const key of [
      "estimate",
      "standardUncertainty",
      "sensitivityCoefficient",
      "contributionVariance",
      "contributionPercent",
    ] as const) {
      if (!Number.isFinite(Number(entry[key])))
        throw makeError(
          ERROR_CODES.NON_FINITE_RESULT,
          "Measurement budget contains a non-finite numeric field.",
          { symbol: entry.symbol, field: key, value: String(entry[key]) },
        );
    }
  }
}

// The declared relationships as they enter the calculation fingerprint: the
// parsed pairs, not the text they were written in. Up to 0.5.0 the raw input was
// recorded, so "0.5", "0.50" and 5e-1, or the same pair given as a list and as
// both halves of a matrix, were four fingerprints for one model (review). The
// diagonal says nothing the quantities do not (it is checked against them) and
// is left out. Ordered by code unit, like every other sort of the canonical form.
function canonicalRelationships(
  relationships: ReadonlyMap<string, RelationshipEntry>,
): CanonicalJsonValue {
  const entries: { readonly symbols: readonly string[]; readonly value: string }[] = [];
  for (const entry of relationships.values()) {
    if (entry.i === entry.j) continue;
    entries.push({
      symbols: [entry.symbolA, entry.symbolB].sort(),
      value: canonicalRoundTripNumber(entry.value),
    });
  }
  return entries
    .map((entry) => ({ entry, key: canonicalJson(entry) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map(({ entry }) => entry);
}

function numberText(
  value: number,
  options: NormalizedCalculationEngineOptions,
): string {
  if (options.numericMode === "number") {
    const backend = new NumberBackend(
      options.decimalPrecision,
      options.maxExponentMagnitude,
      options.maxNumericInputLength,
      options.maxSignificantDigits,
    );
    return backend.toCanonicalString(
      backend.fromNumber(value, "canonical result value"),
    );
  }
  const backend = new DecimalBackend(
    options.decimalPrecision,
    options.maxExponentMagnitude,
    options.maxNumericInputLength,
    options.maxSignificantDigits,
  );
  return backend.toCanonicalString(
    backend.fromNumber(value, "canonical result value"),
  );
}

function outputRecordText(
  values: readonly number[],
  quantities: readonly ResolvedQuantity[],
  options: NormalizedCalculationEngineOptions,
): CanonicalJsonValue {
  const record: Record<string, CanonicalJsonValue> = {};
  for (let index = 0; index < quantities.length; index += 1)
    record[quantities[index]!.symbol] = numberText(values[index]!, options);
  return record;
}

function budgetEntryCanonical(
  entry: UncertaintyBudgetEntry,
): CanonicalJsonValue {
  return {
    symbol: entry.symbol,
    estimate: String(entry.estimate),
    standardUncertainty: String(entry.standardUncertainty),
    sensitivityCoefficient: String(entry.sensitivityCoefficient),
    contributionVariance: String(entry.contributionVariance),
    contributionPercent: String(entry.contributionPercent),
    degreesOfFreedom: String(entry.degreesOfFreedom),
    distribution: entry.distribution,
    unit: entry.unit,
    metadata: entry.metadata as CanonicalJsonValue | undefined,
  };
}

function diagnosticCanonical(
  diagnostic: CalculationDiagnostic,
): CanonicalJsonValue {
  return {
    code: diagnostic.code,
    severity: diagnostic.severity,
    message: diagnostic.message,
    details: diagnostic.details as CanonicalJsonValue | undefined,
  };
}
