import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { plural, t } from '@lingui/core/macro'

import type {
  CapaListItem,
  CompetenceListItem,
  JobListItem,
  NonConformanceListItem,
} from '@calibra-facil/contracts'
import type { PermissionCheck, RoleName } from '@calibra-facil/auth/access'
import { checkRolePermission } from '@calibra-facil/auth/client'
import { JOB_STATUS } from '@calibra-facil/schemas'
import {
  COMPETENCE_STATUS,
  CORRECTIVE_ACTION_STATUS,
  METHOD_STATUS,
  NON_CONFORMANCE_STATUS,
} from '@calibra-facil/schemas/machines'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import type { DashboardRouteId } from '@/app/router/route-registry'
import type {
  AdjustmentSummaryRow,
  JobVerdict,
  ReviewFormula,
  ReviewMethodColumn,
  ReviewMethodField,
} from '@/features/jobs/detail-model'
import { arrayValueAt, formatReviewValue } from '@/features/jobs/detail-model'
import type { MethodListItem } from '@/features/methods/types'
import { recordRouteId } from '@/lib/route-identifiers'

import { REVIEW_TABS, type ReviewTab } from './review-search'

export type ReviewSourceLink = {
  to: DashboardRouteId
  search: Readonly<Record<string, string>>
}

type ReviewSource = {
  id: string
  group: string
  link: ReviewSourceLink
}

type ReviewTabDef = {
  label: string
  permission: PermissionCheck
  sources: readonly ReviewSource[]
  listLabel: string
  empty: string
}

export const REVIEW_TAB_DEFS = {
  calibrations: {
    get label() {
      return t`Calibrações`
    },
    permission: { calibration: ['approve'] },
    get listLabel() {
      return t`Calibrações aguardando decisão`
    },
    get empty() {
      return t`Nenhuma calibração aguarda revisão.`
    },
    sources: [
      {
        id: 'jobs-review',
        get group() {
          return t`Em revisão`
        },
        link: { to: '/dashboard/jobs', search: { status: 'REVIEW' } },
      },
      {
        id: 'jobs-render-failed',
        get group() {
          return t`Falha na emissão`
        },
        link: { to: '/dashboard/jobs', search: { status: 'RENDER_FAILED' } },
      },
    ],
  },
  methods: {
    get label() {
      return t`Métodos`
    },
    permission: { template: ['publish'] },
    get listLabel() {
      return t`Métodos aguardando decisão`
    },
    get empty() {
      return t`Nenhum método aguarda aprovação.`
    },
    sources: [
      {
        id: 'methods-pending',
        get group() {
          return t`Aguardando revisão técnica`
        },
        link: {
          to: '/dashboard/methods',
          search: { status: 'PENDING_APPROVAL' },
        },
      },
      {
        id: 'methods-reviewed',
        get group() {
          return t`Revisados, aguardando publicação`
        },
        link: {
          to: '/dashboard/methods',
          search: { status: 'TECHNICAL_REVIEWED' },
        },
      },
    ],
  },
  nc: {
    get label() {
      return t`NC`
    },
    permission: { non_conformance: ['approve_disposition'] },
    get listLabel() {
      return t`Não conformidades sem disposição`
    },
    get empty() {
      return t`Nenhuma não conformidade aguarda disposição.`
    },
    sources: [
      {
        id: 'nc-open',
        get group() {
          return t`Sem disposição`
        },
        link: { to: '/dashboard/nc', search: { status: 'open' } },
      },
    ],
  },
  capa: {
    get label() {
      return t`CAPA`
    },
    permission: { capa: ['verify'] },
    get listLabel() {
      return t`CAPA em verificação`
    },
    get empty() {
      return t`Nenhuma CAPA aguarda verificação de eficácia.`
    },
    sources: [
      {
        id: 'capa-verification',
        get group() {
          return t`Em verificação`
        },
        link: { to: '/dashboard/capa', search: { status: 'VERIFICATION' } },
      },
    ],
  },
  competences: {
    get label() {
      return t`Competências`
    },
    permission: { competence: ['approve'] },
    get listLabel() {
      return t`Competências aguardando avaliação`
    },
    get empty() {
      return t`Nenhuma competência aguarda avaliação.`
    },
    sources: [
      {
        id: 'competences-pending',
        get group() {
          return t`Aguardando avaliação`
        },
        link: {
          to: '/dashboard/personnel',
          search: { status: 'PENDING_EVALUATION' },
        },
      },
    ],
  },
} as const satisfies Record<ReviewTab, ReviewTabDef>

