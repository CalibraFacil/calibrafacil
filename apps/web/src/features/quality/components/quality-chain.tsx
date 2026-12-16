import { useId, useState, type ReactNode } from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import {
  ChevronDownIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotIcon,
  CircleIcon,
  CirclePlusIcon,
} from 'lucide-react'

import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { formatLocale } from '@calibra-facil/shared/format'

import {
  splitChain,
  type ChainLink,
  type ChainNode,
  type ChainNodeState,
} from '@/features/quality/chain-model'
import { Middot } from '@calibra-facil/ui/spoken-separator'

const STATE_SPOKEN: Record<ChainNodeState, MessageDescriptor> = {
  done: msg`concluída`,
  current: msg`em andamento`,
  pending: msg`pendente`,
  none: msg`não se aplica`,
}

const NO_EXTRA: ReadonlyArray<ChainExtraRow> = []
const NO_HIDDEN: ReadonlyArray<ChainNode['id']> = []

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
    'min-w-0 text-foreground text-sm',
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

export type ChainExtraRow = {
  key: string
  step: string
  title: ReactNode
  meta?: string
  trailing?: ReactNode
}

const STATE_ICON: Record<ChainNodeState, ReactNode> = {
  done: <CircleCheckIcon />,
  current: <CircleDotIcon />,
  pending: <CircleDashedIcon />,
  none: <CircleIcon />,
}

function ChainRow({
  step,
  icon,
  iconClassName,
  children,
  detail,
  trailing,
  state,
}: {
  step: string
  icon: ReactNode
  iconClassName?: string
  children: ReactNode
  detail?: ReactNode
  trailing?: ReactNode
  state?: ChainNodeState
}) {
  return (
    <li
      data-state={state}
      className="grid min-h-10 min-w-0 grid-cols-[5.5rem_1rem_minmax(0,1fr)_auto] items-start gap-x-3 py-2 text-sm"
      data-slot="relation-row"
    >
      <span className="pt-px text-muted-foreground text-xs leading-5">
        {step}
        {state ? (
          <span className="sr-only">, {i18n._(STATE_SPOKEN[state])}</span>
        ) : null}
      </span>
      <span
        aria-hidden
        className={cn(
          'mt-0.5 flex size-4 shrink-0 text-muted-foreground [&_svg]:size-4',
          iconClassName,
        )}
      >
        {icon}
      </span>
      <span className="min-w-0 text-pretty break-words">
        {children}
        {detail ? (
          <span className="text-muted-foreground">
            <Middot spaced />
            {detail}
          </span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0">{trailing}</span> : <span />}
    </li>
  )
}

export function QualityChain({
  nodes,
  onOpenTab,
  extra = NO_EXTRA,
  hideAbsent = NO_HIDDEN,
}: {
  nodes: ReadonlyArray<ChainNode>
  onOpenTab?: (tab: string) => void
  extra?: ReadonlyArray<ChainExtraRow>
  hideAbsent?: ReadonlyArray<ChainNode['id']>
}) {
  const [expanded, setExpanded] = useState(false)
  const listId = useId()
  const titleId = useId()
  const visible = nodes.filter(
    (node) => !(node.absent !== undefined && hideAbsent.includes(node.id)),
  )
  const { rows, absent } = splitChain(visible)
  if (rows.length === 0 && absent.length === 0 && extra.length === 0) {
    return null
  }
  const collapsible = rows.length + extra.length >= 3
  const summary = rows.map((node) => node.title).join(' → ')
  const absentLine =
    absent.length > 0
      ? `${absent.join(' · ').replace(/^./, (letter) => letter.toLocaleUpperCase(formatLocale()))}.`
      : null
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-1.5"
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
      {rows.length > 0 || extra.length > 0 ? (
        <ol
          id={listId}
          aria-label={t`Etapas da cadeia da qualidade`}
          className={cn(
            'flex min-w-0 flex-col',
            collapsible && !expanded && 'max-lg:hidden',
          )}
        >
          {rows.map((node) => (
            <ChainRow
              key={node.id}
              step={node.step}
              state={node.state}
              icon={STATE_ICON[node.state]}
              iconClassName={
                node.status && node.status.tone !== 'neutral'
                  ? STATUS_TONE[node.status.tone].icon
                  : undefined
              }
              detail={node.detail}
              trailing={
                node.status ? (
                  <StatusBadge tone={node.status.tone} className="w-fit">
                    {node.status.label}
                  </StatusBadge>
                ) : null
              }
            >
              <NodeTitle node={node} onOpenTab={onOpenTab} />
            </ChainRow>
          ))}
          {extra.map((row) => (
            <ChainRow
              key={row.key}
              step={row.step}
              icon={<CirclePlusIcon />}
              detail={row.meta}
              trailing={row.trailing}
            >
              {row.title}
            </ChainRow>
          ))}
        </ol>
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
