import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import {
  DEGREES_OF_FREEDOM_RULES,
  DOMINANT_CONTRIBUTION_COVERAGES,
  METHOD_QUANTITY_RELATIONSHIP_KINDS,
  METHOD_UNCERTAINTY_KINDS,
  type DegreesOfFreedomRule,
  type DominantContributionCoverage,
} from '@calibra-facil/shared'
import {
  formatDecimalInput,
  readDecimalInput,
} from '@calibra-facil/shared/decimal'

import type {
  MethodDraftCoverage,
  MethodDraftMeasurementModel,
  MethodDraftMeasurementModelQuantity,
  MethodDraftMeasurementModelSource,
  MethodDraftPooledRepeatability,
  MethodDraftRelationship,
  MethodDraftUncertainty,
  MethodDraftValue,
} from './types'

export type UncertaintyKind = (typeof METHOD_UNCERTAINTY_KINDS)[number]
export type RelationshipKind =
  (typeof METHOD_QUANTITY_RELATIONSHIP_KINDS)[number]
export type CoverageMode = 'probability' | 'factor'
export type BoundMode = 'halfWidth' | 'limits'
export type TypeAMode =
  | 'series'
  | 'values'
  | 'standardDeviation'
  | 'variance'
  | 'pooled'
export type StandardMode = 'standardUncertainty' | 'variance'

export const UNCERTAINTY_KINDS: readonly UncertaintyKind[] =
  METHOD_UNCERTAINTY_KINDS
export const RELATIONSHIP_KINDS: readonly RelationshipKind[] =
  METHOD_QUANTITY_RELATIONSHIP_KINDS
export const COVERAGE_MODES: readonly CoverageMode[] = ['probability', 'factor']
export const BOUND_MODES: readonly BoundMode[] = ['halfWidth', 'limits']
export const TYPE_A_MODES: readonly TypeAMode[] = [
  'series',
  'values',
  'standardDeviation',
  'variance',
  'pooled',
]
export const STANDARD_MODES: readonly StandardMode[] = [
  'standardUncertainty',
  'variance',
]

export const DEFAULT_COVERAGE_PROBABILITY = '0.9545'
const DEFAULT_COVERAGE_FACTOR = '2'

const UNCERTAINTY_KIND_LABELS = {
  standard: msg`Incerteza-padrão informada`,
  typeA: msg`Tipo A (repetibilidade)`,
  normal: msg`Normal (incerteza expandida e k)`,
  rectangular: msg`Retangular`,
  triangular: msg`Triangular`,
  uShaped: msg`Em U`,
  trapezoidal: msg`Trapezoidal`,
  curvilinearTrapezoid: msg`Trapezoidal curvilínea (limites inexatos)`,
  custom: msg`Divisor informado`,
  measurementModel: msg`Resultado de outro modelo`,
} as const satisfies Record<UncertaintyKind, MessageDescriptor>

export type SharedMode = 'unstated' | 'shared' | 'own'

export const SHARED_MODES: readonly SharedMode[] = ['unstated', 'shared', 'own']

const SHARED_MODE_LABELS = {
  unstated: msg`Não declarado`,
  shared: msg`A mesma grandeza nos modelos ligados`,
  own: msg`Uma grandeza própria deste modelo`,
} as const satisfies Record<SharedMode, MessageDescriptor>

export function sharedModeLabel(mode: SharedMode): string {
  return i18n._(SHARED_MODE_LABELS[mode])
}

export function sharedModeOf(
  quantity: MethodDraftMeasurementModelQuantity,
): SharedMode {
  if (quantity.shared === undefined) return 'unstated'
  return quantity.shared ? 'shared' : 'own'
}

export function withSharedMode(
  quantity: MethodDraftMeasurementModelQuantity,
  mode: SharedMode | null,
): MethodDraftMeasurementModelQuantity {
  const { shared: _shared, ...rest } = quantity
  if (mode === null || mode === 'unstated') return rest
  return { ...rest, shared: mode === 'shared' }
}

