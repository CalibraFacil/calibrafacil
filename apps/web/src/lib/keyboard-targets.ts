const TEXT_ENTRY_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"]'

const KEY_OWNER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="grid"], [role="combobox"]'

export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  if (target instanceof HTMLElement && target.isContentEditable) return true
  return target.closest(TEXT_ENTRY_SELECTOR) !== null
}

export function isKeyOwningTarget(target: EventTarget | null): boolean {
  if (isTextEntryTarget(target)) return true
  return (
    target instanceof Element && target.closest(KEY_OWNER_SELECTOR) !== null
  )
}
