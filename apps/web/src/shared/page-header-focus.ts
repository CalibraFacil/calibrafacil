/**
 * Focus targets for dialogs whose trigger is gone (`finalFocus` helpers).
 */

/**
 * A stable place for focus to go when the control that opened a dialog is gone
 * (the row was removed, the status changed and its button unmounted): the first
 * link or button of the page header, normally the back link. Falls back to
 * Base UI's default (`true`: the trigger, or the previously focused element).
 *
 * Use as `finalFocus={() => controlIsGone ? pageHeaderFocusTarget() : true}`.
 */
export function pageHeaderFocusTarget(): HTMLElement | true {
  return (
    document.querySelector<HTMLElement>(
      '[data-slot="page-header"] a, [data-slot="page-header"] button',
    ) ?? true
  )
}

/**
 * Moves focus to the page header once the page behind a finished action has
 * re-rendered. For a dialog whose control is replaced by the refetch that
 * follows the action (a keyed panel remounts, taking the dialog and its
 * `finalFocus` with it): nothing is left to hand focus back to, so it would
 * fall to `<body>`. Waits a frame so the committed DOM is what gets focused.
 */
export function focusPageHeaderAfterRender(): void {
  requestAnimationFrame(() => {
    const target = pageHeaderFocusTarget()
    if (target !== true) target.focus()
  })
}

/**
 * `finalFocus` for a list page: the search box. A row action opens the dialog
 * from a menu whose item unmounts with the menu (and the row itself may leave
 * the list), so there is no trigger to return to after the action ran.
 */
export function focusListSearch(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-slot="list-search"] input')
}
