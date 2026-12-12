/**
 * Where a keystroke is headed, for the app's own key listeners (the shell's
 * single-key shortcuts, the desktop's back/forward). One place, so the two
 * never disagree about what counts as typing.
 *
 * `closest` rather than the target itself: a keystroke inside a
 * `contenteditable` region reports the inner node (a `<span>` mid-paragraph),
 * and matching the attribute keeps this honest under jsdom, which does not
 * implement `isContentEditable`.
 */
const TEXT_ENTRY_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"]'

/** Widgets that own their keys (arrow keys, letters for type-ahead). */
const KEY_OWNER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="grid"], [role="combobox"]'

/** The keystroke is text the user is typing into a field. */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target instanceof HTMLElement && target.isContentEditable) return true
  return target.closest(TEXT_ENTRY_SELECTOR) !== null
}

/**
 * The keystroke is typing, or lands in a widget that owns its keys (an open
 * dialog, a menu, a listbox, a grid): a plain-letter shortcut must not fire.
 */
export function isKeyOwningTarget(target: EventTarget | null): boolean {
  if (isTextEntryTarget(target)) return true
  return (
    target instanceof Element && target.closest(KEY_OWNER_SELECTOR) !== null
  )
}
