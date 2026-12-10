import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'

/**
 * A 40px icon tile for the `media` slot of a `PageHeader`: the record kind's
 * icon in the brand colour on a card surface. The one tile of the app:
 * `RecordIconTile` (related-records.tsx) is this with an intake stage's icon.
 */
export function IconTile({ icon }: { icon: IconSvgElement }) {
  return (
    <span
      aria-hidden
      className="flex size-10 items-center justify-center rounded-xl border bg-card text-primary shadow-xs/5"
    >
      <HugeiconsIcon icon={icon} className="size-5" />
    </span>
  )
}
