import { pageHeaderFocusTarget } from '@/shared/page-header-focus'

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

export function focusSettingsHeadingAfterRender(): void {
  requestAnimationFrame(() => {
    const target = settingsFocusTarget()
    if (target !== true) target.focus()
  })
}
