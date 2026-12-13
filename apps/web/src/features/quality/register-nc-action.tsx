import { t } from '@lingui/core/macro'
import type { useNavigate } from '@tanstack/react-router'

import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { NonconformityIcon } from '@calibra-facil/ui/metrology-icons'

import type { PeekCan } from '@/components/list/peek-access'
import type { NewNcSearch } from '@/features/quality/nc-new-search'

/**
 * "Registrar NC" from the record the problem was found on (spec §3.7). It
 * opens the existing NC form pre-filled from the source; creating the NC is
 * the same `create` command as from the register. A plain function (not a
 * hook), so a record page adds it with one line wherever it builds its `⋯`
 * actions, after its early returns, with the `navigate` and `can` it has:
 *
 * - Job: `secondary.push(registerNcAction({ kind: 'job', id: job.id, code: job.jobId }, { navigate, can }))`
 * - Standard: `registerNcAction({ kind: 'standard', id: standard.id }, { navigate, can }),`
 * - Service order: `registerNcAction({ kind: 'service_order', id: order.id, code: order.serviceOrderNumber }, { navigate, can })`
 * - Instrument: `registerNcAction({ kind: 'asset', id: asset.id, code: asset.tag }, { navigate, can })`
 *
 * The NC row links only a calibration (`jobId`); a standard, an instrument or
 * a service order is named in the pre-filled description (an NC link to any
 * of them is [API]).
 */
export type RegisterNcSource =
  | { kind: 'job'; id: number; code?: string }
  | { kind: 'standard'; id: number }
  | { kind: 'service_order'; id: number; code?: string }
  | { kind: 'asset'; id: number; code?: string }

/** The NC form's search params for a source. */
export function registerNcSearch(source: RegisterNcSource): NewNcSearch {
  switch (source.kind) {
    case 'job':
      return {
        jobId: source.id,
        ...(source.code ? { jobCode: source.code } : {}),
      }
    case 'standard':
      return { standardId: source.id, type: 'equipment' }
    case 'service_order':
      return {
        serviceOrderId: source.id,
        ...(source.code ? { serviceOrderCode: source.code } : {}),
      }
    case 'asset':
      return {
        assetId: source.id,
        ...(source.code ? { assetCode: source.code } : {}),
        type: 'equipment',
      }
  }
}

/**
 * The `⋯` panel item, under "Qualidade". A role without
 * `non_conformance: create` sees it disabled, with the reason.
 */
export function registerNcAction(
  source: RegisterNcSource,
  { navigate, can }: { navigate: ReturnType<typeof useNavigate>; can: PeekCan },
): ActionPanelAction {
  return {
    id: 'register-nc',
    label: t`Registrar NC`,
    section: t`Qualidade`,
    icon: <NonconformityIcon />,
    keywords: [t`não conformidade`, 'nc', t`qualidade`],
    onSelect: () =>
      void navigate({
        to: '/dashboard/nc/new',
        search: registerNcSearch(source),
      }),
    ...(can({ non_conformance: ['create'] })
      ? {}
      : {
          disabledReason: t`Seu papel não permite registrar não conformidades.`,
        }),
  }
}
