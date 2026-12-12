import type { ComponentProps, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@calibra-facil/ui/utils'

/**
 * A titled section of the job pages (detail and approved record): title
 * with an optional icon and one-line description on the left, an adornment
 * (count, badge, action) on the right, content below. `surface="card"` (the
 * default) is a coss card; `surface="plain"` is a section under a hairline,
 * for a page that already sits on a surface (the Decisões evidence), so no
 * card ends up inside another.
 */
export function JobSection({
  title,
  description,
  icon: Icon,
  adornment,
  bodyClassName,
  surface = 'card',
  className,
  children,
  ...props
}: Omit<ComponentProps<'section'>, 'title'> & {
  title: ReactNode
  description?: ReactNode
  icon?: LucideIcon
  adornment?: ReactNode
  bodyClassName?: string
  surface?: 'card' | 'plain'
}) {
  const plain = surface === 'plain'
  return (
    <section
      data-slot="job-section"
      data-surface={surface}
      className={cn(
        plain
          ? 'min-w-0 border-t pt-6'
          : 'min-w-0 rounded-xl border bg-card text-card-foreground shadow-xs/5 not-dark:bg-clip-padding',
        className,
      )}
      {...props}
    >
      <header
        className={cn(
          'flex min-w-0 items-start justify-between gap-3',
          !plain && 'px-4 pt-4 sm:px-5',
        )}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          {Icon ? (
            <Icon
              aria-hidden
              className="mt-0.5 size-4.5 shrink-0 text-muted-foreground"
            />
          ) : null}
          <div className="min-w-0">
            <h2 className="text-balance font-semibold text-[0.9375rem] leading-6">
              {title}
            </h2>
            {description ? (
              <p className="text-pretty text-muted-foreground text-sm">
                {description}
              </p>
            ) : null}
          </div>
        </div>
        {adornment ? <div className="shrink-0">{adornment}</div> : null}
      </header>
      <div
        className={cn(
          plain ? 'pt-3' : 'px-4 pt-3 pb-4 sm:px-5 sm:pb-5',
          bodyClassName,
        )}
      >
        {children}
      </div>
    </section>
  )
}
