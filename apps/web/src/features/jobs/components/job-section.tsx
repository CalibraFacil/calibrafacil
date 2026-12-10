import type { ComponentProps, ReactNode } from 'react'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { cn } from '@calibra-facil/ui/utils'

/**
 * A titled section card of the job pages (detail and approved record): title
 * with an optional icon and one-line description on the left, an adornment
 * (count, badge, action) on the right, content below a hairline.
 */
export function JobSection({
  title,
  description,
  icon,
  adornment,
  bodyClassName,
  className,
  children,
  ...props
}: Omit<ComponentProps<'section'>, 'title'> & {
  title: ReactNode
  description?: ReactNode
  icon?: IconSvgElement
  adornment?: ReactNode
  bodyClassName?: string
}) {
  return (
    <section
      data-slot="job-section"
      className={cn(
        'min-w-0 rounded-xl border bg-card text-card-foreground shadow-xs/5 not-dark:bg-clip-padding',
        className,
      )}
      {...props}
    >
      <header className="flex min-w-0 items-start justify-between gap-3 px-4 pt-4 sm:px-5">
        <div className="flex min-w-0 items-start gap-2.5">
          {icon ? (
            <HugeiconsIcon
              icon={icon}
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
      <div className={cn('px-4 pt-3 pb-4 sm:px-5 sm:pb-5', bodyClassName)}>
        {children}
      </div>
    </section>
  )
}