export function visibleReviewTabs(role: RoleName): ReviewTab[] {
  return REVIEW_TABS.filter((tab) =>
    checkRolePermission(role, REVIEW_TAB_DEFS[tab].permission),
  )
}

export function resolveReviewTab(
  asked: ReviewTab | undefined,
  visible: readonly ReviewTab[],
): ReviewTab | null {
  if (asked && visible.includes(asked)) return asked
  return visible[0] ?? null
}

export type ReviewItemRef =
  | { kind: 'job'; job: JobListItem }
  | { kind: 'method'; method: MethodListItem }
  | { kind: 'nc'; nc: NonConformanceListItem }
  | { kind: 'capa'; capa: CapaListItem }
  | { kind: 'competence'; competence: CompetenceListItem }

export type ReviewItem = {
  id: string
  sourceId: string
  code: string
  title: string
  subtitle: string
  since: string | null
  sinceLabel: string
  status: { label: string; tone: SignalTone }
  ref: ReviewItemRef
}

function joinDefined(parts: ReadonlyArray<string | null | undefined>) {
  return parts.filter((part) => part != null && part !== '').join(' · ')
}

export function jobReviewItem(job: JobListItem, sourceId: string): ReviewItem {
  return {
    id: job.jobId,
    sourceId,
    code: job.jobId,
    title: job.assetName ?? job.serviceName ?? t`Instrumento`,
    subtitle: joinDefined([job.assetTag, job.customerName, job.technicianName]),
    since: job.updatedAt,
    sinceLabel: t`atualizada`,
    status: {
      label: JOB_STATUS.label(job.status),
      tone: JOB_STATUS.tone(job.status),
    },
    ref: { kind: 'job', job },
  }
}

export function methodReviewItem(
  method: MethodListItem,
  sourceId: string,
): ReviewItem {
  const version = method.version
  return {
    id: `M-${method.id}`,
    sourceId,
    code: t`Rev. ${version}`,
    title: method.name,
    subtitle: joinDefined([
      assetTypeLabel(method.assetTypeSlug, method.assetTypeName),
    ]),
    since: method.methodCompiledAt ?? method.createdAt,
    sinceLabel: t`enviado`,
    status: {
      label: METHOD_STATUS.label(method.status),
      tone: METHOD_STATUS.tone(method.status),
    },
    ref: { kind: 'method', method },
  }
}

export function ncReviewItem(
  nc: NonConformanceListItem,
  sourceId: string,
): ReviewItem {
  return {
    id: nc.ncNumber,
    sourceId,
    code: nc.ncNumber,
    title: nc.description,
    subtitle: joinDefined([nc.detectedByName]),
    since: nc.detectedAt,
    sinceLabel: t`detectada`,
    status: {
      label: NON_CONFORMANCE_STATUS.label(nc.status),
      tone: NON_CONFORMANCE_STATUS.tone(nc.status),
    },
    ref: { kind: 'nc', nc },
  }
}

export function capaReviewItem(
  capa: CapaListItem,
  sourceId: string,
): ReviewItem {
  return {
    id: capa.capaNumber,
    sourceId,
    code: capa.capaNumber,
    title: capa.title,
    subtitle: joinDefined([capa.responsibleName]),
    since: capa.implementedAt ?? capa.updatedAt,
    sinceLabel: t`implementada`,
    status: {
      label: CORRECTIVE_ACTION_STATUS.label(capa.status),
      tone: CORRECTIVE_ACTION_STATUS.tone(capa.status),
    },
    ref: { kind: 'capa', capa },
  }
}

