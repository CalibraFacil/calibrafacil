export function revealAnchor(id: string): boolean {
  const target = document.getElementById(id)
  if (!target) return false
  target.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth',
  })
  const focusable =
    target.querySelector<HTMLElement>(
      'h1, h2, h3, h4, legend, [data-slot="fieldset-legend"]',
    ) ?? target
  if (!focusable.hasAttribute('tabindex')) focusable.tabIndex = -1
  focusable.classList.add('outline-none')
  focusable.focus({ preventScroll: true })
  return true
}
