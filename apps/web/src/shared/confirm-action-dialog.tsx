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

export { focusListSearch }

type FinalFocus = ComponentProps<typeof AlertDialogPopup>['finalFocus']

export function useLatchedWhileOpen<T>(open: boolean, value: T): T {
  const [latched, setLatched] = useState(value)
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

export function ConfirmActionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = false,
  pending = false,
  confirmDisabled = false,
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
  cancelLabel?: string
  destructive?: boolean
  pending?: boolean
  confirmDisabled?: boolean
  onConfirm: () => void
  finalFocus?: FinalFocus
  error?: ReactNode
  children?: ReactNode
}) {
  const shownTitle = useLatchedWhileOpen(open, title)
  const shownDescription = useLatchedWhileOpen(open, description)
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
            disabled={confirmDisabled}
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