export function competenceReviewItem(
  competence: CompetenceListItem,
  sourceId: string,
): ReviewItem {
  return {
    id: `C-${competence.id}`,
    sourceId,
    code:
      assetTypeLabel(competence.assetTypeSlug, competence.assetTypeName) ??
      t`Competência`,
    title: competence.userName,
    subtitle: competence.scopeDescription,
    since: competence.createdAt,
    sinceLabel: t`solicitada`,
    status: {
      label: COMPETENCE_STATUS.label(competence.status),
      tone: COMPETENCE_STATUS.tone(competence.status),
    },
    ref: { kind: 'competence', competence },
  }
}

function timeOf(iso: string | null): number {
  if (!iso) return Number.POSITIVE_INFINITY
  const time = Date.parse(iso)
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time
}

export function daysSinceLabel(iso: string | null, now: Date): string | null {
  const time = iso ? Date.parse(iso) : Number.NaN
  if (Number.isNaN(time)) return null
  const days = Math.max(0, Math.floor((now.getTime() - time) / 86_400_000))
  if (days === 0) return t`hoje`
  return plural(days, { 0: 'há 0 dias', one: 'há # dia', other: 'há # dias' })
}

export function oldestFirst(items: readonly ReviewItem[]): ReviewItem[] {
  return (
    items
      .map((item, index) => ({ item, index }))
      // oxlint-disable-next-line unicorn/no-array-sort
      .sort(
        (a, b) =>
          timeOf(a.item.since) - timeOf(b.item.since) || a.index - b.index,
      )
      .map(({ item }) => item)
  )
}

export function nextItemAfter(
  ids: readonly string[],
  decidedId: string,
): string | null {
  const index = ids.indexOf(decidedId)
  if (index === -1) return ids[0] ?? null
  return ids[index + 1] ?? ids[index - 1] ?? null
}

export type ReviewSelection = { id: string | null; missing: string | null }

export function resolveSelectedItem(
  ids: readonly string[],
  asked: string | undefined,
  settled: boolean,
): ReviewSelection {
  if (!asked) return { id: ids[0] ?? null, missing: null }
  if (ids.includes(asked)) return { id: asked, missing: null }
  return { id: null, missing: settled ? asked : null }
}

export function jobPageId(job: { publicId: string }): string {
  return recordRouteId(job)
}

export const RETURN_REASON_CODES = [
  {
    value: 'readings',
    get label() {
      return t`Leituras incompletas ou inconsistentes`
    },
  },
  {
    value: 'standards',
    get label() {
      return t`Padrão inadequado ou vencido`
    },
  },
  {
    value: 'environment',
    get label() {
      return t`Condições ambientais`
    },
  },
  {
    value: 'method',
    get label() {
      return t`Método ou revisão incorretos`
    },
  },
  {
    value: 'instrument',
    get label() {
      return t`Dados do instrumento`
    },
  },
  {
    value: 'other',
    get label() {
      return t`Outro motivo`
    },
  },
] as const

export type ReturnReasonCode = (typeof RETURN_REASON_CODES)[number]['value']

export function isReturnReasonCode(value: unknown): value is ReturnReasonCode {
  return RETURN_REASON_CODES.some((code) => code.value === value)
}

export function composeReturnReason(
  code: ReturnReasonCode | '',
  text: string,
): string | null {
  const written = text.trim()
  const reason = RETURN_REASON_CODES.find((entry) => entry.value === code)
  if (!reason || written === '') return null
  return `${reason.label}: ${written}`
}

export type StandardValidity = {
  state: 'valid' | 'expired' | 'unknown'
  validUntil: string | null
}

export function standardValidityAt(
  standard: { nextCalibrationDate: string | null },
  performedAt: string | null,
): StandardValidity {
  const validUntil = standard.nextCalibrationDate
  if (!validUntil || !performedAt) return { state: 'unknown', validUntil }
  const until = Date.parse(validUntil)
  const at = Date.parse(performedAt)
  if (Number.isNaN(until) || Number.isNaN(at)) {
    return { state: 'unknown', validUntil }
  }
  return { state: at <= until ? 'valid' : 'expired', validUntil }
}

