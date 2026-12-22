import { canonicalTextOf } from "@calibra-facil/shared/decimal";
import { readDecimal } from "./decimal";
import { MethodDraftSchema } from "./schemas";
import { assertSafeUnknown, normalizeSafeMetadata } from "./safety";
import type {
  MethodCoverage,
  MethodAcceptanceCriterion,
  MethodCurveFit,
  MethodDraft,
  MethodFormula,
  MethodInput,
  MethodMeasurementModel,
  MethodPooledRepeatability,
  MethodPreviewScenario,
  MethodQuantity,
  MethodQuantityRelationship,
  MethodUncertainty,
  MethodValue,
  QuantitySource,
} from "./types";

export function parseMethodDraft(value: unknown): MethodDraft {
  assertSafeUnknown(value);
  return normalizeMethodDraft(MethodDraftSchema.parse(value));
}

function normalizeMethodDraft(draft: MethodDraft): MethodDraft {
  return {
    id: draft.id.trim(),
    version: draft.version,
    status: draft.status,
    name: draft.name.trim(),
    ...(draft.description ? { description: draft.description.trim() } : {}),
    ...(draft.assetTypeId ? { assetTypeId: draft.assetTypeId.trim() } : {}),
    ...(draft.discipline ? { discipline: draft.discipline.trim() } : {}),
    inputs: draft.inputs.map(normalizeMethodInput),
    formulas: draft.formulas.map(normalizeFormula),
    ...(draft.coverage ? { coverage: normalizeCoverage(draft.coverage) } : {}),
    measurementModels: draft.measurementModels.map(normalizeMeasurementModel),
    ...(draft.pooledRepeatabilities && draft.pooledRepeatabilities.length > 0
      ? {
          pooledRepeatabilities: draft.pooledRepeatabilities.map(
            normalizePooledRepeatability,
          ),
        }
      : {}),
    ...(draft.curveFits && draft.curveFits.length > 0
      ? { curveFits: draft.curveFits.map(normalizeCurveFit) }
      : {}),
    acceptanceCriteria: draft.acceptanceCriteria.map(
      normalizeAcceptanceCriterion,
    ),
    previewScenarios: draft.previewScenarios.map(normalizePreviewScenario),
    metadata: normalizeSafeMetadata(draft.metadata) ?? {},
  };
}

function normalizeCurveFit({
  sharedQuantities,
  ...fit
}: MethodCurveFit): MethodCurveFit {
  return {
    ...fit,
    key: fit.key.trim(),
    label: fit.label.trim(),
    tableKey: fit.tableKey.trim(),
    ...(fit.center !== undefined
      ? { center: canonicalTextOf(fit.center) ?? fit.center }
      : {}),
    ...(fit.evaluateAt
      ? {
          evaluateAt: fit.evaluateAt.map(
            (value) => canonicalTextOf(value) ?? value,
          ),
        }
      : {}),
    coverageProbability:
      canonicalTextOf(fit.coverageProbability) ?? fit.coverageProbability,
    ...(sharedQuantities && sharedQuantities.length > 0
      ? { sharedQuantities: [...sharedQuantities] }
      : {}),
    ...(fit.xUnit ? { xUnit: fit.xUnit.trim() } : {}),
    ...(fit.outputUnit ? { outputUnit: fit.outputUnit.trim() } : {}),
    ...(fit.metadata
      ? { metadata: normalizeSafeMetadata(fit.metadata) ?? {} }
      : {}),
  };
}

function normalizeCoverage(coverage: MethodCoverage): MethodCoverage {
  return coverage.kind === "probability"
    ? {
        kind: "probability",
        probability:
          canonicalTextOf(coverage.probability) ?? coverage.probability,
        ...(coverage.degreesOfFreedomRule
          ? { degreesOfFreedomRule: coverage.degreesOfFreedomRule }
          : {}),
      }
    : {
        kind: "factor",
        factor: canonicalTextOf(coverage.factor) ?? coverage.factor,
        probability:
          canonicalTextOf(coverage.probability) ?? coverage.probability,
      };
}

function normalizeMethodInput(input: MethodInput): MethodInput {
  switch (input.kind) {
    case "scalar":
      return {
        ...input,
        key: input.key.trim(),
        label: input.label.trim(),
        ...(input.unit ? { unit: input.unit.trim() } : {}),
        ...(input.defaultValue !== undefined
          ? { defaultValue: normalizeMethodValue(input.defaultValue) }
          : {}),
        ...(input.metadata
          ? { metadata: normalizeSafeMetadata(input.metadata) }
          : {}),
      };
    case "repeated_observation":
      return {
        ...input,
        key: input.key.trim(),
        label: input.label.trim(),
        ...(input.unit ? { unit: input.unit.trim() } : {}),
        ...(input.metadata
          ? { metadata: normalizeSafeMetadata(input.metadata) }
          : {}),
      };
    case "table":
      return {
        ...input,
        key: input.key.trim(),
        label: input.label.trim(),
        columns: input.columns.map((column) => ({
          ...column,
          key: column.key.trim(),
          label: column.label.trim(),
          ...(column.unit ? { unit: column.unit.trim() } : {}),
          ...(column.metadata
            ? { metadata: normalizeSafeMetadata(column.metadata) }
            : {}),
        })),
        ...(input.metadata
          ? { metadata: normalizeSafeMetadata(input.metadata) }
          : {}),
      };
    case "select":
      return {
        ...input,
        key: input.key.trim(),
        label: input.label.trim(),
        options: input.options.map((option) => option.trim()).sort(),
        ...(input.defaultValue
          ? { defaultValue: input.defaultValue.trim() }
          : {}),
        ...(input.metadata
          ? { metadata: normalizeSafeMetadata(input.metadata) }
          : {}),
      };
    case "boolean":
      return {
        ...input,
        key: input.key.trim(),
        label: input.label.trim(),
        ...(input.metadata
          ? { metadata: normalizeSafeMetadata(input.metadata) }
          : {}),
      };
    case "text":
      return {
        ...input,
        key: input.key.trim(),
        label: input.label.trim(),
        ...(input.metadata
          ? { metadata: normalizeSafeMetadata(input.metadata) }
          : {}),
      };
  }
}

