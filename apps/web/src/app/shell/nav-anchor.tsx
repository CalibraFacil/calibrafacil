import type { ComponentProps, MouseEvent } from 'react'
import { useRouter } from '@tanstack/react-router'

/**
 * A link to a navigation href that may carry a list filter
 * (`/dashboard/jobs?status=REVIEW`). The router's `Link` types search per
 * route, and the filters are read by the list pages from the URL, so the
 * views panel links by href: a real `<a>` (open in a new tab works, the
 * desktop's hash history gets its `#`) that navigates in place on a plain
 * click.
 */
export function NavAnchor({
  href,
  onNavigate,
  onClick,
  ...props
}: Omit<ComponentProps<'a'>, 'href'> & {
  href: string
  onNavigate?: () => void
}) {
  const router = useRouter()

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented) return
    if (props['aria-disabled'] === true || props['aria-disabled'] === 'true') {
      event.preventDefault()
      return
    }
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return
    }
    event.preventDefault()
    onNavigate?.()
    void router.navigate({ href })
  }

  return (
    <a
      {...props}
      href={router.history.createHref(href)}
      onClick={handleClick}
    />
  )
}
