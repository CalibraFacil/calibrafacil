import { t } from '@lingui/core/macro'

import { formatLocale } from '@calibra-facil/shared/format'
import { listCalibraApiPolicyEntries } from '@calibra-facil/client-runtime'
import type { PermissionCheck } from '@calibra-facil/auth/access'

import { SEARCH_FETCHERS, type SearchFetcher } from './sources'
import {
  SEARCH_TYPE_META,
  joinNames,
  searchTypeLabel,
  type SearchType,
} from './types'

type UnavailableReason = 'permission' | 'offline'

export type SearchScope = {
  fetchers: SearchFetcher[]
  types: SearchType[]
  unavailable: Array<{ type: SearchType; reason: UnavailableReason }>
}

const cloudOnlyLists: ReadonlySet<string> = new Set(
  listCalibraApiPolicyEntries()
    .filter((entry) => entry.method === 'list' && entry.policy === 'cloud-only')
    .map((entry) => entry.namespace),
)

export function resolveSearchScope({
  can,
  offline,
}: {
  can: (permission: PermissionCheck) => boolean
  offline: boolean
}): SearchScope {
  const fetchers: SearchFetcher[] = []
  const unavailable: SearchScope['unavailable'] = []
  for (const fetcher of SEARCH_FETCHERS) {
    const reason: UnavailableReason | null = !can(fetcher.permission)
      ? 'permission'
      : offline && cloudOnlyLists.has(fetcher.namespace)
        ? 'offline'
        : null
    if (reason === null) fetchers.push(fetcher)
    else {
      for (const type of fetcher.types) unavailable.push({ type, reason })
    }
  }
  const available = new Set(fetchers.flatMap((fetcher) => fetcher.types))
  return {
    fetchers,
    types: [...available].sort((a, b) => orderOf(a) - orderOf(b)),
    unavailable,
  }
}

function orderOf(type: SearchType): number {
  return Object.keys(SEARCH_TYPE_META).indexOf(type)
}

function listLabels(types: readonly SearchType[]): string {
  const labels = types.map((type) => {
    const label = searchTypeLabel(type)
    return label === label.toUpperCase()
      ? label
      : label.toLocaleLowerCase(formatLocale())
  })
  return joinNames(labels)
}

export function offlineSearchNotice(scope: SearchScope): string | null {
  const missing = scope.unavailable
    .filter((entry) => entry.reason === 'offline')
    .map((entry) => entry.type)
  if (missing.length === 0) return null
  const searched = scope.types.filter((type) => type !== 'certificate')
  const searchedLabels = listLabels(searched)
  const missingLabels = listLabels(missing)
  return t`Busca offline: ${searchedLabels} no dispositivo. Não pesquisáveis sem conexão: ${missingLabels}.`
}
