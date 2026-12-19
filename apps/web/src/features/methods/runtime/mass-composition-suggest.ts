import { t } from '@lingui/core/macro'
import {
  convertMassValue,
  normalizeMassUnit,
  type MassCompositionItem,
  type MassCompositionOption,
  type MassUnit,
} from './mass-composition-utils'

export function massCompositionItemFromOption(
  option: MassCompositionOption,
  quantity: number,
): MassCompositionItem {
  const { optionLabel: _optionLabel, ...item } = option
  return { ...item, quantity }
}

function heuristicNumber(
  value: string | null | undefined,
  unit: string,
  targetUnit: MassUnit,
): number | null {
  if (value == null) return null
  const converted = convertMassValue(value, unit, targetUnit)
  return converted === null ? null : Number(converted)
}

export function optionValueIn(
  option: MassCompositionOption,
  targetUnit: MassUnit,
): number | null {
  return heuristicNumber(option.value, option.unit, targetUnit)
}

function optionUncertaintyIn(
  option: MassCompositionOption,
  targetUnit: MassUnit,
): number {
  const converted = heuristicNumber(option.uncertainty, option.unit, targetUnit)
  return converted == null ? Number.POSITIVE_INFINITY : Math.abs(converted)
}

export function sortMassOptionsDesc(
  options: MassCompositionOption[],
  targetUnit: MassUnit,
): MassCompositionOption[] {
  return options
    .map((option, index) => ({ option, index }))
    .sort((a, b) => {
      const aValue = optionValueIn(a.option, targetUnit)
      const bValue = optionValueIn(b.option, targetUnit)

      if (aValue == null && bValue == null) return a.index - b.index
      if (aValue == null) return 1
      if (bValue == null) return -1
      if (aValue !== bValue) return bValue - aValue

      const aUnc = optionUncertaintyIn(a.option, targetUnit)
      const bUnc = optionUncertaintyIn(b.option, targetUnit)
      if (aUnc !== bUnc) return aUnc - bUnc

      return a.index - b.index
    })
    .map((entry) => entry.option)
}

export interface MassCompositionSuggestion {
  items: MassCompositionItem[]
  total: number
  delta: number
  exact: boolean
}

interface SuggestionCandidate {
  option: MassCompositionOption
  value: number
  uncertainty: number
  availability: number
  maxError: number | null
  profileClass: string | null
}

export interface MassClassCriteria {
  resolution?: number | null
  preferredClass?: string | null
}

const REFERENCE_WEIGHT_MPE_FRACTION = 1 / 3

function normalizeClass(value: string | null | undefined): string | null {
  return value ? value.trim().toUpperCase() : null
}

function optionMaxErrorIn(
  option: MassCompositionOption,
  targetUnit: MassUnit,
): number | null {
  const converted = heuristicNumber(option.maxError, option.unit, targetUnit)
  return converted == null ? null : Math.abs(converted)
}

function byCoarsestClass(
  a: SuggestionCandidate,
  b: SuggestionCandidate,
): number {
  const aError = a.maxError ?? Number.NEGATIVE_INFINITY
  const bError = b.maxError ?? Number.NEGATIVE_INFINITY
  if (aError !== bError) return bError - aError
  return a.uncertainty - b.uncertainty
}

function selectEligibleCandidates(
  candidates: SuggestionCandidate[],
  criteria: MassClassCriteria,
): SuggestionCandidate[] {
  const preferred = normalizeClass(criteria.preferredClass)
  if (preferred) {
    const byClass = candidates.filter(
      (candidate) => normalizeClass(candidate.profileClass) === preferred,
    )
    if (byClass.length > 0) return byClass
  }

  const { resolution } = criteria
  if (
    typeof resolution === 'number' &&
    Number.isFinite(resolution) &&
    resolution > 0
  ) {
    const limit = resolution * REFERENCE_WEIGHT_MPE_FRACTION
    const appropriate = candidates.filter(
      (candidate) => candidate.maxError == null || candidate.maxError <= limit,
    )
    if (appropriate.length > 0) return appropriate
  }

  return candidates
}

function relativeTolerance(target: number): number {
  return Math.max(Math.abs(target), 1) * 1e-9
}

function candidateAvailability(option: MassCompositionOption): number {
  if (
    option.compositionProfile === true &&
    typeof option.profileQuantityAvailable === 'number' &&
    Number.isFinite(option.profileQuantityAvailable)
  ) {
    return Math.max(0, Math.floor(option.profileQuantityAvailable))
  }
  return Number.POSITIVE_INFINITY
}

