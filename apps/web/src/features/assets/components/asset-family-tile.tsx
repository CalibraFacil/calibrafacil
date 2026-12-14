import { cn } from '@calibra-facil/ui/utils'
import { ASSET_FAMILY_ICONS, assetFamily } from '@/shared/asset-family-icon'

export function AssetFamilyTile({
  slug,
  name,
  className,
}: {
  slug: string | null | undefined
  name?: string | null
  className?: string
}) {
  const FamilyIcon = ASSET_FAMILY_ICONS[assetFamily(slug ?? name)]
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground',
        className,
      )}
    >
      <FamilyIcon className="size-4.5" />
    </span>
  )
}
