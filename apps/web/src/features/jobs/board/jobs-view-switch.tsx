import { useId } from 'react'

import { SegmentedControl } from '@calibra-facil/ui/segmented-control'

import type { JobsView } from './board-search'

const OPTIONS = [
  { value: 'list', label: 'Lista' },
  { value: 'board', label: 'Quadro' },
] as const satisfies ReadonlyArray<{ value: JobsView; label: string }>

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
  return (
    <>
      <span id={labelId} className="sr-only">
        Exibir calibrações como
      </span>
      <SegmentedControl
        name="jobs-view"
        size="sm"
        value={value}
        onValueChange={onValueChange}
        options={OPTIONS}
        aria-labelledby={labelId}
        className="shrink-0 [&_[data-slot=segmented-control-item]]:min-w-0"
      />
    </>
  )
}
