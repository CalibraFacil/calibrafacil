import { useId, useState } from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { ChevronDownIcon } from 'lucide-react'

import { Card } from '@calibra-facil/ui/card'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { cn } from '@calibra-facil/ui/utils'
import { formatLocale } from '@calibra-facil/shared/format'

import {
  splitChain,
  type ChainLink,
  type ChainNode,
  type ChainNodeState,
} from '@/features/quality/chain-model'

const STATE_SPOKEN: Record<ChainNodeState, MessageDescriptor> = {
  done: msg`concluída`,
  current: msg`em andamento`,
  pending: msg`pendente`,
  none: msg`não se aplica`,
}

const LINK_CLASS =
  'rounded-sm text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'

function NodeTitle({
  node,
  onOpenTab,
}: {
  node: ChainNode
  onOpenTab?: (tab: string) => void
}) {
  const className = cn(
    'min-w-0 truncate font-medium text-sm',
    node.mono && 'font-mono tabular-nums',
  )
  const link: ChainLink | undefined = node.link
  if (!link) {
    return (
      <span
        className={cn(
          className,
          (node.state === 'none' || node.state === 'pending') &&
            'font-normal text-muted-foreground',
        )}
      >
        {node.title}
      </span>
    )
  }
  switch (link.kind) {
    case 'job':
      return (
        <Link
          to="/dashboard/jobs/$id"
          params={{ id: link.id }}
          className={cn(className, LINK_CLASS)}
        >
          {node.title}
        </Link>
      )
    case 'standard':
      return (
        <Link
          to="/dashboard/standards/$id"
          params={{ id: link.id }}
          className={cn(className, LINK_CLASS)}
        >
          {node.title}
        </Link>
      )
    case 'nc':
      return (
        <Link
          to="/dashboard/nc/$id"
          params={{ id: link.id }}
          className={cn(className, LINK_CLASS)}
        >
          {node.title}
        </Link>
      )
    case 'capa':
      return (
        <Link
          to="/dashboard/capa/$id"
          params={{ id: link.id }}
          className={cn(className, LINK_CLASS)}
        >
          {node.title}
        </Link>
      )
    case 'tab':
      return onOpenTab ? (
        <button
          type="button"
          onClick={() => onOpenTab(link.tab)}
          className={cn(className, LINK_CLASS, 'text-start')}
        >
          {node.title}
        </button>
      ) : (
        <span className={className}>{node.title}</span>
      )
  }
}

export function QualityChain({
  nodes,
  onOpenTab,
}: {
  nodes: ReadonlyArray<ChainNode>
  onOpenTab?: (tab: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const titleId = useId()
  const { rows, absent } = splitChain(nodes)
  if (rows.length === 0 && absent.length === 0) return null
  const collapsible = rows.length >= 3
  const summary = rows.map((node) => node.title).join(' → ')
  const absentLine =
    absent.length > 0
      ? `${absent.join(' · ').replace(/^./, (letter) => letter.toLocaleUpperCase(formatLocale()))}.`
      : null
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-3"
      data-slot="quality-chain"
    >
      <h2
        id={titleId}
        className="font-semibold text-[0.9375rem] text-foreground leading-6"
      >
        {t`Cadeia da qualidade`}
      </h2>
      {collapsible ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((open) => !open)}
          className="flex w-full min-w-0 items-center gap-2 rounded-lg border bg-card px-4 py-3 text-start outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
        >
          <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground text-xs tabular-nums">
            {expanded ? t`Ocultar etapas` : summary}
          </span>
          <ChevronDownIcon
            aria-hidden
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              expanded && 'rotate-180',
            )}
          />
        </button>
      ) : null}
      {rows.length > 0 ? (
        <Card
          render={
            <ol id={listId} aria-label={t`Etapas da cadeia da qualidade`} />
          }
          className={cn(
            'divide-y px-5 py-0.5',
            collapsible && !expanded && 'max-lg:hidden',
          )}
        >
          {rows.map((node) => (
            <li
              key={node.id}
              data-state={node.state}
              className="grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-x-3 py-3 text-sm"
            >
              <span className="pt-px text-muted-foreground text-xs leading-5">
                {node.step}
                <span className="sr-only">
                  , {i18n._(STATE_SPOKEN[node.state])}
                </span>
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <NodeTitle node={node} onOpenTab={onOpenTab} />
                  {node.status ? (
                    <StatusBadge tone={node.status.tone} className="w-fit">
                      {node.status.label}
                    </StatusBadge>
                  ) : null}
                </div>
                {node.detail ? (
                  <span className="text-pretty text-muted-foreground text-xs">
                    {node.detail}
                  </span>
                ) : null}
              </div>
            </li>
          ))}
        </Card>
      ) : null}
      {absentLine ? (
        <p
          className="text-pretty text-muted-foreground text-sm"
          data-slot="quality-chain-absent"
        >
          {absentLine}
        </p>
      ) : null}
    </section>
  )
}
