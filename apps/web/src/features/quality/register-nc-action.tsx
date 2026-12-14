import { t } from '@lingui/core/macro'
import type { useNavigate } from '@tanstack/react-router'

import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { NonconformityIcon } from '@calibra-facil/ui/metrology-icons'

import type { PeekCan } from '@/components/list/peek-access'
import type { NewNcSearch } from '@/features/quality/nc-new-search'

export type RegisterNcSource =
  | { kind: 'job'; id: number; code?: string }
  | { kind: 'standard'; id: number }
  | { kind: 'service_order'; id: number; code?: string }
  | { kind: 'asset'; id: number; code?: string }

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
