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
import { jobRouteId } from '@/lib/route-identifiers'

import { REVIEW_TABS, type ReviewTab } from './review-search'

/**
 * Decisões (spec §3.4): one queue of what waits on an approver, by kind. Every
 * tab reads the existing list of its kind under exactly the filter that list's
 * own page and the views panel use, so a tab's count is that list's total and
 * equals the rows "Ver na lista" opens (the parity test checks each source
 * against the list's URL reader and the panel views of the same name).
 *
 * The page decides calibrations here, with the job page's own dialogs and
 * commands. Methods, NC, CAPA and competences show their evidence summary and
 * send the decision to the record page that already runs it: those regulated
 * flows are never re-implemented.
 */

/** A list the queue reads: the route of its page and the filter it opens. */
export type ReviewSourceLink = {
  to: DashboardRouteId
  search: Readonly<Record<string, string>>
}

type ReviewSource = {
  id: string
  /** The group heading in the queue ("Em revisão", "Falha na emissão"). */
  group: string
  link: ReviewSourceLink
}

type ReviewTabDef = {
  label: string
  /** The command permission an approver needs for this kind (access.ts). */
  permission: PermissionCheck
  sources: readonly ReviewSource[]
  /** The queue's accessible name. */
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

/**
 * The tabs a role decides on. It only hides: the server still checks every
 * command. Owner and admin see all five; no other role sees any.
 */
export function visibleReviewTabs(role: RoleName): ReviewTab[] {
  return REVIEW_TABS.filter((tab) =>
    checkRolePermission(role, REVIEW_TAB_DEFS[tab].permission),
  )
}

// — Tabs —

/** The tab to show: the asked one if the role sees it, else the first. */
export function resolveReviewTab(
  asked: ReviewTab | undefined,
  visible: readonly ReviewTab[],
): ReviewTab | null {
  if (asked && visible.includes(asked)) return asked
  return visible[0] ?? null
}

// — Items —

export type ReviewItemRef =
  | { kind: 'job'; job: JobListItem }
  | { kind: 'method'; method: MethodListItem }
  | { kind: 'nc'; nc: NonConformanceListItem }
  | { kind: 'capa'; capa: CapaListItem }
  | { kind: 'competence'; competence: CompetenceListItem }

export type ReviewItem = {
  /** The `?item=` value: the record's code (or `M-`/`C-` + id). */
  id: string
  sourceId: string
  code: string
  title: string
  /** Who and for whom ("Metalúrgica Horizonte · Tina Técnica"). */
  subtitle: string
  /** The instant the age is counted from, and what it means. */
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
    subtitle: joinDefined([method.assetTypeName]),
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
    code: competence.assetTypeName ?? t`Competência`,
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

/** "há 2 dias", "hoje"; null without a readable instant. */
export function daysSinceLabel(iso: string | null, now: Date): string | null {
  const time = iso ? Date.parse(iso) : Number.NaN
  if (Number.isNaN(time)) return null
  const days = Math.max(0, Math.floor((now.getTime() - time) / 86_400_000))
  if (days === 0) return t`hoje`
  return plural(days, { 0: 'há 0 dias', one: 'há # dia', other: 'há # dias' })
}

/** Oldest first (the one waiting longest is decided first). Stable. */
export function oldestFirst(items: readonly ReviewItem[]): ReviewItem[] {
  return (
    items
      .map((item, index) => ({ item, index }))
      // oxlint-disable-next-line unicorn/no-array-sort -- toSorted needs es2023; the mapped array is fresh.
      .sort(
        (a, b) =>
          timeOf(a.item.since) - timeOf(b.item.since) || a.index - b.index,
      )
      .map(({ item }) => item)
  )
}

/**
 * The item that opens after `decidedId` leaves the queue: the one below it,
 * else the one above, else none. Computed on the order the reviewer saw.
 */
export function nextItemAfter(
  ids: readonly string[],
  decidedId: string,
): string | null {
  const index = ids.indexOf(decidedId)
  if (index === -1) return ids[0] ?? null
  return ids[index + 1] ?? ids[index - 1] ?? null
}

/** The selected item: the URL's while it is in the queue, else the first. */
export function resolveSelectedItem(
  ids: readonly string[],
  asked: string | undefined,
): string | null {
  if (asked && ids.includes(asked)) return asked
  return ids[0] ?? null
}

/** The job page id of a calibration item (the encoded code, as the router's). */
export function jobPageId(code: string): string {
  return jobRouteId({ jobId: code })
}

// — Returning a calibration for correction —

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

/**
 * The reason the `reject` command records: the code's label and the written
 * explanation, both required. `null` while either is missing (the dialog
 * keeps its button disabled).
 */
export function composeReturnReason(
  code: ReturnReasonCode | '',
  text: string,
): string | null {
  const written = text.trim()
  const reason = RETURN_REASON_CODES.find((entry) => entry.value === code)
  if (!reason || written === '') return null
  return `${reason.label}: ${written}`
}

// — Evidence helpers —

export type StandardValidity = {
  state: 'valid' | 'expired' | 'unknown'
  /** The standard's next calibration date (its validity end), if known. */
  validUntil: string | null
}

/**
 * Whether a standard's calibration was valid on the day the calibration was
 * performed: valid until its next calibration date. No date: unknown.
 */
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

/**
 * The instrument's last approved calibration other than this one: the one
 * approved most recently.
 */
export function pickLastApproved(
  jobs: readonly JobListItem[],
  currentJobId: string,
): JobListItem | null {
  // An approved job without a readable date ranks below every dated one.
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

/**
 * Point-by-point error of this calibration beside the last one, matched by
 * the nominal point as both certificates print it. The UI shows the engine's
 * stored values; it computes no difference.
 */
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

/** The decision receipt's element id: the decision dialogs hand focus to it. */
export const DECISION_RECEIPT_ID = 'review-decision-receipt'

/** One measurement point of the Decisões point map. */
export type PointMapEntry = {
  key: string
  /** "Ponto 3 · 2.000" (the nominal as the certificate prints it). */
  label: string
  /** Neutral when the point has no tolerance verdict (no margin). */
  tone: SignalTone
  /** The decision's words ("Conforme", "Não conforme condicional", …). */
  verdict: string
  judged: boolean
  /** The point's recorded error and U ("erro 0,0002 g · U ±0,0004 g"). */
  detail: string | null
}

/** One measurement point the map draws, from whichever table recorded it. */
export type PointMapRow = {
  key: string
  point: unknown
  /** The nominal's unit, when the reading table declares one. */
  unit?: string
  error?: unknown
  errorUnit?: string
  uncertainty?: unknown
  uncertaintyUnit?: string
}

/** The per-point results of the compiled catalog methods. */
const POINT_ERROR_KEY = 'erro'
const POINT_UNCERTAINTY_KEY = 'u_expandida'

/** The column that names a point: the reference value, else the first number. */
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

/**
 * The points the map draws, from the evidence the record holds:
 *  - the adjustment summary (as-found/as-left methods), whose rows carry the
 *    margins the verdict judged;
 *  - otherwise the first reading table the reviewer sees ("Leituras
 *    registradas": one row per point), named by its reference column, with
 *    the error and U the results store per point (`erro`, `u_expandida`)
 *    when they line up with the rows. These carry no margin, so they stay
 *    neutral ("sem tolerância declarada"); nothing is judged here.
 */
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

/**
 * The point map above the verdict: one entry per measurement point, in table
 * order, with the verdict the record already decided for it
 * (`verdict.pointDecisions`, the same `decidePoint` the bench and the
 * approval use). A point with no margin has no verdict and stays neutral:
 * nothing here judges anew. The summary counts what the verdict counts.
 */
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

/** "5 pontos · 4 conformes · 1 não conforme" (the parts that are non-zero). */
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

/**
 * The toast's one fact after a decision: what the command recorded, never the
 * certificate's state. The receipt owns that (it follows the server, from
 * "sendo gerado" to "Certificado pronto"), so a toast written at the moment of
 * the answer can never contradict the receipt beside it a second later.
 */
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