export function parseSharedMode(value: string | null): SharedMode | null {
  return pick(SHARED_MODES, value)
}

export function withUncertaintyKind(
  quantity: MethodDraftMeasurementModelQuantity,
  kind: UncertaintyKind,
  defaultSource: MethodDraftMeasurementModelSource,
  firstModel: string,
): MethodDraftMeasurementModelQuantity {
  const {
    source,
    degreesOfFreedom: _dof,
    sensitivity: _sensitivity,
    shared: _shared,
    ...identity
  } = quantity
  if (kind === 'measurementModel') {
    return { ...identity, uncertainty: { kind, key: firstModel } }
  }
  const uncertainty = uncertaintyForKind(
    kind,
    quantity.uncertainty,
    defaultSource,
  )
  if (quantity.uncertainty.kind === 'measurementModel') {
    return { ...identity, source: source ?? defaultSource, uncertainty }
  }
  return { ...quantity, uncertainty }
}

const RELATIONSHIP_KIND_LABELS = {
  correlation: msg`Correlação`,
  covariance: msg`Covariância`,
} as const satisfies Record<RelationshipKind, MessageDescriptor>

const COVERAGE_MODE_LABELS = {
  probability: msg`Probabilidade de abrangência`,
  factor: msg`Fator de abrangência fixo`,
} as const satisfies Record<CoverageMode, MessageDescriptor>

const DEGREES_OF_FREEDOM_RULE_LABELS = {
  truncated: msg`Truncados para o inteiro abaixo`,
  fractional: msg`Com a fração`,
} as const satisfies Record<DegreesOfFreedomRule, MessageDescriptor>

const DOMINANT_CONTRIBUTION_COVERAGE_LABELS = {
  distribution_factor: msg`Fator da distribuição dominante`,
  student_t: msg`Fator da distribuição t de Student`,
} as const satisfies Record<DominantContributionCoverage, MessageDescriptor>

export function degreesOfFreedomRuleLabel(rule: DegreesOfFreedomRule): string {
  return i18n._(DEGREES_OF_FREEDOM_RULE_LABELS[rule])
}

export function dominantContributionCoverageLabel(
  choice: DominantContributionCoverage,
): string {
  return i18n._(DOMINANT_CONTRIBUTION_COVERAGE_LABELS[choice])
}

export function parseDegreesOfFreedomRule(
  value: string | null,
): DegreesOfFreedomRule | null {
  return pick(DEGREES_OF_FREEDOM_RULES, value)
}

export function parseDominantContributionCoverage(
  value: string | null,
): DominantContributionCoverage | null {
  return pick(DOMINANT_CONTRIBUTION_COVERAGES, value)
}

const BOUND_MODE_LABELS = {
  halfWidth: msg`Semiamplitude`,
  limits: msg`Limites inferior e superior`,
} as const satisfies Record<BoundMode, MessageDescriptor>

const TYPE_A_MODE_LABELS = {
  series: msg`Série de um campo repetido`,
  values: msg`Valores de várias fontes`,
  standardDeviation: msg`Desvio-padrão de uma leitura, de um ensaio separado`,
  variance: msg`Variância de uma leitura, de um ensaio separado`,
  pooled: msg`Repetibilidade combinada do histórico do método`,
} as const satisfies Record<TypeAMode, MessageDescriptor>

const STANDARD_MODE_LABELS = {
  standardUncertainty: msg`Pela incerteza-padrão`,
  variance: msg`Pela variância`,
} as const satisfies Record<StandardMode, MessageDescriptor>

export function standardModeLabel(mode: StandardMode): string {
  return i18n._(STANDARD_MODE_LABELS[mode])
}

export function parseStandardMode(value: string | null): StandardMode | null {
  return pick(STANDARD_MODES, value)
}

