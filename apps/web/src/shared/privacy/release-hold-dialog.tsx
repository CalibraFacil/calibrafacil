import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Textarea } from '@calibra-facil/ui/textarea'

import { calibraApi } from '@/utils/api'

export function ReleaseHoldDialog({
  holdId,
  onReleased,
  onClose,
}: {
  holdId: number
  onReleased: () => void
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const release = useMutation({
    mutationFn: () =>
      calibraApi.privacy.releaseLegalHold({
        params: { id: holdId },
        body: { reason },
      }),
    onSuccess: () => {
      onReleased()
      toast.success(t`Retenção legal liberada`)
      onClose()
    },
    onError: (failure) => toast.error(failure.message),
  })
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (reason.trim().length < 3) {
              setError(t`Explique por que a retenção pode ser liberada.`)
              return
            }
            release.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t`Liberar a retenção legal?`}</DialogTitle>
            <DialogDescription>
              {t`Depois de liberada, a eliminação e a rotina de retenção voltam a valer para este registro.`}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <Field label={t`Motivo`} error={error}>
              <Textarea
                id="release-reason"
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value)
                  setError(null)
                }}
              />
            </Field>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={release.isPending}>
              {t`Liberar`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}
