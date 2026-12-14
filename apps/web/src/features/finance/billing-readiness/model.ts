import { plural, t } from '@lingui/core/macro'
import type { RowSelectionState } from '@tanstack/react-table'
import type { FinanceEligibleJob } from '@calibra-facil/contracts'
import type { BillingReadinessItem } from '@calibra-facil/shared'

const BILLING_TABS = ['ordens', 'calibracoes'] as const
export type BillingTab = (typeof BILLING_TABS)[number]

export type BillingReadinessSearch = {
  tab?: BillingTab
  status?: string
}

function isBillingTab(value: unknown): value is BillingTab {
  return BILLING_TABS.some((tab) => tab === value)
}

export function parseBillingReadinessSearch(
  input: Record<string, unknown>,
): BillingReadinessSearch {
  return {
    tab:
      isBillingTab(input.tab) && input.tab !== 'ordens' ? input.tab : undefined,
    status:
      typeof input.status === 'string' && input.status.length > 0
        ? input.status
        : undefined,
  }
}

export const READINESS_QUEUE_LIMIT = 200
export const ELIGIBLE_JOBS_LIMIT = 100

function billingGroupKey(
  job: Pick<FinanceEligibleJob, 'customerId' | 'unitId' | 'currency'>,
): string {
  return `${job.customerId}:${job.unitId}:${job.currency}`
}

export function mixedSelectionReason(): string {
  return t`Uma cobrança consolidada reúne calibrações de um só cliente, unidade e moeda: selecione um cliente por vez.`
}

function selectedJobsOf(
  jobs: ReadonlyArray<FinanceEligibleJob>,
  selection: RowSelectionState,
): FinanceEligibleJob[] {
  return jobs.filter((job) => selection[String(job.id)] === true)
}

export function selectionAnchor(
  jobs: ReadonlyArray<FinanceEligibleJob>,
  selection: RowSelectionState,
): string | null {
  const [first] = selectedJobsOf(jobs, selection)
  return first ? billingGroupKey(first) : null
}

export function canSelectJob(
  job: FinanceEligibleJob,
  anchor: string | null,
): boolean {
  return anchor === null || billingGroupKey(job) === anchor
}

export function constrainSelection(
  jobs: ReadonlyArray<FinanceEligibleJob>,
  previous: RowSelectionState,
  next: RowSelectionState,
): { selection: RowSelectionState; refused: boolean } {
  const chosen = selectedJobsOf(jobs, next)
  const groups = new Set(chosen.map(billingGroupKey))
  if (groups.size <= 1) {
    return { selection: idsOf(chosen), refused: false }
  }
  const anchor = selectionAnchor(jobs, previous)
  if (anchor === null) return { selection: {}, refused: true }
  return {
    selection: idsOf(chosen.filter((job) => billingGroupKey(job) === anchor)),
    refused: true,
  }
}

function idsOf(jobs: ReadonlyArray<FinanceEligibleJob>): RowSelectionState {
  return Object.fromEntries(jobs.map((job) => [String(job.id), true]))
}

export type CreateDocumentBody = {
  mode: 'single' | 'consolidated'
  jobIds: number[]
}

export function buildCreateDocumentBody(
  jobs: ReadonlyArray<Pick<FinanceEligibleJob, 'id'>>,
): CreateDocumentBody {
  return {
    mode: jobs.length > 1 ? 'consolidated' : 'single',
    jobIds: jobs.map((job) => job.id),
  }
}

export type MoneyTotal = { currency: string; cents: number }

export function totalsByCurrency(
  rows: ReadonlyArray<{ currency: string; cents: number }>,
): MoneyTotal[] {
  const totals = new Map<string, number>()
  for (const row of rows) {
    totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.cents)
  }
  return [...totals].map(([currency, cents]) => ({ currency, cents }))
}

function isPartialLoad(rowCount: number, limit: number): boolean {
  return rowCount >= limit
}

export type OrdersReadout = {
  waiting: number
  ready: { count: number; totals: MoneyTotal[] }
  blocked: { count: number; totals: MoneyTotal[] }
  partial: boolean
}

export function ordersReadout(
  items: ReadonlyArray<BillingReadinessItem>,
): OrdersReadout {
  const by = (status: BillingReadinessItem['readinessStatus']) => {
    const rows = items.filter((item) => item.readinessStatus === status)
    return {
      count: rows.length,
      totals: totalsByCurrency(
        rows.map((row) => ({ currency: row.currency, cents: row.amountCents })),
      ),
    }
  }
  const ready = by('READY')
  const blocked = by('BLOCKED')
  return {
    waiting: ready.count + blocked.count,
    ready,
    blocked,
    partial: isPartialLoad(items.length, READINESS_QUEUE_LIMIT),
  }
}

export type JobsReadout = {
  count: number
  totals: MoneyTotal[]
  partial: boolean
}

export function jobsReadout(
  jobs: ReadonlyArray<FinanceEligibleJob>,
): JobsReadout {
  return {
    count: jobs.length,
    totals: totalsByCurrency(
      jobs.map((job) => ({ currency: job.currency, cents: job.priceCents })),
    ),
    partial: isPartialLoad(jobs.length, ELIGIBLE_JOBS_LIMIT),
  }
}

export function orderCalibrationsLabel(
  refs: readonly { status: string }[],
): string | null {
  const count = refs.filter(
    (ref) => ref.status.toUpperCase() !== 'CANCELED',
  ).length
  if (count === 0) return null
  return plural(count, {
    0: '0 calibrações',
    one: '# calibração',
    other: '# calibrações',
  })
}