export function standardModeOf(
  uncertainty: MethodDraftUncertainty,
): StandardMode {
  return uncertainty.kind === 'standard' && uncertainty.variance !== undefined
    ? 'variance'
    : 'standardUncertainty'
}

export function withStandardMode(
  uncertainty: MethodDraftUncertainty,
  mode: StandardMode,
): MethodDraftUncertainty {
  if (uncertainty.kind !== 'standard' || standardModeOf(uncertainty) === mode) {
    return uncertainty
  }
  const value =
    uncertainty.variance !== undefined
      ? uncertainty.variance
      : uncertainty.standardUncertainty
  return mode === 'variance'
    ? { kind: 'standard', variance: value }
    : { kind: 'standard', standardUncertainty: value }
}

export function typeAModeOf(uncertainty: MethodDraftUncertainty): TypeAMode {
  if (uncertainty.kind !== 'typeA') return 'series'
  if (uncertainty.observations !== undefined) {
    return uncertainty.observations.kind
  }
  if (uncertainty.pooled !== undefined) return 'pooled'
  return uncertainty.variance !== undefined ? 'variance' : 'standardDeviation'
}

export function uncertaintyKindLabel(kind: UncertaintyKind): string {
  return i18n._(UNCERTAINTY_KIND_LABELS[kind])
}

export function relationshipKindLabel(kind: RelationshipKind): string {
  return i18n._(RELATIONSHIP_KIND_LABELS[kind])
}

export function coverageModeLabel(mode: CoverageMode): string {
  return i18n._(COVERAGE_MODE_LABELS[mode])
}

export function boundModeLabel(mode: BoundMode): string {
  return i18n._(BOUND_MODE_LABELS[mode])
}

export function typeAModeLabel(mode: TypeAMode): string {
  return i18n._(TYPE_A_MODE_LABELS[mode])
}

function pick<T extends string>(
  options: readonly T[],
  value: string | null,
): T | null {
  return options.find((option) => option === value) ?? null
}

export function parseUncertaintyKind(
  value: string | null,
): UncertaintyKind | null {
  return pick(UNCERTAINTY_KINDS, value)
}

export function parseRelationshipKind(
  value: string | null,
): RelationshipKind | null {
  return pick(RELATIONSHIP_KINDS, value)
}

export function parseCoverageMode(value: string | null): CoverageMode | null {
  return pick(COVERAGE_MODES, value)
}

export function parseBoundMode(value: string | null): BoundMode | null {
  return pick(BOUND_MODES, value)
}

export function parseTypeAMode(value: string | null): TypeAMode | null {
  return pick(TYPE_A_MODES, value)
}

export type ModelCoverage =
  | {
      mode: 'probability'
      value: MethodDraftValue
      rule?: DegreesOfFreedomRule
      dominant?: DominantContributionCoverage
    }
  | { mode: 'factor'; value: MethodDraftValue; claimed: MethodDraftValue }

export function coverageOf(model: MethodDraftMeasurementModel): ModelCoverage {
  return model.coverageFactor !== undefined
    ? {
        mode: 'factor',
        value: model.coverageFactor,
        claimed: model.coverageFactorProbability,
      }
    : {
        mode: 'probability',
        value: model.coverageProbability ?? '',
        ...(model.degreesOfFreedomRule
          ? { rule: model.degreesOfFreedomRule }
          : {}),
        ...(model.dominantContributionCoverage
          ? { dominant: model.dominantContributionCoverage }
          : {}),
      }
}

export function withCoverage(
  model: MethodDraftMeasurementModel,
  coverage: ModelCoverage,
): MethodDraftMeasurementModel {
  const {
    coverageProbability: _probability,
    coverageFactor: _factor,
    coverageFactorProbability: _claimed,
    degreesOfFreedomRule: _rule,
    dominantContributionCoverage: _dominant,
    ...rest
  } = model
  return coverage.mode === 'factor'
    ? {
        ...rest,
        coverageFactor: coverage.value,
        coverageFactorProbability: coverage.claimed,
      }
    : {
        ...rest,
        coverageProbability: coverage.value,
        ...(coverage.rule ? { degreesOfFreedomRule: coverage.rule } : {}),
        ...(coverage.dominant
          ? { dominantContributionCoverage: coverage.dominant }
          : {}),
      }
}

