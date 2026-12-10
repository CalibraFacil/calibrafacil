import { pageHeaderFocusTarget } from '@/shared/page-header-focus'

/**
 * `finalFocus` for a settings confirmation whose trigger unmounts with the row
 * it belonged to (a removed member, an ended session, a revoked key): the
 * page heading. Settings headers rarely hold a link, and landing on their
 * primary button would put a one-key action under the user's next Enter, so
 * the `h1` takes focus (made programmatically focusable) and a header
 * link/button is only the fallback. `true` (Base UI's default) when the page
 * has neither.
 */
export function settingsFocusTarget(): HTMLElement | true {
  const heading = document.querySelector<HTMLElement>(
    '[data-slot="page-header"] h1',
  )
  if (heading) {
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
    return heading
  }
  return pageHeaderFocusTarget()
}

/**
 * Moves focus to the page heading once the page behind a finished action has
 * re-rendered (a row action that has no confirmation dialog, whose button
 * leaves with the row).
 */
export function focusSettingsHeadingAfterRender(): void {
  requestAnimationFrame(() => {
    const target = settingsFocusTarget()
    if (target !== true) target.focus()
  })
}
