import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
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
      <DialogContent>
        <form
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
          <Field className="py-4">
            <FieldLabel htmlFor="legal-hold-reason">{t`Motivo`}</FieldLabel>
            <Textarea
              id="legal-hold-reason"
              value={reason}
              aria-invalid={error !== null || undefined}
              onChange={(event) => {
                setReason(event.target.value)
                setError(null)
              }}
            />
            <FieldDescription>
              {error ??
                t`Por exemplo: processo judicial, auditoria em andamento, reclamação de cliente.`}
            </FieldDescription>
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={pending}>
              {t`Registrar retenção`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
