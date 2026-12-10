import { HugeiconsIcon } from '@hugeicons/react'

import { cn } from '@calibra-facil/ui/utils'
import { assetFamilyIcon } from '@/shared/asset-family-icon'

/** The instrument family's metrology icon on a small neutral tile. */
export function AssetFamilyTile({
  slug,
  name,
  className,
}: {
  /** The asset type slug (preferred) or name; unknown families fall back to a generic instrument. */
  slug: string | null | undefined
  name?: string | null
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground',
        className,
      )}
    >
      <HugeiconsIcon
        icon={assetFamilyIcon(slug ?? name)}
        className="size-4.5"
      />
    </span>
  )
}