export function suggestMassComposition(
  target: number,
  targetUnit: MassUnit,
  options: MassCompositionOption[],
  criteria: MassClassCriteria = {},
): MassCompositionSuggestion | null {
  if (!Number.isFinite(target) || target <= 0) return null

  const tol = relativeTolerance(target)

  const allCandidates: SuggestionCandidate[] = []
  for (const option of options) {
    const value = optionValueIn(option, targetUnit)
    if (value == null || value <= 0) continue
    const availability = candidateAvailability(option)
    if (availability < 1) continue
    allCandidates.push({
      option,
      value,
      uncertainty: optionUncertaintyIn(option, targetUnit),
      availability,
      maxError: optionMaxErrorIn(option, targetUnit),
      profileClass: option.profileClass ?? null,
    })
  }

  const candidates = selectEligibleCandidates(allCandidates, criteria)
  if (candidates.length === 0) return null

  const buildResult = (
    entries: Array<{ candidate: SuggestionCandidate; quantity: number }>,
  ): MassCompositionSuggestion => {
    const items = entries.map(({ candidate, quantity }) =>
      massCompositionItemFromOption(candidate.option, quantity),
    )
    const total = entries.reduce(
      (sum, { candidate, quantity }) => sum + candidate.value * quantity,
      0,
    )
    const delta = total - target
    return { items, total, delta, exact: Math.abs(delta) <= tol }
  }

  const exactSingles = candidates
    .filter((candidate) => Math.abs(candidate.value - target) <= tol)
    .sort(byCoarsestClass)
  if (exactSingles[0]) {
    return buildResult([{ candidate: exactSingles[0], quantity: 1 }])
  }

  const sorted = [...candidates].sort((a, b) => {
    if (a.value !== b.value) return b.value - a.value
    return byCoarsestClass(a, b)
  })

  const picks = new Map<SuggestionCandidate, number>()
  let remaining = target
  for (const candidate of sorted) {
    if (remaining <= tol) break
    const qty = Math.min(
      Math.floor((remaining + tol) / candidate.value),
      candidate.availability,
    )
    if (qty >= 1) {
      picks.set(candidate, qty)
      remaining -= qty * candidate.value
    }
  }

  if (remaining > tol) {
    let best: SuggestionCandidate | null = null
    for (const candidate of sorted) {
      const used = picks.get(candidate) ?? 0
      if (used >= candidate.availability) continue
      if (best == null || candidate.value < best.value) {
        best = candidate
      }
    }
    if (best && Math.abs(remaining - best.value) < remaining) {
      picks.set(best, (picks.get(best) ?? 0) + 1)
      remaining -= best.value
    }
  }

  const entries = sorted
    .filter((candidate) => (picks.get(candidate) ?? 0) > 0)
    .map((candidate) => ({
      candidate,
      quantity: picks.get(candidate) ?? 0,
    }))

  if (entries.length === 0) return null

  return buildResult(entries)
}

export interface QuickAddQuery {
  quantity: number
  query: string
}

export function parseQuickAdd(input: string): QuickAddQuery {
  const match = input.trim().match(/^(\d{1,3})\s*[x*×]\s*(.*)$/i)
  if (match) {
    const parsed = Number.parseInt(match[1], 10)
    return {
      quantity: Number.isInteger(parsed) ? Math.max(1, parsed) : 1,
      query: match[2],
    }
  }
  return { quantity: 1, query: input }
}

export type MassDeltaStatus = 'met' | 'short' | 'over' | 'unknown'

export interface MassDeltaDescription {
  status: MassDeltaStatus
  text: string
}

function formatDeltaNumber(value: number): string {
  return String(Number(value.toPrecision(10)))
}

export function describeMassDelta(
  total: number,
  target: number | null,
  targetUnit: MassUnit,
): MassDeltaDescription {
  if (target == null || !Number.isFinite(target)) {
    return { status: 'unknown', text: '' }
  }

  const unit = normalizeMassUnit(targetUnit) ?? targetUnit
  const delta = total - target
  const tol = relativeTolerance(target)

  if (Math.abs(delta) <= tol) {
    return { status: 'met', text: t`Alvo atingido` }
  }
  if (delta < 0) {
    const missing = formatDeltaNumber(target - total)
    return {
      status: 'short',
      text: t`Faltam ${missing} ${unit}`,
    }
  }
  const excess = formatDeltaNumber(delta)
  return {
    status: 'over',
    text: t`Excede em ${excess} ${unit}`,
  }
}
