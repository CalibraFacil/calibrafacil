import type { ReactNode } from 'react'

/**
 * A stage that is now a record, as plain label/value pairs (no tinted box,
 * no inner borders): "this happened". The stage's own section says when.
 */
export function StageRecordGrid({ children }: { children: ReactNode }) {
  return (
    <dl className="grid min-w-0 gap-x-6 gap-y-4 text-sm md:grid-cols-2">
      {children}
    </dl>
  )
}

/** One label/value pair inside a stage record. */
export function StageRecordField({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="whitespace-pre-wrap text-pretty">{children}</dd>
    </div>
  )
}