function normalizeFormula(formula: MethodFormula): MethodFormula {
  return {
    ...formula,
    key: formula.key.trim(),
    label: formula.label.trim(),
    expression: normalizeExpression(formula.expression),
    ...(formula.scope
      ? {
          scope:
            formula.scope.kind === "table_row"
              ? {
                  kind: "table_row",
                  tableKey: formula.scope.tableKey.trim(),
                }
              : { kind: "scalar" },
        }
      : {}),
    ...(formula.outputUnit ? { outputUnit: formula.outputUnit.trim() } : {}),
    ...(formula.dependencies
      ? {
          dependencies: [
            ...new Set(formula.dependencies.map((key) => key.trim())),
          ].sort(),
        }
      : {}),
    ...(formula.metadata
      ? { metadata: normalizeSafeMetadata(formula.metadata) }
      : {}),
  };
}

function normalizeMeasurementModel(
  model: MethodMeasurementModel,
): MethodMeasurementModel {
  const common = {
    key: model.key.trim(),
    label: model.label.trim(),
    ...(model.scope
      ? {
          scope:
            model.scope.kind === "table_row"
              ? {
                  kind: "table_row" as const,
                  tableKey: model.scope.tableKey.trim(),
                }
              : { kind: "scalar" as const },
        }
      : {}),
    measurand: model.measurand.trim(),
    expression: normalizeExpression(model.expression),
    quantities: model.quantities.map(normalizeQuantity),
    ...(model.relationships
      ? {
          relationships: model.relationships.map(normalizeRelationship),
        }
      : {}),
    ...(model.outputUnit ? { outputUnit: model.outputUnit.trim() } : {}),
    ...(model.reporting ? { reporting: { ...model.reporting } } : {}),
    ...(model.metadata
      ? { metadata: normalizeSafeMetadata(model.metadata) }
      : {}),
  };
  return model.coverageProbability !== undefined
    ? {
        ...common,
        coverageProbability: normalizeMethodValue(model.coverageProbability),
        ...(model.degreesOfFreedomRule
          ? { degreesOfFreedomRule: model.degreesOfFreedomRule }
          : {}),
        ...(model.dominantContributionCoverage
          ? { dominantContributionCoverage: model.dominantContributionCoverage }
          : {}),
      }
    : {
        ...common,
        coverageFactor: normalizeMethodValue(model.coverageFactor),
        coverageFactorProbability: normalizeMethodValue(
          model.coverageFactorProbability,
        ),
      };
}

function normalizeRelationship(
  relationship: MethodQuantityRelationship,
): MethodQuantityRelationship {
  const between: [string, string] = [
    relationship.between[0].trim(),
    relationship.between[1].trim(),
  ];
  return {
    kind: relationship.kind,
    between,
    value: normalizeMethodValue(relationship.value),
  };
}

function normalizeQuantity(quantity: MethodQuantity): MethodQuantity {
  return {
    symbol: quantity.symbol.trim(),
    ...(quantity.label?.trim() ? { label: quantity.label.trim() } : {}),
    ...(quantity.source
      ? { source: normalizeQuantitySource(quantity.source) }
      : {}),
    ...(quantity.unit ? { unit: quantity.unit.trim() } : {}),
    uncertainty: normalizeUncertainty(quantity.uncertainty),
    ...(quantity.degreesOfFreedom !== undefined
      ? { degreesOfFreedom: normalizeMethodValue(quantity.degreesOfFreedom) }
      : {}),
    ...(quantity.sensitivity !== undefined
      ? { sensitivity: normalizeMethodValue(quantity.sensitivity) }
      : {}),
    ...(quantity.shared !== undefined ? { shared: quantity.shared } : {}),
    ...(quantity.metadata
      ? { metadata: normalizeSafeMetadata(quantity.metadata) }
      : {}),
  };
}

