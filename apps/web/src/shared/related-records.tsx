import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { cloneElement, type ReactElement, type ReactNode } from 'react'
import { ChevronRightIcon, type LucideIcon } from 'lucide-react'

import {
  CalibrationIcon,
  CalibrationRequestIcon,
  OnSiteVisitIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { DetailsSection } from '@calibra-facil/ui/details-list'
import { cn } from '@calibra-facil/ui/utils'

import { IconTile } from './icon-tile'

/**
 * The stages of the intake flow, each with its metrology icon:
 * request → service order → on-site visit → calibration.
 */
export type RecordKind = 'request' | 'service-order' | 'visit' | 'calibration'

const RECORD_KIND: Record<
  RecordKind,
  { label: MessageDescriptor; icon: LucideIcon }
> = {
  request: { label: msg`Solicitação`, icon: CalibrationRequestIcon },
  'service-order': { label: msg`Ordem de serviço`, icon: ServiceOrderIcon },
  visit: { label: msg`Visita`, icon: OnSiteVisitIcon },
  calibration: { label: msg`Calibração`, icon: CalibrationIcon },
}

/** The stage's icon on a tile: the `media` of a page header, 40px. */
export function RecordIconTile({ kind }: { kind: RecordKind }) {
  return <IconTile icon={RECORD_KIND[kind].icon} />
}

export type RelatedRecord = {
  key: string
  kind: RecordKind
  /** The record's identifier or name: "CAL-2026-0132", "Solicitação #5". */
  title: string
  /** One muted line under the title. */
  subtitle?: ReactNode
  /** A status badge on the right. */
  status?: ReactNode
  /** The router `<Link />` that opens the record. */
  render: ReactElement<{ className?: string; children?: ReactNode }>
  /** Identifiers read better in Geist Mono. */
  mono?: boolean
}

/**
 * "Registros relacionados": the records this one came from or led to, as one
 * list of link rows with their stage icon. Keeps the request → order → visit →
 * calibration flow navigable from every page of it.
 */
export function RelatedRecords({
  records,
  title,
  className,
}: {
  records: ReadonlyArray<RelatedRecord>
  title?: string
  className?: string
}) {
  if (records.length === 0) return null
  return (
    <DetailsSection
      title={title ?? t`Registros relacionados`}
      className={className}
    >
      <ul className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card text-sm shadow-xs/5 not-dark:bg-clip-padding">
        {records.map((record) => {
          const kind = RECORD_KIND[record.kind]
          return (
            <li key={record.key}>
              <RecordLink record={record}>
                <span
                  aria-hidden
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-primary"
                >
                  <kind.icon className="size-4.5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-muted-foreground text-xs">
                    {i18n._(kind.label)}
                  </span>
                  <span
                    className={cn(
                      'truncate font-medium',
                      record.mono && 'font-mono text-[0.8125rem]',
                    )}
                  >
                    {record.title}
                  </span>
                  {record.subtitle ? (
                    <span className="truncate text-muted-foreground text-xs">
                      {record.subtitle}
                    </span>
                  ) : null}
                </span>
                {record.status}
                <ChevronRightIcon
                  aria-hidden
                  className="size-4 shrink-0 text-muted-foreground"
                />
              </RecordLink>
            </li>
          )
        })}
      </ul>
    </DetailsSection>
  )
}

function RecordLink({
  record,
  children,
}: {
  record: RelatedRecord
  children: ReactNode
}) {
  // `render` is the caller's router <Link />; cloning it keeps this component
  // free of router types.
  return cloneElement(record.render, {
    className: cn(
      'flex items-center gap-3 px-3 py-2.5 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
    ),
    children,
  })
}
