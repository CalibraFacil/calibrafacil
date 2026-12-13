import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'

import {
  PageHeader,
  type PageAction,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { formatInstant } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

/**
 * One fact of the line under a list title ("3 atrasadas"). With `onSelect` it
 * is a button that narrows the list to exactly the rows it counts.
 */
export type ListFact = {
  id: string
  label: ReactNode
  tone?: SignalTone
  onSelect?: () => void
}

export type ListHeaderProps = {
  title: ReactNode
  /** Leading icon tile (the register's record icon). */
  media?: ReactNode
  /** The facts line: counts with tone, in order of urgency. */
  facts?: ReadonlyArray<ListFact>
  /** When the list was last read (`dataUpdatedAt`): ends the facts line. */
  updatedAt?: number
  /** One sentence, shown only while there are no facts to state. */
  description?: ReactNode
  /** The page's one primary action (an ink `Button`, usually "Novo …"). */
  primaryAction?: ReactNode
  /** Every other page action, kept in the "Mais ações" menu. */
  secondaryActions?: ReadonlyArray<PageAction>
}

/**
 * The page-header grammar of every list (spec §2.1): title · one line of
 * facts with a freshness stamp · the primary action at the right, the
 * secondary actions in a menu beside it. The view controls (saved-view tabs,
 * search, filters, chips) follow in the list frame.
 */
export function ListHeader({
  title,
  media,
  facts = [],
  updatedAt,
  description,
  primaryAction,
  secondaryActions,
}: ListHeaderProps) {
  const meta: PageMetaItem[] = facts.map((fact) => ({
    id: fact.id,
    tone: fact.tone,
    label: fact.onSelect ? (
      <FactButton onClick={fact.onSelect}>{fact.label}</FactButton>
    ) : (
      fact.label
    ),
  }))
  if (meta.length > 0 && updatedAt) {
    const updatedTime = formatInstant(updatedAt, 'time')
    meta.push({
      id: 'updated-at',
      label: (
        <span className="font-normal text-muted-foreground">
          {t`atualizado às ${updatedTime}`}
        </span>
      ),
    })
  }

  return (
    <PageHeader
      title={title}
      media={media}
      description={meta.length > 0 ? undefined : description}
      meta={meta.length > 0 ? meta : undefined}
      menuActions={secondaryActions}
      primaryAction={primaryAction}
    />
  )
}

/** A header fact that narrows the list to what it counts. */
function FactButton({
  onClick,
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-sm underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </button>
  )
}
