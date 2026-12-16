import { t } from '@lingui/core/macro'
import { useState } from 'react'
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

export function LegalHoldDialog({
  subjectLabel,
  pending,
  onSubmit,
  onClose,
}: {
  subjectLabel: string
  pending: boolean
  onSubmit: (reason: string) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (reason.trim().length < 3) {
              setError(t`Explique por que os dados precisam ser mantidos.`)
              return
            }
            onSubmit(reason.trim())
          }}
        >
          <DialogHeader>
            <DialogTitle>{t`Colocar retenção legal`}</DialogTitle>
            <DialogDescription>
              {t`Enquanto a retenção estiver ativa, ${subjectLabel} não é anonimizado nem apagado, nem por pedido do titular nem pela rotina de retenção.`}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <Field
              label={t`Motivo`}
              description={t`Por exemplo: processo judicial, auditoria em andamento, reclamação de cliente.`}
              error={error}
            >
              <Textarea
                id="legal-hold-reason"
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
            <Button type="submit" loading={pending}>
              {t`Registrar retenção`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}
