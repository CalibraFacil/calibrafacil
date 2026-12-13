import { plural, t } from '@lingui/core/macro'
import { foldText } from '@calibra-facil/shared/text'
import { type ClipboardEvent, type FocusEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from '@calibra-facil/ui/toast-facade'

import type { MethodInputField } from './types'

import {
  applyPastedReadings,
  type GridPasteReading,
  planGridPaste,
} from './paste'
import { Alert, AlertAction, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { MassCompositionCell } from './mass-composition-cell'
import {
  isMassCompositionValue,
  type MassCompositionOption,
  type MassCompositionTargetColumns,
  type MassCompositionValue,
} from './mass-composition-utils'
import { StandardValueCell } from './standard-value-cell'
import {
  applyStandardValueOption,
  type StandardCertifiedValueOption,
} from './standard-value-utils'
import {
  decimalsForResolution,
  parseNumericValue,
  resolveWeighingRange,
  type ResolvedWeighingRange,
  type WeighingRangeResolverTargetColumns,
} from '@/lib/weighing-range-utils'
import { MeasurementNumberCell } from './measurement-number-cell'
import { measurementDisplayText } from './measurement-display'
import {
  normalizeMassUnit,
  type CalibrationPhaseMode,
  type MassUnit,
} from '@calibra-facil/shared'
import {
  convertUnitDelta,
  convertUnitValue,
  resolveDisplayUnit,
  unitKind,
} from '@calibra-facil/shared/units'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { TruncatedText } from '@calibra-facil/ui/table-cells'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { cn } from '@calibra-facil/ui/utils'

import {
  clampPointWindowStart,
  ENTRY_CARDS_BELOW,
  ENTRY_TABLE_FIXED_WIDTH,
  entryColumnWidth,
  entryValueColumnWidth,
  planColumnFit,
  planPointWindow,
} from './entry-grid-fit'
import { useEntryGrid, useMeasuredWidth } from './use-entry-grid'
import {
  focusBenchPoint,
  useReportBenchActivePoint,
} from '@/features/jobs/bench/active-point'

export interface CertifiedValueOption {
  label: string // e.g., "100g"
  value: number // e.g., 100.00015
  uncertainty: number // e.g., 0.0001
  unit: string
  standardName: string
}

interface TableInputRendererProps {
  field: MethodInputField
  value: Array<Record<string, unknown>>
  onChange: (value: Array<Record<string, unknown>>) => void
  disabled?: boolean
  certifiedValueOptions?: CertifiedValueOption[]
  massCompositionOptions?: MassCompositionOption[]
  standardCertifiedValueOptions?: StandardCertifiedValueOption[]
  assetSpecifications?: Record<string, unknown> | null
  /** Asset's base measurement unit; drives display/entry conversion of cells. */
  assetBaseMeasurementUnit?: string | null
  phaseMode?: CalibrationPhaseMode
}

/**
 * The active cell: the focused input draws a crisp 2 px ring in the focus
 * colour (brand blue in both themes) instead of the soft input halo, so the
 * cell the keyboard is on reads at a glance.
 */
const ENTRY_CELL_CLASS =
  '[&_input:focus-visible]:border-ring [&_input:focus-visible]:ring-2 [&_input:focus-visible]:ring-ring'

type PhaseView = 'both' | 'before' | 'after'

/** What the last paste did, so the grid can say it and offer the other way. */
type PasteNotice = {
  /** The rows before the paste (Desfazer). */
  before: Array<Record<string, unknown>>
  /** The rows the paste produced: the notice shows while they are current. */
  after: Array<Record<string, unknown>>
  reading: GridPasteReading
  alternative: GridPasteReading | null
  startRowIndex: number
}

function pointRangeText(start: number, count: number) {
  const first = start + 1
  const last = start + count
  return count === 1 ? t`Ponto ${first}` : t`Pontos ${first}–${last}`
}

function columnRangeText(columns: ReadonlyArray<{ label: string }>) {
  const first = columns[0]?.label ?? ''
  const last = columns[columns.length - 1]?.label ?? ''
  return columns.length <= 1 ? first : t`${first} a ${last}`
}

/** A point by its load point, or by its position (from 1). */
function pointName(loadPoint: string, rowIndex: number): string {
  if (loadPoint) return t`Ponto ${loadPoint}`
  const position = rowIndex + 1
  return t`Ponto ${position}`
}

/** What the paste read, for the notice after it. */
function pasteNoticeText(notice: PasteNotice): string {
  const range = pointRangeText(notice.startRowIndex, notice.reading.pointCount)
  const columnsText = columnRangeText(notice.reading.columns)
  const pasted =
    notice.reading.orientation === 'pointRows'
      ? t`Colado com um ponto por linha da planilha: ${range} · ${columnsText}.`
      : t`Colado com um ponto por coluna da planilha, como na grade: ${range} · ${columnsText}.`
  if (!notice.alternative) return pasted
  const alternative =
    notice.alternative.orientation === 'pointColumns'
      ? t`Se a planilha tem os pontos em colunas, como a grade, cole desse jeito.`
      : t`Se a planilha tem um ponto por linha, cole desse jeito.`
  return `${pasted} ${alternative}`
}

function pagerText(first: number, last: number, total: number): string {
  return first === last
    ? t`Ponto ${first} de ${total}`
    : t`Pontos ${first}–${last} de ${total}`
}

function hiddenGapsText(count: number, sectionTitle: string): string {
  return plural(count, {
    0: `0 leituras vazias em "${sectionTitle}", fora desta visualização`,
    one: `# leitura vazia em "${sectionTitle}", fora desta visualização`,
    other: `# leituras vazias em "${sectionTitle}", fora desta visualização`,
  })
}

function readingsPerPointLabel(fieldLabel: string): string {
  return t`${fieldLabel}: leituras por ponto`
}

function removePointLabel(point: string): string {
  return t`Remover ${point}`
}

function subRowName(rowIndex: number, more: string): string {
  const position = rowIndex + 1
  return t`Ponto ${position}, ${more}`
}

function hasCellValue(value: unknown) {
  return value !== undefined && value !== null && value !== ''
}

function phaseViewOptions() {
  return [
    { value: 'both', label: t`Antes e após` },
    { value: 'before', label: t`Antes do ajuste` },
    { value: 'after', label: t`Após o ajuste` },
  ] as const satisfies ReadonlyArray<{ value: PhaseView; label: string }>
}

function layoutOptions() {
  return [
    { value: 'grid', label: t`Grade` },
    { value: 'cards', label: t`Cartões` },
  ] as const satisfies ReadonlyArray<{
    value: 'grid' | 'cards'
    label: string
  }>
}

/**
 * Check if a column should show the certified values picker based on naming convention.
 * Matches common patterns for columns that hold reference standard values.
 */
const STANDARD_REF_PATTERNS = [
  'padrao',
  'padrão',
  'ref',
  'referencia',
  'referência',
  'standard',
  'certificado',
  'certified',
  'valor_padrao',
  'valor_ref',
]

function isStandardRefColumn(key: string, label: string): boolean {
  const normalized = `${key} ${label}`.toLowerCase()
  return STANDARD_REF_PATTERNS.some((pattern) => normalized.includes(pattern))
}

const COMPOSITION_TOTAL_TARGETS: Array<
  [keyof MassCompositionTargetColumns, keyof MassCompositionValue['totals']]
> = [
  ['certifiedValue', 'certifiedValue'],
  ['expandedUncertainty', 'expandedUncertainty'],
  ['maxError', 'maxError'],
  ['drift', 'drift'],
  ['buoyancy', 'buoyancy'],
]

const PANEL_HIDDEN_COMPOSITION_TARGETS: Array<
  keyof MassCompositionTargetColumns
> = [
  'certifiedValue',
  'compositionLabel',
  'expandedUncertainty',
  'maxError',
  'drift',
  'buoyancy',
]

type TableColumn = NonNullable<MethodInputField['columns']>[number]
type MeasurementColumnGroup = 'before' | 'after' | 'other'

const DEFAULT_ECCENTRICITY_LOAD_POINTS = {
  circular_platform: ['A', 'B', 'C', 'D', 'E'],
  road_scale: ['1', '2', '3', '4'],
} satisfies Record<
  NonNullable<MethodInputField['eccentricityIndicator']>['variant'] & string,
  string[]
>

function getMeasurementColumnGroup(
  column: TableColumn,
): MeasurementColumnGroup {
  if (column.phase === 'before') return 'before'
  if (column.phase === 'after') return 'after'

  const text = foldText(`${column.key} ${column.label}`)

  if (text.includes('antes') && text.includes('leitura')) {
    return 'before'
  }

  if (text.includes('apos') && text.includes('leitura')) {
    return 'after'
  }

  return 'other'
}

function isColumnPhaseActive(
  column: TableColumn,
  phaseMode: NonNullable<TableInputRendererProps['phaseMode']>,
) {
  if (phaseMode === 'not_performed') return false
  if (!column.phase || column.phase === 'always') return true
  if (phaseMode === 'before_and_after') return true
  if (phaseMode === 'before_only') return column.phase === 'before'
  if (phaseMode === 'after_only') return column.phase === 'after'
  return true
}

function getEccentricityPointColumn(field: MethodInputField) {
  const configured = field.eccentricityIndicator?.pointColumn?.trim()
  if (configured) return configured

  return field.columns?.find((column) => {
    const text = foldText(`${column.key} ${column.label}`)
    return text.includes('posicao') || text.includes('ponto')
  })?.key
}

function getEccentricityLoadPoints(field: MethodInputField) {
  const eccentricity = field.eccentricityIndicator
  if (!eccentricity?.enabled) return null

  const pointColumn = getEccentricityPointColumn(field)
  if (!pointColumn) return null

  const configuredPoints = eccentricity.loadPoints
    ?.map((point) => point.trim())
    .filter(Boolean)
  const variant = eccentricity.variant ?? 'circular_platform'
  const loadPoints =
    configuredPoints && configuredPoints.length > 0
      ? configuredPoints
      : DEFAULT_ECCENTRICITY_LOAD_POINTS[variant]

  return loadPoints.length > 0 ? { pointColumn, loadPoints } : null
}

function normalizePointValue(value: unknown) {
  return String(value ?? '')
    .trim()
    .toUpperCase()
}

function applyEccentricityLoadPoints(
  field: MethodInputField,
  rows: Array<Record<string, unknown>>,
) {
  const config = getEccentricityLoadPoints(field)
  if (!config) return rows

  const rowsByPoint = new Map<string, Record<string, unknown>>()
  for (const row of rows) {
    const point = normalizePointValue(row[config.pointColumn])
    if (point && !rowsByPoint.has(point)) {
      rowsByPoint.set(point, row)
    }
  }

  return config.loadPoints.map((point, index) => {
    const existing =
      rowsByPoint.get(normalizePointValue(point)) ?? rows[index] ?? {}
    return {
      ...existing,
      [config.pointColumn]: point,
    }
  })
}

function valuesMatch(current: unknown, expected: unknown): boolean {
  if (typeof current === 'number' && typeof expected === 'number') {
    return Math.abs(current - expected) < 1e-12
  }
  if (typeof current === 'string' && typeof expected === 'number') {
    const parsed = Number(current)
    return Number.isFinite(parsed) && Math.abs(parsed - expected) < 1e-12
  }
  return current === expected
}

function setRangeTargetValue(
  row: Record<string, unknown>,
  columns: MethodInputField['columns'] | undefined,
  targetColumns: WeighingRangeResolverTargetColumns,
  targetName: keyof WeighingRangeResolverTargetColumns,
  value: unknown,
  valueUnit?: string,
  // Resolutions are widths (deltas); bounds/labels are absolute. Matters for
  // affine kinds (temperature); a no-op for the factor-only mass path.
  mode: 'absolute' | 'delta' = 'absolute',
) {
  const targetKey = targetColumns[targetName]
  if (!targetKey) return

  if (typeof value === 'number' && valueUnit) {
    const targetColumn = columns?.find((col) => col.key === targetKey)
    const converted = targetColumn?.unit
      ? mode === 'delta'
        ? convertUnitDelta(value, valueUnit, targetColumn.unit)
        : convertUnitValue(value, valueUnit, targetColumn.unit)
      : value

    if (converted != null) {
      row[targetKey] = converted
    }
    return
  }

  row[targetKey] = value
}

function getAssetResolutionFallback(
  assetSpecifications: Record<string, unknown> | null | undefined,
): Pick<ResolvedWeighingRange, 'resolution' | 'resolutionUnit'> | null {
  const resolution = parseNumericValue(assetSpecifications?.resolution)
  const resolutionUnit = assetSpecifications?.resolutionUnit ?? 'g'

  if (
    resolution == null ||
    typeof resolutionUnit !== 'string' ||
    unitKind(resolutionUnit) == null
  ) {
    return null
  }

  return {
    resolution,
    resolutionUnit,
  }
}

function valuesAreEqual(left: unknown, right: unknown): boolean {
  if (typeof left === 'number' && typeof right === 'number') {
    return Math.abs(left - right) < 1e-12
  }

  return left === right
}

function rowsAreEqual(
  left: Array<Record<string, unknown>>,
  right: Array<Record<string, unknown>>,
) {
  return (
    left.length === right.length &&
    left.every((leftRow, rowIndex) => {
      const rightRow = right[rowIndex] ?? {}
      const keys = new Set([...Object.keys(leftRow), ...Object.keys(rightRow)])

      for (const key of keys) {
        if (!valuesAreEqual(leftRow[key], rightRow[key])) {
          return false
        }
      }

      return true
    })
  )
}

function getWeighingRangeResolver(field: MethodInputField) {
  return field.weighingRangeResolver?.enabled !== false
    ? field.weighingRangeResolver
    : undefined
}

function getConfiguredWeighingRanges(
  field: MethodInputField,
  assetSpecifications: Record<string, unknown> | null | undefined,
) {
  const weighingRangeResolver = getWeighingRangeResolver(field)

  return weighingRangeResolver?.assetSpecKey
    ? assetSpecifications?.[weighingRangeResolver.assetSpecKey]
    : null
}

function resolveRowWeighingRange(
  field: MethodInputField,
  row: Record<string, unknown>,
  assetSpecifications: Record<string, unknown> | null | undefined,
): ResolvedWeighingRange | null {
  const columns = field.columns || []
  const weighingRangeResolver = getWeighingRangeResolver(field)

  if (
    !weighingRangeResolver?.assetSpecKey ||
    !weighingRangeResolver.pointColumn
  ) {
    return null
  }

  const weighingRangePointColumn = columns.find(
    (col) => col.key === weighingRangeResolver.pointColumn,
  )

  return resolveWeighingRange(
    row[weighingRangeResolver.pointColumn],
    weighingRangeResolver.pointUnit ?? weighingRangePointColumn?.unit,
    assetSpecifications?.[weighingRangeResolver.assetSpecKey],
  )
}

function resolveMassCompositionTarget(
  field: MethodInputField,
  row: Record<string, unknown>,
): { value: number; unit: MassUnit } | null {
  const columns = field.columns || []
  const resolver = getWeighingRangeResolver(field)
  if (!resolver?.pointColumn) return null

  const numeric = parseNumericValue(row[resolver.pointColumn])
  if (numeric == null) return null

  const pointColumn = columns.find((col) => col.key === resolver.pointColumn)
  const unit = normalizeMassUnit(resolver.pointUnit ?? pointColumn?.unit)
  if (unit == null) return null

  return { value: numeric, unit }
}

/**
 * The instrument resolution applicable to a row, falling back to the asset-level
 * resolution when no weighing range is configured/matched.
 */
function resolveRowResolution(
  field: MethodInputField,
  row: Record<string, unknown>,
  assetSpecifications: Record<string, unknown> | null | undefined,
): Pick<ResolvedWeighingRange, 'resolution' | 'resolutionUnit'> | null {
  const resolved = resolveRowWeighingRange(field, row, assetSpecifications)
  if (resolved) {
    return {
      resolution: resolved.resolution,
      resolutionUnit: resolved.resolutionUnit,
    }
  }

  const configured = getConfiguredWeighingRanges(field, assetSpecifications)
  if (!Array.isArray(configured) || configured.length === 0) {
    return getAssetResolutionFallback(assetSpecifications)
  }

  return null
}

/** Max decimals an operator may type for an indication, in the display unit. */
function resolveRowResolutionDecimals(
  field: MethodInputField,
  row: Record<string, unknown>,
  assetSpecifications: Record<string, unknown> | null | undefined,
  displayUnit: string | null | undefined,
): number | null {
  const resolution = resolveRowResolution(field, row, assetSpecifications)
  if (!resolution) return null

  // Delta-convert the resolution into the display unit (no-op / same-kind
  // fallback handled inside decimalsForResolution).
  return decimalsForResolution(
    resolution.resolution,
    resolution.resolutionUnit,
    displayUnit,
  )
}

/**
 * Columns whose entry is a physical instrument indication or applied load, so
 * their typed precision should be bounded by the resolution. Excludes derived
 * columns (uncertainty components, computed totals).
 */
function isResolutionConstrainedColumn(
  field: MethodInputField,
  col: TableColumn,
): boolean {
  if (col.type !== 'number') return false
  if (col.phase === 'before' || col.phase === 'after') return true
  return getWeighingRangeResolver(field)?.pointColumn === col.key
}

export function applyTableWeighingRangeResolvers(
  field: MethodInputField,
  rows: Array<Record<string, unknown>>,
  assetSpecifications: Record<string, unknown> | null | undefined,
) {
  const columns = field.columns || []
  const weighingRangeResolver = getWeighingRangeResolver(field)

  if (!weighingRangeResolver || rows.length === 0) {
    return rows
  }

  const applyResolver = (row: Record<string, unknown>) => {
    const resolved = resolveRowWeighingRange(field, row, assetSpecifications)
    const targetColumns = weighingRangeResolver.targetColumns ?? {}
    const configuredRanges = getConfiguredWeighingRanges(
      field,
      assetSpecifications,
    )
    const hasConfiguredRanges =
      Array.isArray(configuredRanges) && configuredRanges.length > 0
    const resolutionSource =
      resolved ??
      (!hasConfiguredRanges
        ? getAssetResolutionFallback(assetSpecifications)
        : null)

    if (Object.keys(targetColumns).length === 0) {
      return row
    }

    if (!resolved && !resolutionSource && !hasConfiguredRanges) {
      return row
    }

    const nextRow = { ...row }
    if (resolved) {
      setRangeTargetValue(
        nextRow,
        columns,
        targetColumns,
        'rangeLabel',
        resolved.label,
      )
      setRangeTargetValue(
        nextRow,
        columns,
        targetColumns,
        'rangeMin',
        resolved.min,
        resolved.rangeUnit,
      )
      setRangeTargetValue(
        nextRow,
        columns,
        targetColumns,
        'rangeMax',
        resolved.max,
        resolved.rangeUnit,
      )
      setRangeTargetValue(
        nextRow,
        columns,
        targetColumns,
        'rangeUnit',
        resolved.rangeUnit,
      )
    } else {
      setRangeTargetValue(nextRow, columns, targetColumns, 'rangeLabel', '')
      setRangeTargetValue(nextRow, columns, targetColumns, 'rangeMin', null)
      setRangeTargetValue(nextRow, columns, targetColumns, 'rangeMax', null)
      setRangeTargetValue(nextRow, columns, targetColumns, 'rangeUnit', '')
    }

    if (!resolutionSource) {
      setRangeTargetValue(nextRow, columns, targetColumns, 'resolution', null)
      setRangeTargetValue(nextRow, columns, targetColumns, 'resolutionUnit', '')
      return nextRow
    }

    setRangeTargetValue(
      nextRow,
      columns,
      targetColumns,
      'resolution',
      resolutionSource.resolution,
      resolutionSource.resolutionUnit,
      'delta',
    )
    setRangeTargetValue(
      nextRow,
      columns,
      targetColumns,
      'resolutionUnit',
      resolutionSource.resolutionUnit,
    )

    return nextRow
  }

  const resolvedRows = rows.map((row) => applyResolver(row))
  return rowsAreEqual(rows, resolvedRows) ? rows : resolvedRows
}

const EMPTY_CERTIFIED_VALUE_OPTIONS: CertifiedValueOption[] = []
const EMPTY_MASS_COMPOSITION_OPTIONS: MassCompositionOption[] = []
const EMPTY_STANDARD_CERTIFIED_VALUE_OPTIONS: StandardCertifiedValueOption[] =
  []

export function TableInputRenderer({
  field,
  value,
  onChange,
  disabled = false,
  certifiedValueOptions = EMPTY_CERTIFIED_VALUE_OPTIONS,
  massCompositionOptions = EMPTY_MASS_COMPOSITION_OPTIONS,
  standardCertifiedValueOptions = EMPTY_STANDARD_CERTIFIED_VALUE_OPTIONS,
  assetSpecifications,
  assetBaseMeasurementUnit = null,
  phaseMode = 'before_and_after',
}: TableInputRendererProps) {
  const eccentricityLoadPointConfig = getEccentricityLoadPoints(field)
  const hasFixedLoadPoints = Boolean(eccentricityLoadPointConfig)
  const assetBaseUnit: string | null = assetBaseMeasurementUnit ?? null
  const rows = applyTableWeighingRangeResolvers(
    field,
    applyEccentricityLoadPoints(field, value || []),
    assetSpecifications,
  )
  const columns = field.columns || []
  const weighingRangeResolver = getWeighingRangeResolver(field)
  const configuredRanges = getConfiguredWeighingRanges(
    field,
    assetSpecifications,
  )
  const hasConfiguredRanges =
    Array.isArray(configuredRanges) && configuredRanges.length > 0
  const shouldUsePanelRows =
    columns.length > 5 ||
    columns.some((col) => col.role === 'mass_standard_composition')
  // A wide method table can be filled as a worksheet grid (one row per
  // quantity, one column per point, like the paper sheet) or as one card per
  // point. The grid is the default on a wide screen; a phone keeps the cards.
  const [panelLayout, setPanelLayout] = useState<'grid' | 'cards'>(() =>
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(min-width: 1024px)').matches
      ? 'grid'
      : 'cards',
  )
  const usesWorksheetGrid = shouldUsePanelRows && panelLayout === 'grid'
  // The width the grid has, so it fits instead of scrolling sideways
  // (`entry-grid-fit.ts`). Unmeasured (jsdom), the layout is the natural one.
  const [measuredWidth, measureRef] = useMeasuredWidth()
  // The table's own room: the measured width less the frame's 1 px borders.
  const availableWidth = measuredWidth == null ? null : measuredWidth - 2
  // A narrow table (≤ 5 columns) on a phone: one card per point.
  const usesPointCards =
    !shouldUsePanelRows &&
    availableWidth != null &&
    availableWidth < ENTRY_CARDS_BELOW
  const usesCards = shouldUsePanelRows ? !usesWorksheetGrid : usesPointCards
  const [phaseView, setPhaseView] = useState<PhaseView>('both')
  const [pointWindowStart, setPointWindowStart] = useState(0)
  // The point that has the focus, so a window that narrows (a longer value
  // widens the columns) keeps it on screen.
  const [focusedPoint, setFocusedPoint] = useState<number | null>(null)
  const [pasteNotice, setPasteNotice] = useState<PasteNotice | null>(null)
  // Esc on a plain (text, date) cell puts back the value it had at focus.
  const plainFocusValue = useRef<{
    rowIndex: number
    colKey: string
    value: unknown
  } | null>(null)
  const panelColumnGroups = {
    primary: columns.filter(
      (column) => getMeasurementColumnGroup(column) === 'other',
    ),
    before: columns.filter(
      (column) => getMeasurementColumnGroup(column) === 'before',
    ),
    after: columns.filter(
      (column) => getMeasurementColumnGroup(column) === 'after',
    ),
  }
  const shouldGroupReadings =
    panelColumnGroups.before.length > 0 && panelColumnGroups.after.length > 0
  const panelHiddenColumnKeys = new Set<string>()
  for (const column of columns) {
    if (column.role !== 'mass_standard_composition') continue

    const targetColumns = column.massComposition?.targetColumns ?? {}
    for (const targetName of PANEL_HIDDEN_COMPOSITION_TARGETS) {
      const targetKey = targetColumns[targetName]
      if (targetKey && targetKey !== column.key) {
        panelHiddenColumnKeys.add(targetKey)
      }
    }
  }
  for (const targetKey of Object.values(
    weighingRangeResolver?.targetColumns ?? {},
  )) {
    if (targetKey && targetKey !== weighingRangeResolver?.pointColumn) {
      panelHiddenColumnKeys.add(targetKey)
    }
  }
  const isPanelVisibleColumn = (column: TableColumn) =>
    !panelHiddenColumnKeys.has(column.key)
  const hasCertifiedValues = certifiedValueOptions.length > 0

  // The worksheet grid's sections. As found / as left: with both phases
  // performed, one of them can be shown alone. A view only: every value stays
  // in the row, and nothing is written, pasted or jumped to out of sight.
  const showPhaseView = shouldGroupReadings && phaseMode === 'before_and_after'
  const activePhaseView: PhaseView = showPhaseView ? phaseView : 'both'
  const gridSections: Array<{
    title: string | null
    /** The quantities (rows) it shows: panel-visible columns. */
    columns: TableColumn[]
    /** Out of the current view. */
    hidden: boolean
  }> = (
    shouldGroupReadings
      ? [
          { title: null, columns: panelColumnGroups.primary, hidden: false },
          {
            title: t`Antes do ajuste`,
            columns: panelColumnGroups.before,
            hidden: activePhaseView === 'after',
          },
          {
            title: t`Após o ajuste`,
            columns: panelColumnGroups.after,
            hidden: activePhaseView === 'before',
          },
        ]
      : [{ title: null, columns, hidden: false }]
  ).map((section) => ({
    ...section,
    columns: section.columns.filter(isPanelVisibleColumn),
  }))
  const gridQuantities = gridSections.flatMap((section) =>
    section.hidden ? [] : section.columns,
  )
  const phaseHiddenSection = (key: string) =>
    gridSections.find(
      (section) =>
        section.hidden && section.columns.some((column) => column.key === key),
    ) ?? null

  const showsColumn = (
    layout: 'grid' | 'cards' | 'table',
    column: TableColumn,
  ) => {
    if (layout === 'table') return true
    if (!isPanelVisibleColumn(column)) return false
    return layout === 'cards' || phaseHiddenSection(column.key) === null
  }

  const addRow = () => {
    const newRow: Record<string, unknown> = {}
    for (const col of columns) {
      newRow[col.key] = col.type === 'number' ? null : ''
    }
    onChange([...rows, newRow])
    // A windowed worksheet grid scrolls to the new point.
    setPointWindowStart(rows.length)
  }

  const removeRow = (index: number) => {
    if (hasFixedLoadPoints) return
    onChange(rows.filter((_, i) => i !== index))
  }

  const applyPasteReading = (
    base: Array<Record<string, unknown>>,
    reading: GridPasteReading,
    startRowIndex: number,
  ) =>
    applyTableWeighingRangeResolvers(
      field,
      applyPastedReadings({
        existingRows: base,
        parsedRows: reading.rows,
        startRowIndex,
        columns,
      }),
      assetSpecifications,
    )

  // Bulk paste (REQ-DOM-INP-001/002): parse a tab / pt-BR-CSV matrix from the
  // clipboard against the method's column schema and fill rows/columns from the
  // pasted cell. Rejected pastes are flagged (toast) and leave readings intact.
  // All parsing lives in the pure `paste.ts` helpers (REQ-DOM-INP-003): this
  // handler only wires clipboard I/O.
  //
  // A paste writes only into columns on screen: one the layout hides (a phase
  // out of the view, a value filled automatically) refuses it. In the
  // worksheet grid (points across) a shape that reads both ways is applied
  // one spreadsheet row per point and the grid says so, with the other way
  // one click away (`PasteNotice`): never a silent transposition.
  const handleCellPaste = (
    event: ClipboardEvent<HTMLElement>,
    rowIndex: number,
    colKey: string,
    layout: 'grid' | 'cards' | 'table',
  ) => {
    if (disabled) return

    const text = event.clipboardData.getData('text')
    // Only intercept a genuine matrix paste; a single-cell value keeps the
    // native input paste (with its own numeric parsing/validation).
    if (!/[\t\n\r]/.test(text)) return

    if (!columns.some((column) => column.key === colKey)) return

    event.preventDefault()

    const planned = planGridPaste({
      text,
      columns,
      quantities: layout === 'grid' ? gridQuantities : [],
      startKey: colKey,
      isShown: (column) => showsColumn(layout, column),
    })
    if (!planned.ok) {
      const section = planned.hiddenColumn
        ? phaseHiddenSection(planned.hiddenColumn.key)
        : null
      if (layout === 'grid' && section?.title) {
        const sectionTitle = section.title
        toast.error(
          t`A colagem chegaria às leituras "${sectionTitle}", fora desta visualização. Nada foi colado.`,
          {
            action: {
              label: t`Mostrar antes e após`,
              onClick: () => setPhaseView('both'),
            },
          },
        )
        return
      }
      toast.error(planned.error)
      return
    }

    const merged = applyPasteReading(rows, planned.reading, rowIndex)
    onChange(merged)
    if (
      layout === 'grid' &&
      (planned.alternative || planned.reading.orientation === 'pointColumns')
    ) {
      setPasteNotice({
        before: rows,
        after: merged,
        reading: planned.reading,
        alternative: planned.alternative,
        startRowIndex: rowIndex,
      })
      return
    }
    setPasteNotice(null)
    toast.success(
      planned.reading.pointCount === 1
        ? '1 linha colada.'
        : `${planned.reading.pointCount} linhas coladas.`,
    )
  }

  const readPasteTheOtherWay = (notice: PasteNotice) => {
    if (!notice.alternative) return
    const merged = applyPasteReading(
      notice.before,
      notice.alternative,
      notice.startRowIndex,
    )
    onChange(merged)
    setPasteNotice({
      ...notice,
      after: merged,
      reading: notice.alternative,
      alternative: notice.reading,
    })
  }

  const undoPaste = (notice: PasteNotice) => {
    onChange(notice.before)
    setPasteNotice(null)
  }

  const updateCell = (rowIndex: number, colKey: string, cellValue: unknown) => {
    const newRows = [...rows]
    newRows[rowIndex] = applyTableWeighingRangeResolvers(
      field,
      [
        {
          ...newRows[rowIndex],
          [colKey]: cellValue,
        },
      ],
      assetSpecifications,
    )[0] ?? {
      ...newRows[rowIndex],
      [colKey]: cellValue,
    }
    onChange(newRows)
  }

  const updateMassComposition = (
    rowIndex: number,
    colKey: string,
    composition: MassCompositionValue | null,
  ) => {
    const col = columns.find((column) => column.key === colKey)
    const targetColumns = col?.massComposition?.targetColumns ?? {}
    const currentRow = rows[rowIndex] ?? {}
    const previousComposition = isMassCompositionValue(currentRow[colKey])
      ? currentRow[colKey]
      : null
    const nextRow: Record<string, unknown> = { ...currentRow }

    if (!composition) {
      nextRow[colKey] = ''

      if (previousComposition) {
        const labelTarget = targetColumns.compositionLabel
        if (
          labelTarget &&
          labelTarget !== colKey &&
          valuesMatch(nextRow[labelTarget], previousComposition.label)
        ) {
          nextRow[labelTarget] = ''
        }

        for (const [targetName, totalKey] of COMPOSITION_TOTAL_TARGETS) {
          const targetKey = targetColumns[targetName]
          const previousTotal = previousComposition.totals[totalKey]
          if (
            targetKey &&
            previousTotal != null &&
            valuesMatch(nextRow[targetKey], previousTotal)
          ) {
            nextRow[targetKey] = null
          }
        }
      }
    } else {
      nextRow[colKey] = composition

      const labelTarget = targetColumns.compositionLabel
      if (labelTarget && labelTarget !== colKey) {
        nextRow[labelTarget] = composition.label
      }

      for (const [targetName, totalKey] of COMPOSITION_TOTAL_TARGETS) {
        const targetKey = targetColumns[targetName]
        const total = composition.totals[totalKey]
        if (targetKey && total != null) {
          nextRow[targetKey] = total
        }
      }
    }

    const newRows = [...rows]
    newRows[rowIndex] =
      applyTableWeighingRangeResolvers(
        field,
        [nextRow],
        assetSpecifications,
      )[0] ?? nextRow
    onChange(newRows)
  }

  // Fill the `standard_value` column's configured target columns (value / U / k
  // / drift) from a chosen certified-value option. The cells stay editable so
  // the operator can override (manual fallback).
  const fillStandardValue = (
    rowIndex: number,
    colKey: string,
    option: StandardCertifiedValueOption,
  ) => {
    const nextRow = applyStandardValueOption({
      row: rows[rowIndex] ?? {},
      columnKey: colKey,
      columns,
      option,
    })

    const newRows = [...rows]
    newRows[rowIndex] =
      applyTableWeighingRangeResolvers(
        field,
        [nextRow],
        assetSpecifications,
      )[0] ?? nextRow
    onChange(newRows)
  }

  const getCalculatedTargets = (row: Record<string, unknown>) => {
    const targets = new Set<string>()

    for (const col of columns) {
      if (col.role !== 'mass_standard_composition') continue
      const cellValue = row[col.key]
      const composition = isMassCompositionValue(cellValue) ? cellValue : null
      if (!composition) continue

      const targetColumns = col.massComposition?.targetColumns ?? {}
      const labelTarget = targetColumns.compositionLabel
      if (labelTarget && labelTarget !== col.key) {
        targets.add(labelTarget)
      }

      for (const [targetName, totalKey] of COMPOSITION_TOTAL_TARGETS) {
        const targetKey = targetColumns[targetName]
        if (targetKey && composition.totals[totalKey] != null) {
          targets.add(targetKey)
        }
      }
    }

    const resolvedRange = resolveRowWeighingRange(
      field,
      row,
      assetSpecifications,
    )
    const resolutionFallback = !hasConfiguredRanges
      ? getAssetResolutionFallback(assetSpecifications)
      : null
    if (resolvedRange || resolutionFallback) {
      const targetColumns = weighingRangeResolver?.targetColumns ?? {}
      const targetKeys = resolvedRange
        ? Object.values(targetColumns)
        : [targetColumns.resolution, targetColumns.resolutionUnit]

      for (const targetKey of targetKeys) {
        if (targetKey) targets.add(targetKey)
      }
    }

    return targets
  }

  // Whether a cell has the certified-value picker beside its input.
  const columnHasPicker = (col: TableColumn) =>
    col.role === 'standard_value' ||
    (col.type === 'number' &&
      hasCertifiedValues &&
      isStandardRefColumn(col.key, col.label))
  // The text a number cell shows for each point, to size the columns to the
  // longest value (a reading is never cut).
  const columnValueWidth = (col: TableColumn) => {
    if (col.type !== 'number' || col.role === 'mass_standard_composition') {
      return 0
    }
    const displayUnit = resolveDisplayUnit(assetBaseUnit, col.unit)
    const texts = rows.map((row) =>
      measurementDisplayText({
        value: row[col.key],
        columnUnit: col.unit,
        displayUnit,
        maxDecimals:
          col.role !== 'standard_value' &&
          isResolutionConstrainedColumn(field, col)
            ? resolveRowResolutionDecimals(
                field,
                row,
                assetSpecifications,
                displayUnit,
              )
            : null,
      }),
    )
    return entryValueColumnWidth({ texts, hasPicker: columnHasPicker(col) })
  }

  // The worksheet grid's point window (null: every point fits, or unmeasured).
  // Every point column is as wide as the widest quantity needs, whichever
  // phase is in view, so the view does not move the layout.
  const pointPlan = usesWorksheetGrid
    ? planPointWindow({
        availableWidth,
        pointCount: rows.length,
        pointMinWidth: Math.max(
          0,
          ...gridSections.flatMap((section) =>
            section.columns.map(columnValueWidth),
          ),
        ),
      })
    : null
  const visiblePointCount = pointPlan?.visibleCount ?? rows.length
  // A longer value can narrow the window: keep the focused point on screen
  // (state from the previous render, the React "adjust state" pattern).
  const [windowCount, setWindowCount] = useState(visiblePointCount)
  if (windowCount !== visiblePointCount) {
    setWindowCount(visiblePointCount)
    setPointWindowStart((start) =>
      clampPointWindowStart(
        start,
        visiblePointCount,
        rows.length,
        focusedPoint,
      ),
    )
  }
  const windowStart = clampPointWindowStart(
    pointWindowStart,
    visiblePointCount,
    rows.length,
  )
  const pointWindowed = visiblePointCount < rows.length
  const revealPoint = (index: number) =>
    setPointWindowStart((start) =>
      clampPointWindowStart(start, visiblePointCount, rows.length, index),
    )

  // Grid rows are numbered over every section, shown or not, so a row keeps
  // its position when the view changes (the keyboard reads positions).
  const sectionRowStart: number[] = []
  let quantityRowCount = 0
  for (const section of gridSections) {
    sectionRowStart.push(quantityRowCount + 1)
    quantityRowCount += section.columns.length
  }
  const hiddenRowPositions = gridSections.flatMap((section, index) =>
    section.hidden
      ? section.columns.map(
          (_, offset) => (sectionRowStart[index] ?? 0) + offset,
        )
      : [],
  )

  // The bench follows the point the technician is on (a no-op elsewhere).
  const reportActivePoint = useReportBenchActivePoint()
  const grid = useEntryGrid({
    fieldKey: field.key,
    onActivePoint: reportActivePoint,
    pointWindow: pointWindowed
      ? {
          start: windowStart,
          visibleCount: visiblePointCount,
          total: rows.length,
          reveal: revealPoint,
        }
      : null,
    hiddenRows:
      usesWorksheetGrid && hiddenRowPositions.length > 0
        ? { rows: hiddenRowPositions, reveal: () => setPhaseView('both') }
        : null,
    onEscape: (input) => {
      const focusValue = plainFocusValue.current
      if (!focusValue || input.dataset.entryPlain == null) return false
      const current = rows[focusValue.rowIndex]?.[focusValue.colKey]
      if (valuesAreEqual(current, focusValue.value)) return false
      updateCell(focusValue.rowIndex, focusValue.colKey, focusValue.value)
      return true
    },
  })

  const rootProps = {
    onFocus: (event: FocusEvent<HTMLElement>) => {
      grid.rootProps.onFocus(event)
      const host = event.target.closest('[data-entry-point]')
      const point = Number(host?.getAttribute('data-entry-point'))
      setFocusedPoint(host && Number.isInteger(point) ? point : null)
    },
    onBlur: (event: FocusEvent<HTMLElement>) => {
      grid.rootProps.onBlur(event)
      const next = event.relatedTarget
      if (!(next instanceof Node && event.currentTarget.contains(next))) {
        setFocusedPoint(null)
      }
    },
  }

  if (columns.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {t`Tabela sem colunas definidas.`}
      </p>
    )
  }

  if (phaseMode === 'not_performed') {
    return (
      <div className="rounded-xl border p-4 text-sm text-muted-foreground">
        {t`Bloco marcado como não executado. As leituras deste bloco não são necessárias.`}
      </div>
    )
  }

  const renderCellInput = (
    row: Record<string, unknown>,
    rowIndex: number,
    col: TableColumn,
    calculatedTargets: Set<string>,
  ) => {
    const isCalculatedTarget = calculatedTargets.has(col.key)
    const isFixedLoadPoint =
      eccentricityLoadPointConfig?.pointColumn === col.key
    const isInactivePhaseColumn = !isColumnPhaseActive(col, phaseMode)
    const cellValue = row[col.key]
    const showPicker =
      col.type === 'number' &&
      hasCertifiedValues &&
      isStandardRefColumn(col.key, col.label)

    if (col.role === 'standard_value') {
      const displayUnit = resolveDisplayUnit(assetBaseUnit, col.unit)
      return (
        <StandardValueCell
          value={row[col.key]}
          onCommit={(val) => updateCell(rowIndex, col.key, val)}
          onPick={(option) => fillStandardValue(rowIndex, col.key, option)}
          options={
            disabled || isInactivePhaseColumn
              ? EMPTY_STANDARD_CERTIFIED_VALUE_OPTIONS
              : standardCertifiedValueOptions
          }
          onRestore={(val) => updateCell(rowIndex, col.key, val)}
          columnUnit={col.unit}
          displayUnit={displayUnit}
          disabled={disabled || isInactivePhaseColumn}
          className="h-8 w-full"
          presentation={usesCards ? 'field' : 'cell'}
        />
      )
    }

    if (col.role === 'mass_standard_composition') {
      const prevValue = rowIndex > 0 ? rows[rowIndex - 1]?.[col.key] : undefined
      const previousComposition = isMassCompositionValue(prevValue)
        ? prevValue
        : null
      const rowResolution = resolveRowResolution(
        field,
        row,
        assetSpecifications,
      )
      // Mass composition's accuracy-class suggestion is mass-only; narrow the
      // (now kind-generic) resolution unit to a mass unit, skipping otherwise.
      const rowResolutionMassUnit = rowResolution
        ? normalizeMassUnit(rowResolution.resolutionUnit)
        : null
      return (
        <MassCompositionCell
          value={row[col.key]}
          onChange={(val) => updateMassComposition(rowIndex, col.key, val)}
          options={massCompositionOptions}
          config={col.massComposition}
          disabled={disabled || isInactivePhaseColumn}
          presentation={usesCards ? 'field' : 'cell'}
          target={resolveMassCompositionTarget(field, row)}
          previousComposition={previousComposition}
          displayUnit={resolveDisplayUnit(
            assetBaseUnit,
            col.massComposition?.targetUnit ?? 'g',
          )}
          resolution={
            rowResolution && rowResolutionMassUnit != null
              ? {
                  value: rowResolution.resolution,
                  unit: rowResolutionMassUnit,
                }
              : null
          }
        />
      )
    }

    if (isInactivePhaseColumn) {
      return (
        <Input
          type="text"
          value="x"
          disabled
          className={cn(
            'h-8 w-full bg-muted/60 text-center text-muted-foreground',
            usesCards && 'max-sm:h-11',
          )}
          title={t`Etapa não aplicável para esta calibração`}
        />
      )
    }

    if (col.type === 'number') {
      const isReadOnlyCell = disabled || isCalculatedTarget || isFixedLoadPoint
      const displayUnit = resolveDisplayUnit(assetBaseUnit, col.unit)
      const maxDecimals = isResolutionConstrainedColumn(field, col)
        ? resolveRowResolutionDecimals(
            field,
            row,
            assetSpecifications,
            displayUnit,
          )
        : null

      return (
        <MeasurementNumberCell
          value={row[col.key]}
          onCommit={(val) => updateCell(rowIndex, col.key, val)}
          onRestore={(val) => updateCell(rowIndex, col.key, val)}
          presentation={usesCards ? 'field' : 'cell'}
          columnUnit={col.unit}
          displayUnit={displayUnit}
          maxDecimals={maxDecimals}
          disabled={isReadOnlyCell}
          certifiedValueOptions={
            showPicker && !isReadOnlyCell ? certifiedValueOptions : undefined
          }
          className={`h-8 w-full ${isCalculatedTarget || isFixedLoadPoint ? 'bg-muted/50' : ''}`}
          title={
            isFixedLoadPoint
              ? t`Ponto de carga definido pelo método`
              : isCalculatedTarget
                ? t`Valor calculado automaticamente`
                : undefined
          }
        />
      )
    }

    return (
      <Input
        type={col.type}
        value={
          isMassCompositionValue(cellValue)
            ? cellValue.label
            : cellValue != null
              ? String(cellValue)
              : ''
        }
        onChange={(e) => updateCell(rowIndex, col.key, e.target.value)}
        onFocus={() => {
          plainFocusValue.current = {
            rowIndex,
            colKey: col.key,
            value: row[col.key],
          }
        }}
        data-entry-plain=""
        disabled={disabled || isCalculatedTarget || isFixedLoadPoint}
        className={cn(
          'h-8 w-full',
          (isCalculatedTarget || isFixedLoadPoint) && 'bg-muted/50',
          usesCards && 'max-sm:h-11',
        )}
        title={
          isFixedLoadPoint
            ? t`Ponto de carga definido pelo método`
            : isCalculatedTarget
              ? t`Valor calculado automaticamente`
              : undefined
        }
      />
    )
  }

  const renderPanelColumn = (
    row: Record<string, unknown>,
    rowIndex: number,
    col: TableColumn,
    calculatedTargets: Set<string>,
  ) => {
    const isComposition = col.role === 'mass_standard_composition'

    return (
      <div
        key={col.key}
        className={
          isComposition
            ? 'min-w-0 space-y-1 md:col-span-2 xl:col-span-3'
            : 'min-w-0 space-y-1'
        }
        onPaste={(event) => handleCellPaste(event, rowIndex, col.key, 'cards')}
      >
        <label className="text-xs font-medium text-muted-foreground">
          {col.label}
          {col.unit && <span className="font-normal"> ({col.unit})</span>}
        </label>
        {renderCellInput(row, rowIndex, col, calculatedTargets)}
      </div>
    )
  }

  const renderReadingGroup = (
    title: string,
    groupColumns: TableColumn[],
    row: Record<string, unknown>,
    rowIndex: number,
    calculatedTargets: Set<string>,
  ) => {
    if (groupColumns.length === 0) return null

    return (
      <div className="rounded-xl border p-3">
        <p className="mb-3 font-medium text-muted-foreground text-sm">
          {title}
        </p>
        <div className="grid gap-2">
          {groupColumns.map((col) =>
            renderPanelColumn(row, rowIndex, col, calculatedTargets),
          )}
        </div>
      </div>
    )
  }

  const layoutToggle = shouldUsePanelRows ? (
    <>
      <span id={`${field.key}-layout-label`} className="sr-only">
        {t`Forma de preenchimento`}
      </span>
      <SegmentedControl
        name={`${field.key}-layout`}
        aria-labelledby={`${field.key}-layout-label`}
        size="sm"
        value={panelLayout}
        onValueChange={setPanelLayout}
        options={layoutOptions()}
      />
    </>
  ) : null

  const addRowFooter = !hasFixedLoadPoints ? (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={addRow} disabled={disabled}>
        <PlusIcon className="mr-2 h-4 w-4" />
        {t`Adicionar ponto`}
      </Button>
      <span className="text-xs text-muted-foreground">
        {t`Dica: cole (Ctrl+V) uma matriz da planilha, uma linha por ponto, para preencher vários pontos de uma vez. Com os pontos em colunas, como na grade, a colagem oferece essa leitura.`}
      </span>
    </div>
  ) : null

  if (usesWorksheetGrid) {
    const pointLabel = (row: Record<string, unknown>, rowIndex: number) => {
      const loadPoint = eccentricityLoadPointConfig
        ? String(row[eccentricityLoadPointConfig.pointColumn] ?? '')
        : ''
      return pointName(loadPoint, rowIndex)
    }
    const calculatedTargetsByRow = rows.map((row) => getCalculatedTargets(row))
    // Empty readings in the phase out of view, per point: the view never hides
    // where data is missing (a hint, and bench jumps show them again).
    const hiddenSection = gridSections.find((section) => section.hidden) ?? null
    const hiddenGapsByPoint = rows.map((row, rowIndex) =>
      hiddenSection
        ? hiddenSection.columns.filter(
            (col) =>
              col.type === 'number' &&
              !hasCellValue(row[col.key]) &&
              !(calculatedTargetsByRow[rowIndex]?.has(col.key) ?? false),
          ).length
        : 0,
    )
    const hiddenGapCount = hiddenGapsByPoint.reduce((sum, n) => sum + n, 0)
    const visiblePoints = rows
      .map((row, rowIndex) => ({ row, rowIndex }))
      .slice(windowStart, windowStart + visiblePointCount)
    const firstVisible = windowStart + 1
    const lastVisible = windowStart + visiblePoints.length
    const pager = pointWindowed ? (
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t`Pontos anteriores`}
          disabled={windowStart === 0}
          onClick={() =>
            setPointWindowStart(Math.max(0, windowStart - visiblePointCount))
          }
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t`Próximos pontos`}
          disabled={lastVisible >= rows.length}
          onClick={() => setPointWindowStart(windowStart + visiblePointCount)}
        >
          <ChevronRightIcon />
        </Button>
        <span
          className="text-muted-foreground text-sm tabular-nums"
          aria-live="polite"
        >
          {pagerText(firstVisible, lastVisible, rows.length)}
        </span>
      </div>
    ) : null
    const phaseViewControl = showPhaseView ? (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span id={`${field.key}-phase-view-label`} className="sr-only">
          {t`Leituras mostradas`}
        </span>
        <SegmentedControl
          name={`${field.key}-phase-view`}
          aria-labelledby={`${field.key}-phase-view-label`}
          size="sm"
          value={phaseView}
          onValueChange={setPhaseView}
          options={phaseViewOptions()}
        />
        {hiddenSection && hiddenGapCount > 0 ? (
          <span className="text-muted-foreground text-sm">
            {hiddenGapsText(hiddenGapCount, hiddenSection.title ?? '')}
          </span>
        ) : null}
      </div>
    ) : null
    const notice =
      pasteNotice && !disabled && rowsAreEqual(rows, pasteNotice.after)
        ? pasteNotice
        : null
    const pasteNoticeAlert = notice ? (
      <Alert role="status">
        <AlertDescription>
          <p>{pasteNoticeText(notice)}</p>
        </AlertDescription>
        <AlertAction>
          {notice.alternative ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => readPasteTheOtherWay(notice)}
            >
              {notice.alternative.orientation === 'pointColumns'
                ? t`Pontos em colunas`
                : t`Pontos em linhas`}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => undoPaste(notice)}>
            {t`Desfazer`}
          </Button>
        </AlertAction>
      </Alert>
    ) : null

    return (
      <div
        ref={measureRef}
        data-entry-root=""
        className="min-w-0 space-y-2"
        {...rootProps}
      >
        {/* One row: the as-found/as-left view (or the pager) and the layout.
            With both, the pager gets its own row above the points. */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {phaseViewControl ?? pager ?? <span />}
          {layoutToggle}
        </div>
        {phaseViewControl && pager ? pager : null}
        {pasteNoticeAlert}
        {rows.length === 0 ? (
          <div className="rounded-xl border p-4 text-center text-sm text-muted-foreground">
            {t`Nenhum ponto adicionado`}
          </div>
        ) : (
          <TableFrame
            label={readingsPerPointLabel(field.label)}
            density="entry"
            pinFirstColumn
            className={pointPlan ? 'table-fixed' : 'min-w-max'}
            style={
              pointPlan
                ? {
                    width:
                      pointPlan.labelWidth +
                      pointPlan.pointWidth * visiblePoints.length,
                  }
                : undefined
            }
            {...grid.tableProps}
          >
            {pointPlan ? (
              <colgroup>
                <col style={{ width: pointPlan.labelWidth }} />
                {visiblePoints.map(({ rowIndex }) => (
                  <col key={rowIndex} style={{ width: pointPlan.pointWidth }} />
                ))}
              </colgroup>
            ) : null}
            <TableHeader>
              <TableRow>
                <TableHead className={pointPlan ? undefined : 'min-w-44'}>
                  {t`Grandeza`}
                </TableHead>
                {visiblePoints.map(({ row, rowIndex }) => (
                  <TableHead
                    key={rowIndex}
                    className={cn('text-center', !pointPlan && 'min-w-32')}
                  >
                    <span className="inline-flex items-center gap-1">
                      {pointLabel(row, rowIndex)}
                      {!hasFixedLoadPoints && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={removePointLabel(
                            pointLabel(row, rowIndex),
                          )}
                          onClick={() => removeRow(rowIndex)}
                          disabled={disabled}
                          className="h-7 w-7 pointer-coarse:size-11"
                        >
                          <Trash2Icon className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </span>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {gridSections.map((section, sectionIndex) =>
                section.hidden || section.columns.length === 0
                  ? null
                  : [
                      section.title ? (
                        <TableRow key={`section-${section.title}`}>
                          <TableCell
                            colSpan={visiblePoints.length + 1}
                            className="bg-muted/40 font-medium text-muted-foreground text-xs"
                          >
                            {/* Stays in view while the points scroll. */}
                            <span className="sticky start-2.5">
                              {section.title}
                            </span>
                          </TableCell>
                        </TableRow>
                      ) : null,
                      ...section.columns.map((col, offset) => {
                        const rowPosition =
                          (sectionRowStart[sectionIndex] ?? 1) + offset
                        return (
                          <TableRow key={col.key}>
                            <TableHead
                              scope="row"
                              className={cn(
                                'font-medium text-xs',
                                !pointPlan && 'min-w-44',
                              )}
                            >
                              {/* One line, so every row keeps the entry
                                  height: the name truncates (full name in
                                  the tooltip), the unit always shows. */}
                              <span className="flex items-baseline gap-1">
                                <TruncatedText className="max-w-48">
                                  {col.label}
                                </TruncatedText>
                                {col.unit ? (
                                  <span className="shrink-0 font-normal">
                                    ({col.unit})
                                  </span>
                                ) : null}
                              </span>
                            </TableHead>
                            {visiblePoints.map(({ row, rowIndex }) => (
                              <TableCell
                                key={rowIndex}
                                numeric={col.type === 'number'}
                                data-entry-cell=""
                                data-entry-row={rowPosition}
                                data-entry-col={rowIndex}
                                data-entry-point={rowIndex}
                                data-bench-field={field.key}
                                data-bench-row={rowIndex}
                                className={cn(
                                  'px-1',
                                  !pointPlan && 'min-w-32',
                                  ENTRY_CELL_CLASS,
                                )}
                                onPaste={(event) =>
                                  handleCellPaste(
                                    event,
                                    rowIndex,
                                    col.key,
                                    'grid',
                                  )
                                }
                              >
                                {renderCellInput(
                                  row,
                                  rowIndex,
                                  col,
                                  calculatedTargetsByRow[rowIndex] ??
                                    new Set<string>(),
                                )}
                              </TableCell>
                            ))}
                          </TableRow>
                        )
                      }),
                    ],
              )}
            </TableBody>
          </TableFrame>
        )}
        {/* The bench jumps to a point by focusing its inputs
            (`focusBenchPoint`: its first empty input, else its first). A
            point the grid cannot show that way gets a stand-in that shows it
            and passes the focus on:
            - a point outside the window: the stand-in brings it into view;
            - a point whose only empty readings are in the phase out of view:
              the stand-in (empty, after the point's shown cells) shows both
              phases again, so a jump never lands on a filled cell while the
              gap stays hidden. */}
        <div className="sr-only">
          {rows.map((_, rowIndex) => {
            const offWindow =
              pointWindowed &&
              (rowIndex < windowStart ||
                rowIndex >= windowStart + visiblePointCount)
            const hiddenGap = (hiddenGapsByPoint[rowIndex] ?? 0) > 0
            if (!offWindow && !hiddenGap) return null
            return (
              <input
                // Its own key per kind: once the window shows the point, the
                // phase stand-in is a new (unfocused) input, so focusing it
                // runs the second step.
                key={`${offWindow ? 'window' : 'phase'}-${rowIndex}`}
                type="text"
                tabIndex={-1}
                aria-hidden="true"
                readOnly
                value=""
                data-bench-field={field.key}
                data-bench-row={rowIndex}
                onFocus={(event) => {
                  const root = event.currentTarget.closest('[data-entry-root]')
                  flushSync(() => {
                    if (offWindow) revealPoint(rowIndex)
                    else setPhaseView('both')
                  })
                  if (root) focusBenchPoint(field.key, rowIndex, root)
                }}
              />
            )
          })}
        </div>
        {addRowFooter}
      </div>
    )
  }

  if (usesCards) {
    return (
      <div
        ref={measureRef}
        data-entry-root=""
        className="min-w-0 space-y-2"
        {...rootProps}
      >
        {layoutToggle ? (
          <div className="flex justify-end">{layoutToggle}</div>
        ) : null}
        {rows.length === 0 ? (
          <div className="rounded-xl border p-4 text-center text-sm text-muted-foreground">
            {t`Nenhuma linha adicionada`}
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((row, rowIndex) => {
              const calculatedTargets = getCalculatedTargets(row)
              const loadPoint = eccentricityLoadPointConfig
                ? String(row[eccentricityLoadPointConfig.pointColumn] ?? '')
                : ''

              return (
                <div
                  key={rowIndex}
                  data-entry-point={rowIndex}
                  data-bench-field={field.key}
                  data-bench-row={rowIndex}
                  className="rounded-xl border bg-card p-4 shadow-xs/5"
                >
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-muted text-sm font-medium tabular-nums">
                        {rowIndex + 1}
                      </span>
                      <span className="text-sm font-medium">
                        {pointName(loadPoint, rowIndex)}
                      </span>
                    </div>
                    {!hasFixedLoadPoints && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t`Remover linha`}
                        onClick={() => removeRow(rowIndex)}
                        disabled={disabled}
                        className="h-10 w-10 active:scale-[0.96] max-sm:size-11"
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  {shouldGroupReadings ? (
                    <div className="space-y-4">
                      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                        {panelColumnGroups.primary.map((col) =>
                          isPanelVisibleColumn(col)
                            ? renderPanelColumn(
                                row,
                                rowIndex,
                                col,
                                calculatedTargets,
                              )
                            : null,
                        )}
                      </div>
                      <div className="grid gap-3 lg:grid-cols-2">
                        {renderReadingGroup(
                          t`Antes do ajuste`,
                          panelColumnGroups.before,
                          row,
                          rowIndex,
                          calculatedTargets,
                        )}
                        {renderReadingGroup(
                          t`Após o ajuste`,
                          panelColumnGroups.after,
                          row,
                          rowIndex,
                          calculatedTargets,
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {columns.map((col) =>
                        isPanelVisibleColumn(col)
                          ? renderPanelColumn(
                              row,
                              rowIndex,
                              col,
                              calculatedTargets,
                            )
                          : null,
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {!hasFixedLoadPoints && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={addRow}
              disabled={disabled}
            >
              <PlusIcon className="h-4 w-4 mr-2" />
              {t`Adicionar linha`}
            </Button>
            <span className="text-xs text-muted-foreground">
              {t`Dica: cole (Ctrl+V) uma matriz da planilha para preencher várias linhas de uma vez.`}
            </span>
          </div>
        )}
      </div>
    )
  }

  // The point table: one row per point. Measured, it fits its width: the
  // leading columns stay in the row and the rest collapse into a sub-row under
  // each point (usually the last readings: "Leitura 4…n").
  // Each column as wide as its control and its longest value need.
  const columnWidths = columns.map((col) =>
    Math.max(
      entryColumnWidth({
        type: col.type,
        role: col.role,
        hasPicker: columnHasPicker(col),
      }),
      columnValueWidth(col),
    ),
  )
  const fittedCount =
    availableWidth == null
      ? columns.length
      : planColumnFit({ availableWidth, columnWidths })
  const rowColumns = columns.slice(0, fittedCount)
  const subRowColumns = columns.slice(fittedCount)
  const subRowLabel = subRowColumns.every((col) =>
    foldText(col.label).includes('leitura'),
  )
    ? t`mais leituras`
    : t`mais campos`
  // Measured: a fixed layout whose columns share the width by their need.
  const fittedWidths = (() => {
    if (availableWidth == null) return null
    const needed = columnWidths.slice(0, fittedCount)
    const total = needed.reduce((sum, width) => sum + width, 0)
    const room = Math.max(0, availableWidth - ENTRY_TABLE_FIXED_WIDTH)
    const grow = total > 0 && room > total ? room / total : 1
    return needed.map((width) => Math.floor(width * grow))
  })()

  return (
    <div
      ref={measureRef}
      data-entry-root=""
      className="min-w-0 space-y-2"
      {...rootProps}
    >
      <TableFrame
        label={field.label}
        density="entry"
        pinFirstColumn
        className={fittedWidths ? 'table-fixed' : 'min-w-max'}
        {...grid.tableProps}
      >
        {fittedWidths ? (
          <colgroup>
            <col style={{ width: 48 }} />
            {rowColumns.map((col, index) => (
              <col key={col.key} style={{ width: fittedWidths[index] }} />
            ))}
            <col style={{ width: 48 }} />
          </colgroup>
        ) : null}
        <TableHeader>
          <TableRow>
            <TableHead className="w-12 text-center">#</TableHead>
            {rowColumns.map((col) => (
              <TableHead
                key={col.key}
                numeric={col.type === 'number'}
                className={fittedWidths ? undefined : 'min-w-32'}
              >
                {fittedWidths ? (
                  // Fitted: the name truncates (full name in the tooltip) so
                  // the header keeps one line; the unit always shows.
                  <span
                    className={cn(
                      'flex items-baseline gap-1',
                      col.type === 'number' && 'justify-end',
                    )}
                  >
                    <TruncatedText className="max-w-none">
                      {col.label}
                    </TruncatedText>
                    {col.unit && (
                      <span className="shrink-0 font-normal text-muted-foreground">
                        ({col.unit})
                      </span>
                    )}
                  </span>
                ) : (
                  <>
                    {col.label}
                    {col.unit && (
                      <span className="text-muted-foreground font-normal ml-1">
                        ({col.unit})
                      </span>
                    )}
                  </>
                )}
              </TableHead>
            ))}
            <TableHead className="w-12">
              <span className="sr-only">{t`Ações`}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={rowColumns.length + 2}
                className="text-center text-muted-foreground py-4"
              >
                {t`Nenhuma linha adicionada`}
              </TableCell>
            </TableRow>
          ) : (
            rows.flatMap((row, rowIndex) => {
              const calculatedTargets = getCalculatedTargets(row)

              const mainRow = (
                <TableRow
                  key={rowIndex}
                  data-bench-field={field.key}
                  data-bench-row={rowIndex}
                >
                  <TableCell className="text-center text-muted-foreground">
                    {rowIndex + 1}
                  </TableCell>
                  {rowColumns.map((col, colIndex) => {
                    return (
                      <TableCell
                        key={col.key}
                        numeric={col.type === 'number'}
                        data-entry-cell=""
                        data-entry-row={rowIndex * 2}
                        data-entry-col={colIndex}
                        data-entry-point={rowIndex}
                        className={cn(
                          'px-1',
                          !fittedWidths && 'min-w-32',
                          ENTRY_CELL_CLASS,
                        )}
                        onPaste={(event) =>
                          handleCellPaste(event, rowIndex, col.key, 'table')
                        }
                      >
                        {renderCellInput(row, rowIndex, col, calculatedTargets)}
                      </TableCell>
                    )
                  })}
                  <TableCell className="px-1">
                    {!hasFixedLoadPoints && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t`Remover linha`}
                        onClick={() => removeRow(rowIndex)}
                        disabled={disabled}
                        className="h-8 w-8 pointer-coarse:size-11"
                      >
                        <Trash2Icon className="h-4 w-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              )
              if (subRowColumns.length === 0) return [mainRow]

              return [
                mainRow,
                <TableRow
                  key={`${rowIndex}-more`}
                  data-entry-subrow=""
                  data-bench-field={field.key}
                  data-bench-row={rowIndex}
                >
                  <TableCell>
                    <span className="sr-only">
                      {subRowName(rowIndex, subRowLabel)}
                    </span>
                  </TableCell>
                  <TableCell colSpan={rowColumns.length + 1} className="px-1">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      {subRowColumns.map((col, index) => (
                        <label
                          key={col.key}
                          data-entry-cell=""
                          data-entry-row={rowIndex * 2 + 1}
                          data-entry-col={fittedCount + index}
                          data-entry-point={rowIndex}
                          className={cn(
                            'flex items-center gap-2',
                            ENTRY_CELL_CLASS,
                          )}
                          onPaste={(event) =>
                            handleCellPaste(event, rowIndex, col.key, 'table')
                          }
                        >
                          <span className="whitespace-nowrap text-muted-foreground text-xs">
                            {col.label}
                            {col.unit ? ` (${col.unit})` : ''}
                          </span>
                          <span
                            className="shrink-0"
                            // The cell's need less its own `px-1`.
                            style={{
                              width:
                                (columnWidths[fittedCount + index] ?? 136) - 8,
                            }}
                          >
                            {renderCellInput(
                              row,
                              rowIndex,
                              col,
                              calculatedTargets,
                            )}
                          </span>
                        </label>
                      ))}
                    </div>
                  </TableCell>
                </TableRow>,
              ]
            })
          )}
        </TableBody>
      </TableFrame>
      {!hasFixedLoadPoints && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={addRow}
            disabled={disabled}
          >
            <PlusIcon className="h-4 w-4 mr-2" />
            {t`Adicionar linha`}
          </Button>
          <span className="text-xs text-muted-foreground">
            {t`Dica: cole (Ctrl+V) uma matriz da planilha para preencher várias linhas de uma vez.`}
          </span>
        </div>
      )}
    </div>
  )
}
