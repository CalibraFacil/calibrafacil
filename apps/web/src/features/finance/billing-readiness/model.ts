import type { RowSelectionState } from '@tanstack/react-table'
import type { FinanceEligibleJob } from '@calibra-facil/contracts'
import type { BillingReadinessItem } from '@calibra-facil/shared'

/**
 * The pure rules of "Pronto para faturar" (spec §3.6): the tabs in the URL,
 * the one-customer selection rule of a consolidated document, the payload it
 * sends, and the header readout that never claims more than the rows it sums.
 */

const BILLING_TABS = ['ordens', 'calibracoes'] as const
export type BillingTab = (typeof BILLING_TABS)[number]

export type BillingReadinessSearch = {
  tab?: BillingTab
  status?: string
}

function isBillingTab(value: unknown): value is BillingTab {
  return BILLING_TABS.some((tab) => tab === value)
}

/** The route's search: an unknown tab reads as the default one (OS). */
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

/** The API reads the 200 most recently updated orders (`MAX_QUEUE_ROWS`). */
export const READINESS_QUEUE_LIMIT = 200
/** The most the eligible-jobs endpoint returns for one request. */
export const ELIGIBLE_JOBS_LIMIT = 100

// — Selection: one consolidated document per customer —

/**
 * What a consolidated document must share: the API refuses jobs of more than
 * one customer, unit or currency (`billing_jobs_not_consolidatable`).
 */
function billingGroupKey(
  job: Pick<FinanceEligibleJob, 'customerId' | 'unitId' | 'currency'>,
): string {
  return `${job.customerId}:${job.unitId}:${job.currency}`
}

export const MIXED_SELECTION_REASON =
  'Uma cobrança consolidada reúne calibrações de um só cliente, unidade e moeda: selecione um cliente por vez.'

/** The ids that are selected and still on the list, in list order. */
function selectedJobsOf(
  jobs: ReadonlyArray<FinanceEligibleJob>,
  selection: RowSelectionState,
): FinanceEligibleJob[] {
  return jobs.filter((job) => selection[String(job.id)] === true)
}

/** The group every selected job belongs to, or `null` with nothing selected. */
export function selectionAnchor(
  jobs: ReadonlyArray<FinanceEligibleJob>,
  selection: RowSelectionState,
): string | null {
  const [first] = selectedJobsOf(jobs, selection)
  return first ? billingGroupKey(first) : null
}

/** A row can join the selection when it is of the selection's own group. */
export function canSelectJob(
  job: FinanceEligibleJob,
  anchor: string | null,
): boolean {
  return anchor === null || billingGroupKey(job) === anchor
}

/**
 * Applies a selection change under the one-group rule. A change that would
 * mix groups keeps the rows of the current group (or, with nothing selected
 * yet, changes nothing) and says it was refused, so the page can show why.
 */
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

// — The request —

export type CreateDocumentBody = {
  mode: 'single' | 'consolidated'
  jobIds: number[]
}

/**
 * One job is a single document; several (one customer, checked above) are
 * one consolidated document. The API's defaults set the due date from the
 * payment terms and no discount.
 */
export function buildCreateDocumentBody(
  jobs: ReadonlyArray<Pick<FinanceEligibleJob, 'id'>>,
): CreateDocumentBody {
  return {
    mode: jobs.length > 1 ? 'consolidated' : 'single',
    jobIds: jobs.map((job) => job.id),
  }
}

// — The readout —

export type MoneyTotal = { currency: string; cents: number }

/** Sums by currency (a sum across currencies would be a wrong number). */
export function totalsByCurrency(
  rows: ReadonlyArray<{ currency: string; cents: number }>,
): MoneyTotal[] {
  const totals = new Map<string, number>()
  for (const row of rows) {
    totals.set(row.currency, (totals.get(row.currency) ?? 0) + row.cents)
  }
  return [...totals].map(([currency, cents]) => ({ currency, cents }))
}

/**
 * A list read up to its API limit may hold only the most recent rows: its
 * totals then speak of "this page" only.
 */
function isPartialLoad(rowCount: number, limit: number): boolean {
  return rowCount >= limit
}

export type OrdersReadout = {
  /** Orders waiting to be billed: ready plus blocked (the tab's count). */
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

/**
 * The eligible-jobs list is the standalone work only: the API leaves out the
 * calibrations of a service order (billed through the order) and the ones
 * already billed, then returns the `ELIGIBLE_JOBS_LIMIT` most recently
 * approved of the rest. A list that reached the limit may hide older
 * unbilled work, so its totals then speak of those recent approvals.
 */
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

/**
 * How many calibrations an order's document charges, for its row: the
 * calibrations opened from the order or linked to it (the API's
 * `certificateRefs`), canceled ones left out. Null when there are none.
 */
export function orderCalibrationsLabel(
  refs: readonly { status: string }[],
): string | null {
  const count = refs.filter(
    (ref) => ref.status.toUpperCase() !== 'CANCELED',
  ).length
  if (count === 0) return null
  return `${count} ${plural(count, 'calibração', 'calibrações')}`
}

export function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}
