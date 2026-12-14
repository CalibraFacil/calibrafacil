const REVEAL_HIGHLIGHT_MS = 1600

export function revealAnchor(id: string): boolean {
  const target = document.getElementById(id)
  if (!target) return false
  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches
  target.scrollIntoView({
    block: 'start',
    behavior: reduceMotion ? 'auto' : 'smooth',
  })
  const focusable =
    target.querySelector<HTMLElement>(
      'h1, h2, h3, h4, legend, [data-slot="fieldset-legend"]',
    ) ?? target
  if (!focusable.hasAttribute('tabindex')) focusable.tabIndex = -1
  focusable.classList.add('outline-none')
  focusable.focus({ preventScroll: true })
  if (target.dataset.slot === 'setting-row') {
    target.dataset.revealed = ''
    window.setTimeout(() => {
      delete target.dataset.revealed
    }, REVEAL_HIGHLIGHT_MS)
  }
  return true
}
