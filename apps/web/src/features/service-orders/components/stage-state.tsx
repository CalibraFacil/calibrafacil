import type { ReactNode } from 'react'

export function StageRecordGrid({ children }: { children: ReactNode }) {
  return (
    <dl className="grid min-w-0 gap-x-6 gap-y-4 text-sm md:grid-cols-2">
      {children}
    </dl>
  )
}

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