export function withDegreesOfFreedomRule(
  model: MethodDraftMeasurementModel,
  rule: DegreesOfFreedomRule,
): MethodDraftMeasurementModel {
  const current = coverageOf(model)
  return current.mode === 'probability'
    ? withCoverage(model, { ...current, rule })
    : model
}

export function withDominantContributionCoverage(
  model: MethodDraftMeasurementModel,
  dominant: DominantContributionCoverage,
): MethodDraftMeasurementModel {
  const current = coverageOf(model)
  return current.mode === 'probability'
    ? withCoverage(model, { ...current, dominant })
    : model
}

export function withCoverageValue(
  model: MethodDraftMeasurementModel,
  text: string,
): MethodDraftMeasurementModel {
  return withCoverage(model, { ...coverageOf(model), value: text })
}

export function withClaimedProbability(
  model: MethodDraftMeasurementModel,
  text: string,
): MethodDraftMeasurementModel {
  const current = coverageOf(model)
  return current.mode === 'factor'
    ? withCoverage(model, { ...current, claimed: text })
    : model
}

export function switchCoverageMode(
  model: MethodDraftMeasurementModel,
  mode: CoverageMode,
): MethodDraftMeasurementModel {
  const current = coverageOf(model)
  if (current.mode === mode) return model
  return withCoverage(
    model,
    mode === 'factor'
      ? {
          mode,
          value: localized(DEFAULT_COVERAGE_FACTOR),
          claimed: localized(DEFAULT_COVERAGE_PROBABILITY),
        }
      : { mode, value: localized(DEFAULT_COVERAGE_PROBABILITY) },
  )
}

export function boundModeOf(uncertainty: MethodDraftUncertainty): BoundMode {
  return 'limits' in uncertainty && uncertainty.limits !== undefined
    ? 'limits'
    : 'halfWidth'
}

function valueIn(
  uncertainty: MethodDraftUncertainty | undefined,
  key: 'standardUncertainty' | 'expandedUncertainty' | 'halfWidth',
): MethodDraftValue {
  if (!uncertainty) return '0'
  if (key === 'standardUncertainty' && uncertainty.kind === 'standard') {
    return uncertainty.standardUncertainty ?? '0'
  }
  if (key === 'expandedUncertainty' && uncertainty.kind === 'normal') {
    return uncertainty.expandedUncertainty
  }
  if (
    key === 'halfWidth' &&
    uncertainty.kind !== 'standard' &&
    uncertainty.kind !== 'typeA' &&
    uncertainty.kind !== 'normal' &&
    uncertainty.kind !== 'measurementModel' &&
    uncertainty.halfWidth !== undefined
  ) {
    return uncertainty.halfWidth
  }
  return '0'
}

export function uncertaintyForKind(
  kind: UncertaintyKind,
  previous: MethodDraftUncertainty | undefined,
  defaultSource: MethodDraftMeasurementModelSource,
): MethodDraftUncertainty {
  switch (kind) {
    case 'standard':
      return {
        kind,
        standardUncertainty: valueIn(previous, 'standardUncertainty'),
      }
    case 'typeA':
      return {
        kind,
        observations: {
          kind: 'values',
          sources: [defaultSource, defaultSource],
        },
      }
    case 'normal':
      return {
        kind,
        expandedUncertainty: valueIn(previous, 'expandedUncertainty'),
        coverageFactor: localized(DEFAULT_COVERAGE_FACTOR),
      }
    case 'rectangular':
    case 'triangular':
    case 'uShaped':
      return { kind, halfWidth: valueIn(previous, 'halfWidth') }
    case 'trapezoidal':
      return {
        kind,
        beta: localized('0.5'),
        halfWidth: valueIn(previous, 'halfWidth'),
      }
    case 'curvilinearTrapezoid':
      return {
        kind,
        limitHalfWidth: '0',
        halfWidth: valueIn(previous, 'halfWidth'),
      }
    case 'measurementModel':
      return previous?.kind === 'measurementModel'
        ? previous
        : { kind, key: '' }
    case 'custom':
      return {
        kind,
        divisor: localized('1'),
        halfWidth: valueIn(previous, 'halfWidth'),
      }
    default: {
      const unhandled: never = kind
      return unhandled
    }
  }
}