function normalizeUncertainty(
  uncertainty: MethodUncertainty,
): MethodUncertainty {
  switch (uncertainty.kind) {
    case "standard":
      return uncertainty.variance !== undefined
        ? {
            kind: "standard",
            variance: normalizeMethodValue(uncertainty.variance),
          }
        : {
            kind: "standard",
            standardUncertainty: normalizeMethodValue(
              uncertainty.standardUncertainty,
            ),
          };
    case "typeA":
      if (uncertainty.observations === undefined) {
        const averagedReadings = normalizeMethodValue(
          uncertainty.averagedReadings,
        );
        if (uncertainty.pooled !== undefined) {
          return {
            kind: "typeA",
            pooled: uncertainty.pooled.trim(),
            averagedReadings,
          };
        }
        return uncertainty.variance !== undefined
          ? {
              kind: "typeA",
              variance: normalizeMethodValue(uncertainty.variance),
              averagedReadings,
            }
          : {
              kind: "typeA",
              standardDeviation: normalizeMethodValue(
                uncertainty.standardDeviation,
              ),
              averagedReadings,
            };
      }
      return {
        kind: "typeA",
        observations:
          uncertainty.observations.kind === "series"
            ? {
                kind: "series",
                inputKey: uncertainty.observations.inputKey.trim(),
              }
            : {
                kind: "values",
                sources: uncertainty.observations.sources.map(
                  normalizeQuantitySource,
                ),
              },
      };
    case "normal":
      return {
        kind: "normal",
        expandedUncertainty: normalizeMethodValue(
          uncertainty.expandedUncertainty,
        ),
        coverageFactor: normalizeMethodValue(uncertainty.coverageFactor),
      };
    case "custom":
      return uncertainty.limits
        ? {
            kind: "custom",
            divisor: normalizeMethodValue(uncertainty.divisor),
            limits: normalizeLimits(uncertainty.limits),
          }
        : {
            kind: "custom",
            divisor: normalizeMethodValue(uncertainty.divisor),
            halfWidth: normalizeMethodValue(uncertainty.halfWidth),
          };
    case "measurementModel":
      return { kind: "measurementModel", key: uncertainty.key.trim() };
    case "trapezoidal": {
      const beta = normalizeMethodValue(uncertainty.beta);
      return uncertainty.limits
        ? {
            kind: "trapezoidal",
            beta,
            limits: normalizeLimits(uncertainty.limits),
          }
        : {
            kind: "trapezoidal",
            beta,
            halfWidth: normalizeMethodValue(uncertainty.halfWidth),
          };
    }
    case "curvilinearTrapezoid": {
      const limitHalfWidth = normalizeMethodValue(uncertainty.limitHalfWidth);
      return uncertainty.limits
        ? {
            kind: "curvilinearTrapezoid",
            limitHalfWidth,
            limits: normalizeLimits(uncertainty.limits),
          }
        : {
            kind: "curvilinearTrapezoid",
            limitHalfWidth,
            halfWidth: normalizeMethodValue(uncertainty.halfWidth),
          };
    }
    default:
      return uncertainty.limits
        ? {
            kind: uncertainty.kind,
            limits: normalizeLimits(uncertainty.limits),
          }
        : {
            kind: uncertainty.kind,
            halfWidth: normalizeMethodValue(uncertainty.halfWidth),
          };
  }
}

function normalizePooledRepeatability(
  pooled: MethodPooledRepeatability,
): MethodPooledRepeatability {
  return {
    key: pooled.key.trim(),
    label: pooled.label.trim(),
    ...(pooled.unit ? { unit: pooled.unit.trim() } : {}),
    standardDeviation: normalizeMethodValue(pooled.standardDeviation),
    degreesOfFreedom: normalizeMethodValue(pooled.degreesOfFreedom),
    basis: pooled.basis.trim(),
  };
}

function normalizeLimits(limits: { lower: MethodValue; upper: MethodValue }): {
  lower: MethodValue;
  upper: MethodValue;
} {
  return {
    lower: normalizeMethodValue(limits.lower),
    upper: normalizeMethodValue(limits.upper),
  };
}

function normalizeQuantitySource(source: QuantitySource): QuantitySource {
  if (source.kind === "constant") {
    return { kind: "constant", value: normalizeMethodValue(source.value) };
  }
  if (source.kind === "table_column") {
    return {
      kind: "table_column",
      tableKey: source.tableKey.trim(),
      columnKey: source.columnKey.trim(),
    };
  }
  return { ...source, key: source.key.trim() };
}

function normalizeAcceptanceCriterion(
  criterion: MethodAcceptanceCriterion,
): MethodAcceptanceCriterion {
  return {
    ...criterion,
    key: criterion.key.trim(),
    label: criterion.label.trim(),
    expression: normalizeExpression(criterion.expression),
    message: criterion.message.trim(),
  };
}

function normalizePreviewScenario(
  scenario: MethodPreviewScenario,
): MethodPreviewScenario {
  return {
    ...scenario,
    key: scenario.key.trim(),
    label: scenario.label.trim(),
  };
}

function normalizeExpression(expression: string): string {
  return expression.trim().replace(/\s+/g, " ");
}

export function normalizeMethodValue(value: MethodValue): MethodValue {
  const reading = readDecimal(value);
  if (reading.ok) return reading.text;
  return typeof value === "string" ? normalizeExpression(value) : value;
}
