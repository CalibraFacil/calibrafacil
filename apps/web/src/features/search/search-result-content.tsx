import { UserIcon, type LucideIcon } from 'lucide-react'
import {
  CalibrationCertificateIcon,
  CalibrationIcon,
  CalibrationMethodIcon,
  CalibrationRequestIcon,
  CorrectiveActionIcon,
  MeasuringInstrumentIcon,
  NonconformityIcon,
  ReferenceStandardIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { cn } from '@calibra-facil/ui/utils'

import { Highlight } from './highlight'
import { SEARCH_TYPE_META, type SearchHit, type SearchType } from './types'

const SEARCH_TYPE_ICONS: Record<SearchType, LucideIcon> = {
  job: CalibrationIcon,
  serviceOrder: ServiceOrderIcon,
  request: CalibrationRequestIcon,
  asset: MeasuringInstrumentIcon,
  customer: UserIcon,
  standard: ReferenceStandardIcon,
  method: CalibrationMethodIcon,
  certificate: CalibrationCertificateIcon,
  nonConformance: NonconformityIcon,
  capa: CorrectiveActionIcon,
}

/**
 * The inside of a result row, shared by the palette and the results page:
 * icon, title (the code in mono when the title is a code), one muted line,
 * and, outside a group that already names it, the type. With `query`, the
 * matched letters of the title, code and muted line are marked (spec K1).
 */
export function SearchResultContent({
  hit,
  showType = false,
  query,
}: {
  hit: SearchHit
  showType?: boolean
  /** The typed query, whose matches are highlighted. */
  query?: string
}) {
  const titleIsCode = hit.codes.includes(hit.title)
  const TypeIcon = SEARCH_TYPE_ICONS[hit.type]
  return (
    <>
      <TypeIcon aria-hidden="true" className="text-muted-foreground" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className={cn('truncate', titleIsCode && 'font-mono')}>
            <Highlight text={hit.title} query={query} />
          </span>
          {hit.code && hit.code !== hit.title ? (
            <span className="shrink-0 font-mono text-muted-foreground text-xs">
              <Highlight text={hit.code} query={query} />
            </span>
          ) : null}
        </span>
        {hit.subtitle ? (
          <span className="truncate text-muted-foreground text-xs">
            <Highlight text={hit.subtitle} query={query} />
          </span>
        ) : null}
      </span>
      {showType ? (
        <span className="shrink-0 text-muted-foreground text-xs">
          {SEARCH_TYPE_META[hit.type].singular}
        </span>
      ) : null}
    </>
  )
}
