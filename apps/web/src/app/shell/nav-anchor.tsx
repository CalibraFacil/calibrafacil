import type { ComponentProps, MouseEvent } from 'react'
import { useRouter } from '@tanstack/react-router'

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
