import { t } from '@lingui/core/macro'
import {
  useRef,
  useState,
  type ComponentProps,
  type FormEvent,
  type ReactNode,
} from 'react'

import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogDescription,
} from '@calibra-facil/ui/dialog'

type FinalFocus = ComponentProps<typeof DialogPopup>['finalFocus']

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
 * A command on a controlled record that needs input (a disposition and its
 * justification, the evidence of an implementation, a verification verdict).
 * The description says what the command changes and what stays; the fields are
 * `children`.
 *
 * Which dialog: use this one when the command takes typed fields (it is a form).
 * Use `ConfirmActionDialog` when the user only confirms, with at most one
 * optional reason (it is an alert dialog and cannot hold a form).
 *
 * What it promises:
 * - Closing is the caller's job and belongs in the mutation's `onSuccess`.
 * - Typed input is never lost to a stray click: an outside (backdrop) click does
 *   nothing, because this dialog holds a draft. Cancel, the close button and Esc
 *   are explicit dismissals and discard it (pair with `useResetWhenClosed`).
 * - While `pending`, Esc and Cancel do nothing and the close button is hidden.
 * - A failed request leaves the dialog open with what was typed, and shows
 *   `error` in the dialog itself (a toast alone can be missed or gone).
 * - Enter in a field submits the form, unless `submitOnEnter` is false: set it
 *   when the dialog offers more than one outcome (Aprovar / Reprovar), so Enter
 *   can never pick one for the user.
 * - Focus: dismissing returns it to the trigger. After the caller closes the
 *   dialog following a successful command, it goes to `finalFocus`: pass
 *   `() => pageHeaderFocusTarget()` when the command makes its trigger disappear
 *   (the status changed and the button was replaced).
 */
export function RecordActionDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  pending = false,
  submitLoading,
  submitDisabled = false,
  destructive = false,
  submitOnEnter = true,
  error,
  finalFocus,
  footerExtra,
  onSubmit,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description: ReactNode
  submitLabel: string
  pending?: boolean
  /**
   * Whether the submit button is the one showing the spinner. Defaults to
   * `pending`. A dialog with a second outcome (`footerExtra`) passes
   * `pending && outcome === 'primary'`, so the spinner sits on the button the
   * user clicked; the other buttons are still inert while `pending`.
   */
  submitLoading?: boolean
  submitDisabled?: boolean
  destructive?: boolean
  /** False: Enter in a field does not submit; only clicking the buttons does. */
  submitOnEnter?: boolean
  /** The last request's failure, shown inside the dialog as an alert. */
  error?: ReactNode
  /**
   * Where focus goes after the caller closed the dialog following a successful
   * command (not after Cancel/Esc/X, which return to the trigger). Pass the page
   * header target when the trigger is gone.
   */
  finalFocus?: FinalFocus
  /** A second outcome next to the submit ("Reprovar" beside "Aprovar"). */
  footerExtra?: ReactNode
  onSubmit: () => void
  children?: ReactNode
}) {
  // True when the user dismissed the dialog (Cancel, X, Esc); false when the
  // caller closed it after a successful command. Decides where focus goes.
  const dismissed = useRef(false)

  const submit = () => {
    if (pending || submitDisabled) return
    onSubmit()
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!submitOnEnter) return
    submit()
  }

  const dismiss = () => {
    dismissed.current = true
    onOpenChange(false)
  }

  const hasBody = Boolean(children) || Boolean(error)

  return (
    <Dialog
      open={open}
      // A dialog holding a draft is not dismissed by a click outside it.
      disablePointerDismissal
      onOpenChange={(next) => {
        if (!next && pending) return
        if (!next) dismissed.current = true
        onOpenChange(next)
      }}
      onOpenChangeComplete={(isOpen) => {
        if (isOpen) {
          dismissed.current = false
          return
        }
        if (!dismissed.current) return
        // Cancel/Esc return focus to the trigger, after this callback. A
        // trigger that unmounted with its menu leaves nothing to return to and
        // focus falls to <body>: hand it to the caller's target then.
        requestAnimationFrame(() => {
          if (document.activeElement !== document.body) return
          const target = resolveFinalFocus(finalFocus, 'keyboard')
          if (target instanceof HTMLElement) target.focus()
        })
      }}
    >
      <DialogPopup
        showCloseButton={!pending}
        finalFocus={(closeType) =>
          dismissed.current ? true : resolveFinalFocus(finalFocus, closeType)
        }
      >
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {hasBody ? (
            <DialogPanel>
              <div className="flex flex-col gap-4">
                {children}
                {error ? (
                  <Alert variant="error">
                    <AlertDescription className="text-destructive-foreground">
                      {error}
                    </AlertDescription>
                  </Alert>
                ) : null}
              </div>
            </DialogPanel>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={dismiss}
            >
              {t`Cancelar`}
            </Button>
            {footerExtra}
            <Button
              type={submitOnEnter ? 'submit' : 'button'}
              variant={destructive ? 'destructive' : 'default'}
              loading={submitLoading ?? pending}
              focusableWhenDisabled
              disabled={submitDisabled || pending}
              onClick={submitOnEnter ? undefined : submit}
            >
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}

/**
 * Clears a dialog's fields once it has closed: Cancel, the close button or Esc
 * (the user discarded the draft) or the page closing it after the request
 * succeeded. Reopening starts empty. A failed request never closes the dialog,
 * and an outside click does not close it either, so a draft is only ever lost
 * on purpose. Runs in render (no effect): the reset is one more state update of
 * the component that owns the fields.
 */
export function useResetWhenClosed(open: boolean, reset: () => void) {
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) reset()
  }
}
