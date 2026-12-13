import { useId } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { SegmentedControl } from '@calibra-facil/ui/segmented-control'

import type { JobsView } from './board-search'

/**
 * "Lista · Quadro": the same calibrations as rows or as the pipeline board
 * (spec §2.1 page-header grammar, §3.2). The caller keeps it in the URL
 * (`?view=board`).
 */
export function JobsViewSwitch({
  value,
  onValueChange,
}: {
  value: JobsView
  onValueChange: (value: JobsView) => void
}) {
  const labelId = useId()
  const options = [
    { value: 'list', label: t`Lista` },
    { value: 'board', label: t`Quadro` },
  ] as const satisfies ReadonlyArray<{ value: JobsView; label: string }>
  return (
    <>
      <span id={labelId} className="sr-only">
        <Trans>Exibir calibrações como</Trans>
      </span>
      <SegmentedControl
        name="jobs-view"
        size="sm"
        value={value}
        onValueChange={onValueChange}
        options={options}
        aria-labelledby={labelId}
        className="shrink-0 [&_[data-slot=segmented-control-item]]:min-w-0"
      />
    </>
  )
}
