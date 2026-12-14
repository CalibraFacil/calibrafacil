import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import type { JobExecutionWarning } from '@calibra-facil/contracts'

const REASON_LABELS = {
  standard_expired: msg`certificado vencido`,
  standard_inactive: msg`padrão inativo`,
  standard_deleted: msg`padrão excluído`,
} satisfies Record<JobExecutionWarning['reason'], MessageDescriptor>

export type StandardWarningItem = {
  standardId: number
  name: string
  message: string
}

export function standardWarningItems(
  warnings: readonly JobExecutionWarning[] | undefined,
  selectedStandardIds: readonly number[],
): StandardWarningItem[] {
  const selected = new Set(selectedStandardIds)
  const items: StandardWarningItem[] = []
  for (const warning of warnings ?? []) {
    warning.standardIds.forEach((standardId, index) => {
      if (!selected.has(standardId)) return
      const name = warning.standardNames[index] ?? `#${standardId}`
      const reason = i18n._(REASON_LABELS[warning.reason])
      items.push({
        standardId,
        name,
        message: t`Padrão ${name} não está mais válido (${reason}); a submissão será bloqueada até substituí-lo.`,
      })
    })
  }
  return items
}