export function withBoundMode(
  uncertainty: MethodDraftUncertainty,
  mode: BoundMode,
): MethodDraftUncertainty {
  if (
    uncertainty.kind === 'standard' ||
    uncertainty.kind === 'typeA' ||
    uncertainty.kind === 'normal' ||
    uncertainty.kind === 'measurementModel' ||
    boundModeOf(uncertainty) === mode
  ) {
    return uncertainty
  }
  const half = valueIn(uncertainty, 'halfWidth')
  const limits = { lower: '0', upper: half }
  if (uncertainty.kind === 'trapezoidal') {
    return mode === 'limits'
      ? { kind: 'trapezoidal', beta: uncertainty.beta, limits }
      : { kind: 'trapezoidal', beta: uncertainty.beta, halfWidth: half }
  }
  if (uncertainty.kind === 'curvilinearTrapezoid') {
    const limitHalfWidth = uncertainty.limitHalfWidth
    return mode === 'limits'
      ? { kind: 'curvilinearTrapezoid', limitHalfWidth, limits }
      : { kind: 'curvilinearTrapezoid', limitHalfWidth, halfWidth: half }
  }
  if (uncertainty.kind === 'custom') {
    return mode === 'limits'
      ? {
          kind: 'custom',
          divisor: uncertainty.divisor,
          limits: { lower: '0', upper: half },
        }
      : { kind: 'custom', divisor: uncertainty.divisor, halfWidth: half }
  }
  return mode === 'limits'
    ? { kind: uncertainty.kind, limits: { lower: '0', upper: half } }
    : { kind: uncertainty.kind, halfWidth: half }
}

export function withTypeAMode(
  uncertainty: MethodDraftUncertainty,
  mode: TypeAMode,
  defaults: {
    source: MethodDraftMeasurementModelSource
    series: string
    pooled: string
  },
): MethodDraftUncertainty {
  if (uncertainty.kind !== 'typeA' || typeAModeOf(uncertainty) === mode) {
    return uncertainty
  }
  const averagedReadings: MethodDraftValue =
    'averagedReadings' in uncertainty &&
    uncertainty.averagedReadings !== undefined
      ? uncertainty.averagedReadings
      : '1'
  switch (mode) {
    case 'series':
      return {
        kind: 'typeA',
        observations: { kind: 'series', inputKey: defaults.series },
      }
    case 'values':
      return {
        kind: 'typeA',
        observations: {
          kind: 'values',
          sources: [defaults.source, defaults.source],
        },
      }
    case 'standardDeviation':
      return { kind: 'typeA', standardDeviation: '0', averagedReadings }
    case 'variance':
      return { kind: 'typeA', variance: '0', averagedReadings }
    case 'pooled':
      return { kind: 'typeA', pooled: defaults.pooled, averagedReadings }
    default: {
      const unhandled: never = mode
      return unhandled
    }
  }
}

export function newRelationship(
  quantities: readonly MethodDraftMeasurementModelQuantity[],
): MethodDraftRelationship {
  const first = quantities[0]?.symbol ?? 'x1'
  const second = quantities[1]?.symbol ?? 'x2'
  return { kind: 'correlation', between: [first, second], value: '0' }
}

