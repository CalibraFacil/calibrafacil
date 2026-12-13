import { t } from '@lingui/core/macro'
import { useRef, useState, type ComponentProps, type ReactNode } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from '@calibra-facil/ui/alert-dialog'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'

import { focusListSearch } from './page-header-focus'

// Kept so existing imports keep working; the helper lives with the other
// focus targets in `page-header-focus.ts`.
export { focusListSearch }

type FinalFocus = ComponentProps<typeof AlertDialogPopup>['finalFocus']

/**
 * The value `value` had the last time `open` was true. While the popup
 * animates out the caller has usually cleared its subject already: this keeps
 * what was shown, so a title naming "Peso 1 kg" does not flicker to a generic
 * noun. Exported for its test (the popup unmounts at once in jsdom, so the
 * exit animation cannot be observed there).
 */
export function useLatchedWhileOpen<T>(open: boolean, value: T): T {
  const [latched, setLatched] = useState(value)
  // Props are stable within the re-render this triggers, so it settles at once.
  if (open && latched !== value) setLatched(value)
  return open ? value : latched
}

function resolveFinalFocus(
  finalFocus: FinalFocus,
  closeType: Parameters<Extract<FinalFocus, (...args: never[]) => unknown>>[0],
): boolean | HTMLElement | null | void {
  if (finalFocus === undefined) return true
  if (typeof finalFocus === 'function') return finalFocus(closeType)
  if (typeof finalFocus === 'boolean') return finalFocus
  return finalFocus.current
}

/**
 * A confirmation that names what is lost: the title says the action on the
 * record, the description says what changes and what is kept. Controlled.
 *
 * Closing is the caller's job and belongs in the mutation's `onSuccess`: the
 * dialog stays open (with `pending` spinning on the action) while the request
 * runs, and on an error it stays open with whatever the user typed in
 * `children`, so they can retry. While `pending`, Esc and an outside click do
 * not close it, and focus stays on the (aria-disabled) action instead of
 * dropping to `<body>`.
 *
 * A failed request is shown in the dialog (`error`, an alert under the
 * description) rather than only as a toast that can be missed or gone: the
 * dialog stays open and focus stays on the action. Pass the failed mutation's
 * message and clear it when the dialog closes (`mutation.reset()`).
 *
 * The caller can clear its subject the moment it closes the dialog: the last
 * title and description shown while open are kept for the exit animation.
 */
export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  pending = false,
  onConfirm,
  finalFocus,
  error,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description: ReactNode
  confirmLabel: string
  /**
   * The dismissing button. "Cancelar" unless the action itself is a
   * cancellation ("Cancelar competência"): there it reads "Voltar".
   */
  cancelLabel?: string
  destructive?: boolean
  pending?: boolean
  onConfirm: () => void
  /**
   * Where focus goes after the action was confirmed and the caller closed the
   * dialog. Pass a stable element (the list's search box, the page heading)
   * when the trigger unmounts with the row it belonged to. Cancel and Esc
   * leave Base UI's default (back to the trigger) and use it only when focus
   * would otherwise fall to <body> because the trigger is gone.
   */
  finalFocus?: FinalFocus
  /** The last request's failure, shown inside the dialog as an alert. */
  error?: ReactNode
  /** Extra content between the description and the buttons (a reason field). */
  children?: ReactNode
}) {
  const shownTitle = useLatchedWhileOpen(open, title)
  const shownDescription = useLatchedWhileOpen(open, description)
  // True from the confirm click until the user dismisses the dialog instead
  // (a failed request leaves it open: Cancel/Esc afterwards is a dismissal).
  const confirmed = useRef(false)

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && pending) return
        if (!next) confirmed.current = false
        onOpenChange(next)
      }}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen || confirmed.current) return
        // Cancel/Esc return focus to the trigger, after this callback. A
        // trigger that unmounted with its row menu leaves nothing to return
        // to and focus falls to <body>: hand it to the caller's target then.
        requestAnimationFrame(() => {
          if (document.activeElement !== document.body) return
          const target = resolveFinalFocus(finalFocus, 'keyboard')
          if (target instanceof HTMLElement) target.focus()
        })
      }}
    >
      <AlertDialogPopup
        finalFocus={(closeType) =>
          confirmed.current ? resolveFinalFocus(finalFocus, closeType) : true
        }
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{shownTitle}</AlertDialogTitle>
          <AlertDialogDescription>{shownDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        {children || error ? (
          <div className="flex flex-col gap-4 px-6 pb-6">
            {children}
            {error ? (
              <Alert variant="error">
                <AlertDescription className="text-destructive-foreground">
                  {error}
                </AlertDescription>
              </Alert>
            ) : null}
          </div>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>
            {cancelLabel ?? t`Cancelar`}
          </AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? 'destructive' : 'default'}
            loading={pending}
            // `loading` disables the button; focusable-when-disabled keeps
            // focus on it (aria-disabled) so it is not lost to <body> when the
            // request starts or fails.
            focusableWhenDisabled
            onClick={() => {
              confirmed.current = true
              onConfirm()
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  )
}
