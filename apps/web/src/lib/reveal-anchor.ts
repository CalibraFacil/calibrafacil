/**
 * Brings the element with `id` into view and moves focus there (its heading
 * when it has one), so a keyboard or screen-reader user lands where the eye
 * does. Returns false when the element is not on the page yet.
 */
export function revealAnchor(id: string): boolean {
  const target = document.getElementById(id)
  if (!target) return false
  target.scrollIntoView({
    block: 'start',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth',
  })
  // A settings section's title is a Base UI legend (a div with this slot).
  const focusable =
    target.querySelector<HTMLElement>(
      'h1, h2, h3, h4, legend, [data-slot="fieldset-legend"]',
    ) ?? target
  if (!focusable.hasAttribute('tabindex')) focusable.tabIndex = -1
  // A landing point, not a control: no focus ring boxing the section.
  focusable.classList.add('outline-none')
  focusable.focus({ preventScroll: true })
  return true
}
