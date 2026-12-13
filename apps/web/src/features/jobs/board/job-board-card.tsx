import type { DragEvent, MouseEvent, ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { EllipsisIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { Avatar, AvatarFallback } from '@calibra-facil/ui/avatar'
import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'
import { cn } from '@calibra-facil/ui/utils'

import { jobRouteId } from '@/lib/route-identifiers'
import { ASSET_FAMILY_ICONS, assetFamily } from '@/shared/asset-family-icon'
import type { Job } from '@/features/jobs/types'

import {
  BOARD_COLUMNS,
  boardColumnFor,
  boardDueLabel,
  initialsOf,
  stageAge,
  type BoardColumnId,
  type CardCommand,
} from './board-model'

/** The drag payload type: a card's route id, nothing a drop elsewhere reads. */
export const BOARD_DRAG_TYPE = 'application/x-calibra-job'

/**
 * One calibration on the board: code, instrument (with its family icon),
 * customer, technician, time since the last change, due date, and at most one
 * button (the legal next command for this user), shown on hover or focus so a
 * lane at rest reads as facts, not a column of identical buttons. A click opens the peek; the
 * `⋯` menu opens the page or moves the card to another column by keyboard,
 * under the same rules as a drop.
 */
export function JobBoardCard({
  job,
  now,
  command,
  selected,
  dragging,
  retrying,
  onPeek,
  onDragStart,
  onDragEnd,
  onMove,
  onRetry,
}: {
  job: Job
  now: Date
  command: CardCommand | null
  selected: boolean
  dragging: boolean
  retrying: boolean
  onPeek: () => void
  onDragStart: () => void
  onDragEnd: () => void
  onMove: (to: BoardColumnId) => void
  onRetry: () => void
}) {
  const id = jobRouteId(job)
  const failed = job.status === 'RENDER_FAILED'
  const due = boardDueLabel(job)
  const age = stageAge(job.updatedAt, now)
  const current = boardColumnFor(job.status)
  const instrument = job.assetName || t`Instrumento sem nome`
  const FamilyIcon = ASSET_FAMILY_ICONS[assetFamily(job.assetName)]
  const technician = job.technicianName ?? null

  const startDrag = (event: DragEvent<HTMLDivElement>) => {
    event.dataTransfer.setData(BOARD_DRAG_TYPE, id)
    event.dataTransfer.setData('text/plain', job.jobId)
    event.dataTransfer.effectAllowed = 'move'
    onDragStart()
  }
  // A click anywhere on the card peeks, except on its own controls. React
  // bubbles clicks out of portals too: a click in the card's menu (rendered
  // in a portal) reaches this handler, so only targets inside the card count.
  const clickCard = (event: MouseEvent<HTMLDivElement>) => {
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return
    }
    if (event.target instanceof Element && event.target.closest('a,button')) {
      return
    }
    onPeek()
  }

  return (
    <Card
      size="sm"
      draggable
      onDragStart={startDrag}
      onDragEnd={onDragEnd}
      onClick={clickCard}
      data-job-card={id}
      data-selected={selected ? '' : undefined}
      aria-label={`${job.jobId}, ${instrument}`}
      className={cn(
        'group/card cursor-grab gap-2 px-3 py-2.5 transition-[opacity,box-shadow] active:cursor-grabbing',
        'data-selected:ring-2 data-selected:ring-ring/48',
        dragging && 'opacity-48',
      )}
      render={<article />}
    >
      {/* On a narrow column the due date wraps under the code, whole, rather
          than being cut. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
        <button
          type="button"
          onClick={onPeek}
          aria-haspopup="dialog"
          className="shrink-0 whitespace-nowrap rounded-sm font-mono text-[0.8125rem] tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {job.jobId}
        </button>
        {failed ? (
          <span
            className={cn(
              'ms-auto flex items-center gap-1 whitespace-nowrap font-medium text-xs',
              STATUS_TONE.critical.text,
            )}
          >
            <span
              aria-hidden
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                STATUS_TONE.critical.dot,
              )}
            />
            <Trans>Falha</Trans>
          </span>
        ) : due ? (
          <span
            title={due.title}
            className={cn(
              'ms-auto whitespace-nowrap text-xs tabular-nums',
              due.tone === 'neutral'
                ? 'text-muted-foreground'
                : cn('font-medium', STATUS_TONE[due.tone].text),
            )}
          >
            {due.label}
          </span>
        ) : null}
      </div>

      <p className="flex min-w-0 items-center gap-1.5 font-medium">
        <FamilyIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
        <span className="truncate">{instrument}</span>
      </p>

      <div className="flex min-w-0 items-center gap-2 text-muted-foreground text-xs">
        <span className="min-w-0 flex-1 truncate">
          {job.customerName || t`Cliente não informado`}
        </span>
        <TechnicianAvatar name={technician} />
      </div>

      <div className="flex min-h-7 items-center gap-1.5">
        {age ? (
          <span
            className="min-w-0 truncate text-muted-foreground text-xs"
            title={t`Última mudança ${age}`}
          >
            {age}
          </span>
        ) : null}
        <span className="ms-auto flex shrink-0 items-center gap-1">
          {command ? (
            // One visible action per lane at rest: the command shows on hover,
            // on keyboard focus inside the card and on a selected card, and
            // always on touch screens and phones. A failed render's retry is
            // the exception and stays visible.
            <span
              className={cn(
                'inline-flex',
                command.kind !== 'retry_render' &&
                  'opacity-0 transition-opacity group-focus-within/card:opacity-100 group-hover/card:opacity-100 group-data-selected/card:opacity-100 max-sm:opacity-100 pointer-coarse:opacity-100 motion-reduce:transition-none',
              )}
            >
              <CardCommandButton
                id={id}
                command={command}
                retrying={retrying}
                onRetry={onRetry}
              />
            </span>
          ) : null}
          <CardMenu
            id={id}
            current={current}
            onMove={onMove}
            code={job.jobId}
          />
        </span>
      </div>
    </Card>
  )
}

function TechnicianAvatar({ name }: { name: string | null }) {
  const label = name ?? t`Sem técnico`
  return (
    <Tooltip>
      <TooltipTrigger
        render={<span className="inline-flex shrink-0" aria-label={label} />}
      >
        <Avatar size="sm" className="text-[0.625rem]">
          <AvatarFallback>{name ? initialsOf(name) : '–'}</AvatarFallback>
        </Avatar>
      </TooltipTrigger>
      <TooltipPopup>{label}</TooltipPopup>
    </Tooltip>
  )
}

function CardCommandButton({
  id,
  command,
  retrying,
  onRetry,
}: {
  id: string
  command: CardCommand
  retrying: boolean
  onRetry: () => void
}): ReactNode {
  if (command.kind === 'retry_render') {
    return (
      <Button
        size="xs"
        variant="outline"
        loading={retrying}
        disabled={retrying}
        onClick={onRetry}
      >
        {command.label}
      </Button>
    )
  }
  return (
    <Button
      size="xs"
      variant="outline"
      render={
        command.kind === 'execute' ? (
          <Link to="/dashboard/jobs/$id/execute" params={{ id }} />
        ) : (
          <Link to="/dashboard/jobs/$id" params={{ id }} />
        )
      }
    >
      {command.label}
    </Button>
  )
}

/**
 * The card's menu: open the page, and the keyboard path to a move ("Mover
 * para"), which goes through the same rules as a drop.
 */
function CardMenu({
  id,
  code,
  current,
  onMove,
}: {
  id: string
  code: string
  current: BoardColumnId | null
  onMove: (to: BoardColumnId) => void
}) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={t`Ações de ${code}`}
            className="-me-1.5 shrink-0"
          />
        }
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuPopup align="end" className="min-w-52">
        <MenuItem render={<Link to="/dashboard/jobs/$id" params={{ id }} />}>
          <Trans>Abrir calibração</Trans>
        </MenuItem>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>
            <Trans>Mover para</Trans>
          </MenuGroupLabel>
          {BOARD_COLUMNS.filter((column) => column.id !== current).map(
            (column) => (
              <MenuItem key={column.id} onClick={() => onMove(column.id)}>
                {column.label}
              </MenuItem>
            ),
          )}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  )
}
