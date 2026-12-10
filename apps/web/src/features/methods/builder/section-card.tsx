import type { ReactNode } from 'react'
import { Add01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { Button } from '@calibra-facil/ui/button'
import { Panel, PanelHeader } from '@calibra-facil/ui/instrument-panel'

export function SectionCard({
  id,
  title,
  description,
  actionLabel,
  onAction,
  count,
  emptyText,
  children,
}: {
  id?: string
  title: string
  description: string
  actionLabel: string
  onAction: () => void
  count?: number
  /** Shown instead of the body while `count` is 0. */
  emptyText?: string
  children: ReactNode
}) {
  return (
    <Panel id={id} className="scroll-mt-16 p-4 sm:p-5">
      <PanelHeader
        title={
          <span className="flex items-baseline gap-2">
            {title}
            {count !== undefined ? (
              <span className="font-mono font-normal text-muted-foreground text-xs tabular-nums">
                {count}
              </span>
            ) : null}
          </span>
        }
        description={description}
        action={
          <Button type="button" variant="outline" size="sm" onClick={onAction}>
            <HugeiconsIcon icon={Add01Icon} />
            {actionLabel}
          </Button>
        }
      />
      <div className="mt-4 space-y-3">
        {count === 0 && emptyText ? (
          <p className="rounded-lg border border-dashed px-4 py-5 text-center text-muted-foreground text-sm">
            {emptyText}
          </p>
        ) : (
          children
        )}
      </div>
    </Panel>
  )
}
