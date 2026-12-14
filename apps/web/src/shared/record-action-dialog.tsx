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
  submitLoading?: boolean
  submitDisabled?: boolean
  destructive?: boolean
  submitOnEnter?: boolean
  error?: ReactNode
  finalFocus?: FinalFocus
  footerExtra?: ReactNode
  onSubmit: () => void
  children?: ReactNode
}) {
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

export function useResetWhenClosed(open: boolean, reset: () => void) {
  const [wasOpen, setWasOpen] = useState(open)
  if (wasOpen !== open) {
    setWasOpen(open)
    if (!open) reset()
  }
}
