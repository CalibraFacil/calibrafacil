import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import type { NonConformanceListItem } from '@calibra-facil/contracts'

import { formatLocale } from '@calibra-facil/shared/format'

import type { NavView } from '@/app/router/route-meta'
import { labelOf, NC_TYPE_LABELS } from '@/features/quality/labels'

/**
 * The Qualidade home (`/dashboard/quality`, spec §2.3 and §3.7): the module's
 * queues with their counts, then the open chains. The queue figures ARE the
 * views of the views panel (same ids, links and count sources), so each number
 * is the rail's number and the total of the rows its link opens; the registry
 * parity test (`nav-count-parity.test.ts`) checks every one of them.
 */

/** The panel views the overview shows, in order (Qualidade + Laboratório). */
export const QUALITY_OVERVIEW_VIEW_IDS = [
  'q-nc-disposition',
  'q-capa-overdue',
  'q-capa-verification',
  'q-pt-plan',
  'lab-competences',
] as const

/** A clearer figure label where the panel's row is terse. */
const FIGURE_LABELS: Partial<Record<string, MessageDescriptor>> = {
  'q-pt-plan': msg`Plano de EP atrasado`,
}

export type QualityFigure = NavView & { figureLabel: string }

/**
 * The overview's figures among the views this user can see (the panel's own
 * role filter), in overview order. A view the role does not see (e.g. the
 * competence queue for a technician) is left out, as in the panel.
 */
export function qualityOverviewFigures(
  visibleViews: readonly NavView[],
): QualityFigure[] {
  return QUALITY_OVERVIEW_VIEW_IDS.flatMap((id) => {
    const view = visibleViews.find((item) => item.id === id)
    if (!view) return []
    const figureLabel = FIGURE_LABELS[id]
    return [
      { ...view, figureLabel: figureLabel ? i18n._(figureLabel) : view.label },
    ]
  })
}

/**
 * The SPC signals, shown as one line under the queues ("Cartas de controle:
 * 1 fora de controle · 0 em tendência"). The panel has no SPC queue (its list
 * filters one status at a time), so each status is its own count: the list's
 * total under `status=<status>`, linking to the same filter.
 */
export const SPC_SIGNAL_FIGURES = [
  { status: 'out_of_control', label: msg`fora de controle` },
  { status: 'trending', label: msg`em tendência` },
] as const

export type SpcSignalStatus = (typeof SPC_SIGNAL_FIGURES)[number]['status']

/** The SPC list under the status a signal figure counts. */
export function spcSignalHref(status: SpcSignalStatus): string {
  return `/dashboard/spc?status=${status}`
}

/** Whether a figure's count calls for attention now (red only when late). */
export function figureTone(
  urgency: NavView['urgency'],
  value: number | undefined,
): 'critical' | 'warning' | 'neutral' {
  if (!value || value <= 0 || !urgency) return 'neutral'
  return urgency
}

/**
 * "Cadeias abertas": the NCs not resolved yet (open and under review), oldest
 * detection first, deduplicated (a row that moved between the two reads shows
 * once).
 */
export function openChainRows(
  ...pages: ReadonlyArray<ReadonlyArray<NonConformanceListItem> | undefined>
): NonConformanceListItem[] {
  const byId = new Map<number, NonConformanceListItem>()
  for (const page of pages) {
    for (const row of page ?? []) {
      if (row.status !== 'resolved' && !byId.has(row.id)) byId.set(row.id, row)
    }
  }
  return [...byId.values()].sort(
    (a, b) => Date.parse(a.detectedAt) - Date.parse(b.detectedAt),
  )
}

/**
 * Where an open chain began, as specific as the list row allows: the NC type,
 * and the calibration when it came from one. The list carries the job's id,
 * not its code ([API] `jobCode` on the NC list item).
 */
export function chainOriginLabel(
  row: Pick<NonConformanceListItem, 'jobId' | 'type'>,
): string {
  const type = labelOf(NC_TYPE_LABELS, row.type) ?? row.type
  const typeLower = type.toLocaleLowerCase(formatLocale())
  return row.jobId ? t`Calibração · ${typeLower}` : type
}
