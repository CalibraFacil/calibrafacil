import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import type { NonConformanceListItem } from '@calibra-facil/contracts'

import { formatLocale } from '@calibra-facil/shared/format'

import type { NavView } from '@/app/router/route-meta'
import { labelOf, NC_TYPE_LABELS } from '@/features/quality/labels'

export const QUALITY_OVERVIEW_VIEW_IDS = [
  'q-nc-disposition',
  'q-capa-overdue',
  'q-capa-verification',
  'q-pt-plan',
  'lab-competences',
] as const

const FIGURE_LABELS: Partial<Record<string, MessageDescriptor>> = {
  'q-pt-plan': msg`Plano de EP atrasado`,
}

export type QualityFigure = NavView & { figureLabel: string }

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

export const SPC_SIGNAL_FIGURES = [
  { status: 'out_of_control', label: msg`fora de controle` },
  { status: 'trending', label: msg`em tendência` },
] as const

export type SpcSignalStatus = (typeof SPC_SIGNAL_FIGURES)[number]['status']

export function spcSignalHref(status: SpcSignalStatus): string {
  return `/dashboard/spc?status=${status}`
}

export function figureTone(
  urgency: NavView['urgency'],
  value: number | undefined,
): 'critical' | 'warning' | 'neutral' {
  if (!value || value <= 0 || !urgency) return 'neutral'
  return urgency
}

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

export function chainOriginLabel(
  row: Pick<NonConformanceListItem, 'jobId' | 'type'>,
): string {
  const type = labelOf(NC_TYPE_LABELS, row.type) ?? row.type
  const typeLower = type.toLocaleLowerCase(formatLocale())
  return row.jobId ? t`Calibração · ${typeLower}` : type
}
