export function pageHeaderFocusTarget(): HTMLElement | true {
  return (
    document.querySelector<HTMLElement>(
      '[data-slot="page-header"] a, [data-slot="page-header"] button',
    ) ?? true
  )
}

export function focusPageHeaderAfterRender(): void {
  requestAnimationFrame(() => {
    const target = pageHeaderFocusTarget()
    if (target !== true) target.focus()
  })
}

export function focusListSearch(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-slot="list-search"] input')
}
