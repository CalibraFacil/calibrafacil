import type { ReactNode } from 'react'

export function DangerRow({
  title,
  description,
  consequences,
  action,
}: {
  title: ReactNode
  description: ReactNode
  consequences?: ReactNode
  action: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 px-5 py-4 @lg:flex-row @lg:items-start @lg:justify-between @lg:gap-8">
      <div className="min-w-0 space-y-1.5">
        <h2 className="font-semibold text-sm">{title}</h2>
        <p className="max-w-xl text-pretty text-muted-foreground text-sm">
          {description}
        </p>
        {consequences}
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  )
}

export function DangerZone({ children }: { children: ReactNode }) {
  return (
    <div className="divide-y divide-destructive/16 overflow-hidden rounded-xl border border-destructive/32 bg-card">
      {children}
    </div>
  )
}
