import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'

import {
  PageHeader,
  type PageAction,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { formatInstant } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export type ListFact = {
  id: string
  label: ReactNode
  tone?: SignalTone
  onSelect?: () => void
}

export type ListHeaderProps = {
  title: ReactNode
  media?: ReactNode
  facts?: ReadonlyArray<ListFact>
  updatedAt?: number
  description?: ReactNode
  primaryAction?: ReactNode
  secondaryActions?: ReadonlyArray<PageAction>
}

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