function localized(canonical: string): string {
  return formatDecimalInput(canonical)
}

function localizedValue(value: MethodDraftValue): MethodDraftValue {
  const text = typeof value === 'number' ? String(value) : value
  const shown = formatDecimalInput(text)
  return shown === '' ? text : shown
}

function canonicalValue(value: MethodDraftValue): MethodDraftValue {
  if (typeof value === 'number') return String(value)
  const trimmed = value.trim()
  if (trimmed === 'Infinity') return trimmed
  const reading = readDecimalInput(trimmed)
  return reading.ok ? reading.text : trimmed
}

type ValueMap = (value: MethodDraftValue) => MethodDraftValue

function mapSource(
  source: MethodDraftMeasurementModelSource,
  map: ValueMap,
): MethodDraftMeasurementModelSource {
  return source.kind === 'constant'
    ? { kind: 'constant', value: map(source.value) }
    : source
}

function mapUncertainty(
  uncertainty: MethodDraftUncertainty,
  map: ValueMap,
): MethodDraftUncertainty {
  switch (uncertainty.kind) {
    case 'standard':
      return uncertainty.variance !== undefined
        ? { kind: 'standard', variance: map(uncertainty.variance) }
        : {
            kind: 'standard',
            standardUncertainty: map(uncertainty.standardUncertainty),
          }
    case 'typeA':
      if (uncertainty.observations === undefined) {
        const averagedReadings = map(uncertainty.averagedReadings)
        if (uncertainty.pooled !== undefined) {
          return { kind: 'typeA', pooled: uncertainty.pooled, averagedReadings }
        }
        return uncertainty.variance !== undefined
          ? {
              kind: 'typeA',
              variance: map(uncertainty.variance),
              averagedReadings,
            }
          : {
              kind: 'typeA',
              standardDeviation: map(uncertainty.standardDeviation),
              averagedReadings,
            }
      }
      return uncertainty.observations.kind === 'series'
        ? uncertainty
        : {
            kind: 'typeA',
            observations: {
              kind: 'values',
              sources: uncertainty.observations.sources.map((source) =>
                mapSource(source, map),
              ),
            },
          }
    case 'normal':
      return {
        kind: 'normal',
        expandedUncertainty: map(uncertainty.expandedUncertainty),
        coverageFactor: map(uncertainty.coverageFactor),
      }
    case 'rectangular':
    case 'triangular':
    case 'uShaped':
      return uncertainty.limits !== undefined
        ? {
            kind: uncertainty.kind,
            limits: {
              lower: map(uncertainty.limits.lower),
              upper: map(uncertainty.limits.upper),
            },
          }
        : { kind: uncertainty.kind, halfWidth: map(uncertainty.halfWidth) }
    case 'measurementModel':
      return uncertainty
    case 'trapezoidal':
      return uncertainty.limits !== undefined
        ? {
            kind: 'trapezoidal',
            beta: map(uncertainty.beta),
            limits: {
              lower: map(uncertainty.limits.lower),
              upper: map(uncertainty.limits.upper),
            },
          }
        : {
            kind: 'trapezoidal',
            beta: map(uncertainty.beta),
            halfWidth: map(uncertainty.halfWidth),
          }
    case 'curvilinearTrapezoid':
      return uncertainty.limits !== undefined
        ? {
            kind: 'curvilinearTrapezoid',
            limitHalfWidth: map(uncertainty.limitHalfWidth),
            limits: {
              lower: map(uncertainty.limits.lower),
              upper: map(uncertainty.limits.upper),
            },
          }
        : {
            kind: 'curvilinearTrapezoid',
            limitHalfWidth: map(uncertainty.limitHalfWidth),
            halfWidth: map(uncertainty.halfWidth),
          }
    case 'custom':
      return uncertainty.limits !== undefined
        ? {
            kind: 'custom',
            divisor: map(uncertainty.divisor),
            limits: {
              lower: map(uncertainty.limits.lower),
              upper: map(uncertainty.limits.upper),
            },
          }
        : {
            kind: 'custom',
            divisor: map(uncertainty.divisor),
            halfWidth: map(uncertainty.halfWidth),
          }
    default: {
      const unhandled: never = uncertainty
      return unhandled
    }
  }
}

