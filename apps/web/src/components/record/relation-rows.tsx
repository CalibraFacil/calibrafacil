import { useId, type ReactNode } from 'react'

import { Middot, SpokenGap } from '@calibra-facil/ui/spoken-separator'

export function RelationSection({
  title,
  count,
  action,
  children,
}: {
  title: string
  count?: ReactNode
  action?: ReactNode
  children: ReactNode
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-1.5"
      data-slot="relation-section"
    >
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <h2
          id={titleId}
          className="font-semibold text-[0.9375rem] text-foreground leading-6"
        >
          {title}
          {count !== undefined ? <SpokenGap /> : null}
          {count !== undefined ? (
            <span className="ms-2 font-normal text-muted-foreground text-sm tabular-nums">
              {count}
            </span>
          ) : null}
        </h2>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <ul className="flex min-w-0 flex-col">{children}</ul>
    </section>
  )
}

export function RelationRow({
  icon,
  title,
  meta,
  trailing,
}: {
  icon: ReactNode
  title: ReactNode
  meta?: ReactNode
  trailing?: ReactNode
}) {
  return (
    <li
      className="flex min-h-10 min-w-0 items-start gap-3 py-2 text-sm"
      data-slot="relation-row"
    >
      <span
        aria-hidden
        className="mt-0.5 flex size-4 shrink-0 text-muted-foreground [&_svg]:size-4"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-pretty break-words">
        <span className="text-foreground">{title}</span>
        {meta ? (
          <span className="text-muted-foreground">
            <Middot spaced />
            {meta}
          </span>
        ) : null}
      </span>
      {trailing ? <span className="shrink-0">{trailing}</span> : null}
    </li>
  )
}