export function pickLastApproved(
  jobs: readonly JobListItem[],
  currentJobId: string,
): JobListItem | null {
  const rank = (job: JobListItem) => {
    const time = timeOf(job.approvedAt)
    return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY
  }
  let latest: JobListItem | null = null
  for (const job of jobs) {
    if (job.jobId === currentJobId || job.status !== 'APPROVED') continue
    if (!latest || rank(job) > rank(latest)) latest = job
  }
  return latest
}

export type ComparisonRow = {
  key: string
  point: string
  current: string
  previous: string | null
}

export function buildComparisonRows(
  current: readonly AdjustmentSummaryRow[],
  previous: readonly AdjustmentSummaryRow[],
): ComparisonRow[] {
  const previousByPoint = new Map(
    previous.map((row) => [
      formatReviewValue(row.point),
      row.afterError ?? row.beforeError,
    ]),
  )
  return current.map((row) => {
    const point = formatReviewValue(row.point)
    const previousError = previousByPoint.get(point)
    return {
      key: row.key,
      point,
      current: formatReviewValue(row.afterError ?? row.beforeError),
      previous:
        previousError === undefined ? null : formatReviewValue(previousError),
    }
  })
}

export const DECISION_RECEIPT_ID = 'review-decision-receipt'

export type PointMapEntry = {
  key: string
  label: string
  tone: SignalTone
  verdict: string
  judged: boolean
  detail: string | null
}

export type PointMapRow = {
  key: string
  point: unknown
  unit?: string
  error?: unknown
  errorUnit?: string
  uncertainty?: unknown
  uncertaintyUnit?: string
}

const POINT_ERROR_KEY = 'erro'
const POINT_UNCERTAINTY_KEY = 'u_expandida'

function nominalColumn(
  columns: readonly ReviewMethodColumn[],
): ReviewMethodColumn | undefined {
  return (
    columns.find(
      (column) =>
        ('role' in column && column.role === 'standard_value') ||
        ('quantityKind' in column && column.quantityKind === 'reference'),
    ) ?? columns.find((column) => column.type === 'number')
  )
}

export function pointMapRows(review: {
  adjustmentSummaryRows: readonly AdjustmentSummaryRow[]
  criticalReviewFields: readonly ReviewMethodField[]
  displayReviewData: Record<string, unknown> | null | undefined
  displayReviewResults: Record<string, unknown> | null | undefined
  reviewFormulas: readonly ReviewFormula[]
  displayUnitForReview: (unit?: string | null) => string | undefined
}): PointMapRow[] {
  const unitOf = (unit?: string | null) =>
    review.displayUnitForReview(unit) ?? undefined
  const formulaUnit = (key: string) =>
    unitOf(review.reviewFormulas.find((f) => f.outputKey === key)?.unit)
  if (review.adjustmentSummaryRows.length > 0) {
    return review.adjustmentSummaryRows.map((row) => ({
      key: row.key,
      point: row.point,
      error: row.afterError ?? row.beforeError,
      uncertainty: row.afterUncertainty ?? row.beforeUncertainty ?? undefined,
    }))
  }
  for (const field of review.criticalReviewFields) {
    if (field.type !== 'table') continue
    const value = review.displayReviewData?.[field.key]
    if (!Array.isArray(value) || value.length === 0) continue
    const column = nominalColumn(field.columns ?? [])
    const perPoint = (key: string) => {
      const values = review.displayReviewResults?.[key]
      return Array.isArray(values) && values.length === value.length
        ? values
        : null
    }
    const errors = perPoint(POINT_ERROR_KEY)
    const uncertainties = perPoint(POINT_UNCERTAINTY_KEY)
    return value.map((row: unknown, index) => {
      const nominal =
        column && row && typeof row === 'object'
          ? Reflect.get(row, column.key)
          : undefined
      return {
        key: `reading-${field.key}-${index}`,
        point: nominal,
        unit: unitOf(column?.unit ?? field.unit),
        error: arrayValueAt(errors, index),
        errorUnit: formulaUnit(POINT_ERROR_KEY),
        uncertainty: arrayValueAt(uncertainties, index),
        uncertaintyUnit: formulaUnit(POINT_UNCERTAINTY_KEY),
      }
    })
  }
  return []
}