function mapQuantity(
  quantity: MethodDraftMeasurementModelQuantity,
  map: ValueMap,
): MethodDraftMeasurementModelQuantity {
  return {
    ...quantity,
    ...(quantity.source ? { source: mapSource(quantity.source, map) } : {}),
    uncertainty: mapUncertainty(quantity.uncertainty, map),
    ...(quantity.degreesOfFreedom !== undefined
      ? { degreesOfFreedom: map(quantity.degreesOfFreedom) }
      : {}),
    ...(quantity.sensitivity !== undefined
      ? { sensitivity: map(quantity.sensitivity) }
      : {}),
  }
}

function mapModel(
  model: MethodDraftMeasurementModel,
  map: ValueMap,
): MethodDraftMeasurementModel {
  const coverage = coverageOf(model)
  return withCoverage(
    {
      ...model,
      quantities: model.quantities.map((quantity) =>
        mapQuantity(quantity, map),
      ),
      ...(model.relationships
        ? {
            relationships: model.relationships.map((relationship) => ({
              ...relationship,
              value: map(relationship.value),
            })),
          }
        : {}),
    },
    coverage.mode === 'factor'
      ? {
          mode: 'factor',
          value: map(coverage.value),
          claimed: map(coverage.claimed),
        }
      : { ...coverage, value: map(coverage.value) },
  )
}

export function measurementModelForEditing(
  model: MethodDraftMeasurementModel,
): MethodDraftMeasurementModel {
  return mapModel(model, localizedValue)
}

export function measurementModelForSaving(
  model: MethodDraftMeasurementModel,
): MethodDraftMeasurementModel {
  return mapModel(model, canonicalValue)
}

export function optionalValueFromText(
  text: string,
): MethodDraftValue | undefined {
  return text.trim() === '' ? undefined : text
}

export function methodCoverageValue(coverage: MethodDraftCoverage): string {
  return coverage.kind === 'probability'
    ? coverage.probability
    : coverage.factor
}

export function methodCoverageWithMode(
  coverage: MethodDraftCoverage | undefined,
  mode: CoverageMode | null,
): MethodDraftCoverage | undefined {
  if (mode === null) return undefined
  if (coverage?.kind === mode) return coverage
  return mode === 'factor'
    ? {
        kind: 'factor',
        factor: localized(DEFAULT_COVERAGE_FACTOR),
        probability: localized(DEFAULT_COVERAGE_PROBABILITY),
      }
    : {
        kind: 'probability',
        probability: localized(DEFAULT_COVERAGE_PROBABILITY),
      }
}

export function methodCoverageWithValue(
  coverage: MethodDraftCoverage,
  text: string,
): MethodDraftCoverage {
  return coverage.kind === 'factor'
    ? { ...coverage, factor: text }
    : { ...coverage, probability: text }
}

export function methodCoverageWithRule(
  coverage: MethodDraftCoverage,
  rule: DegreesOfFreedomRule,
): MethodDraftCoverage {
  return coverage.kind === 'probability'
    ? { ...coverage, degreesOfFreedomRule: rule }
    : coverage
}

export function methodCoverageClaim(coverage: MethodDraftCoverage): string {
  return coverage.kind === 'factor' ? coverage.probability : ''
}

export function methodCoverageWithClaim(
  coverage: MethodDraftCoverage,
  text: string,
): MethodDraftCoverage {
  return coverage.kind === 'factor'
    ? { ...coverage, probability: text }
    : coverage
}

function mapCoverage(
  coverage: MethodDraftCoverage,
  map: (text: string) => string,
): MethodDraftCoverage {
  return coverage.kind === 'factor'
    ? {
        kind: 'factor',
        factor: map(coverage.factor),
        probability: map(coverage.probability),
      }
    : { ...coverage, probability: map(coverage.probability) }
}

function textOf(value: MethodDraftValue): string {
  return typeof value === 'number' ? String(value) : value
}

export function methodCoverageForEditing(
  coverage: MethodDraftCoverage,
): MethodDraftCoverage {
  return mapCoverage(coverage, (text) => textOf(localizedValue(text)))
}

export function methodCoverageForSaving(
  coverage: MethodDraftCoverage,
): MethodDraftCoverage {
  return mapCoverage(coverage, (text) => textOf(canonicalValue(text)))
}

export function pooledRepeatabilityForEditing(
  pooled: MethodDraftPooledRepeatability,
): MethodDraftPooledRepeatability {
  return {
    ...pooled,
    standardDeviation: localizedValue(pooled.standardDeviation),
    degreesOfFreedom: localizedValue(pooled.degreesOfFreedom),
  }
}

export function pooledRepeatabilityForSaving(
  pooled: MethodDraftPooledRepeatability,
): MethodDraftPooledRepeatability {
  return {
    ...pooled,
    standardDeviation: canonicalValue(pooled.standardDeviation),
    degreesOfFreedom: canonicalValue(pooled.degreesOfFreedom),
  }
}

export function newPooledRepeatability(
  existing: readonly MethodDraftPooledRepeatability[],
): MethodDraftPooledRepeatability {
  return {
    key: `repetibilidade_${existing.length + 1}`,
    label: '',
    standardDeviation: '0',
    degreesOfFreedom: '1',
    basis: '',
  }
}

function coverageIdentity(model: MethodDraftMeasurementModel): string {
  const coverage = coverageOf(model)
  return coverage.mode === 'factor'
    ? `factor|${textOf(coverage.value).trim()}|${textOf(coverage.claimed).trim()}`
    : `probability|${textOf(coverage.value).trim()}|${coverage.rule ?? ''}`
}

function modelsRead(model: MethodDraftMeasurementModel): string[] {
  return model.quantities.flatMap((quantity) =>
    quantity.uncertainty.kind === 'measurementModel'
      ? [quantity.uncertainty.key]
      : [],
  )
}

function evaluatedWith(
  models: ReadonlyArray<MethodDraftMeasurementModel>,
  index: number,
): number[] {
  const found = new Set([index])
  const stack = [index]
  while (stack.length > 0) {
    const current = models[stack.pop() ?? 0]
    if (!current) continue
    models.forEach((other, otherIndex) => {
      if (found.has(otherIndex)) return
      const linked =
        modelsRead(current).includes(other.key) ||
        modelsRead(other).includes(current.key)
      if (!linked) return
      found.add(otherIndex)
      stack.push(otherIndex)
    })
  }
  found.delete(index)
  return [...found].sort((a, b) => a - b)
}

export function linkedCoverageConflicts(
  models: ReadonlyArray<MethodDraftMeasurementModel>,
  index: number,
): Array<{ key: string; label: string }> {
  const model = models[index]
  if (!model) return []
  const own = coverageIdentity(model)
  return evaluatedWith(models, index).flatMap((otherIndex) => {
    const other = models[otherIndex]
    return other && coverageIdentity(other) !== own
      ? [{ key: other.key, label: other.label }]
      : []
  })
}

export function alignLinkedCoverage(
  models: ReadonlyArray<MethodDraftMeasurementModel>,
  index: number,
): MethodDraftMeasurementModel[] {
  const model = models[index]
  if (!model) return [...models]
  const coverage = coverageOf(model)
  const linked = new Set(evaluatedWith(models, index))
  return models.map((other, otherIndex) =>
    linked.has(otherIndex) ? withCoverage(other, coverage) : other,
  )
}