function pointDetail(row: PointMapRow): string | null {
  const parts: string[] = []
  if (row.error !== undefined && row.error !== null && row.error !== '') {
    const error = formatReviewValue(row.error, row.errorUnit)
    parts.push(t`erro ${error}`)
  }
  if (
    row.uncertainty !== undefined &&
    row.uncertainty !== null &&
    row.uncertainty !== ''
  ) {
    parts.push(`U ±${formatReviewValue(row.uncertainty, row.uncertaintyUnit)}`)
  }
  return parts.length > 0 ? parts.join(' · ') : null
}

export function buildPointMap(
  rows: ReadonlyArray<PointMapRow>,
  decisions: JobVerdict['pointDecisions'],
): {
  points: PointMapEntry[]
  judged: number
  within: number
  out: number
  conditional: number
} {
  const byKey = new Map(decisions.map((decision) => [decision.key, decision]))
  const points = rows.map((row, index): PointMapEntry => {
    const decision = byKey.get(row.key)
    const nominal = formatReviewValue(row.point, row.unit)
    const point = index + 1
    const label =
      nominal && nominal !== '-'
        ? t`Ponto ${point} · ${nominal}`
        : t`Ponto ${point}`
    const detail = pointDetail(row)
    return decision
      ? {
          key: row.key,
          label,
          tone: decision.tone,
          verdict: decision.label,
          judged: true,
          detail,
        }
      : {
          key: row.key,
          label,
          tone: 'neutral',
          verdict: t`Sem tolerância declarada`,
          judged: false,
          detail,
        }
  })
  const judged = points.filter((point) => point.judged)
  const within = judged.filter((point) => point.tone === 'ok').length
  const out = judged.filter((point) => point.tone === 'critical').length
  return {
    points,
    judged: judged.length,
    within,
    out,
    conditional: judged.length - within - out,
  }
}

export function pointMapSummary(
  map: Pick<
    ReturnType<typeof buildPointMap>,
    'points' | 'judged' | 'within' | 'out' | 'conditional'
  >,
): { total: string; parts: Array<{ text: string; tone: SignalTone }> } {
  const n = map.points.length
  const total = plural(n, { 0: '0 pontos', one: '# ponto', other: '# pontos' })
  if (map.judged === 0) {
    return {
      total,
      parts: [{ text: t`sem tolerância declarada`, tone: 'neutral' }],
    }
  }
  const parts: Array<{ text: string; tone: SignalTone }> = []
  if (map.within > 0) {
    parts.push({
      text: plural(
        { count: map.within },
        { 0: '0 conformes', one: '# conforme', other: '# conformes' },
      ),
      tone: 'ok',
    })
  }
  if (map.out > 0) {
    parts.push({
      text: plural(
        { count: map.out },
        {
          0: '0 não conformes',
          one: '# não conforme',
          other: '# não conformes',
        },
      ),
      tone: 'critical',
    })
  }
  if (map.conditional > 0) {
    parts.push({
      text: plural(
        { count: map.conditional },
        {
          0: '0 condicionais',
          one: '# condicional',
          other: '# condicionais',
        },
      ),
      tone: 'warning',
    })
  }
  const unjudged = n - map.judged
  if (unjudged > 0) {
    parts.push({
      text: t`${unjudged} sem tolerância`,
      tone: 'neutral',
    })
  }
  return { total, parts }
}

export function decisionToastFact(decision: {
  code: string
  outcome: 'approved' | 'returned' | 'retried'
}): string {
  const code = decision.code
  switch (decision.outcome) {
    case 'approved':
      return t`${code} · aprovação registrada; o certificado aparece no aviso “Última decisão”.`
    case 'returned':
      return t`${code} · o motivo ficou no histórico.`
    case 'retried':
      return t`${code} · nova emissão pedida; o andamento aparece no aviso “Última decisão”.`
  }
}
