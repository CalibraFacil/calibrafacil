import { t } from '@lingui/core/macro'
import { useState } from 'react'

import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@calibra-facil/ui/field'
import { Textarea } from '@calibra-facil/ui/textarea'

/**
 * Asks for the motivo before an evaluation is revised. With `reasonRequired`
 * (a quote has already left the lab) the reason is mandatory, because the API
 * refuses that revision without one — the operator is asked before the
 * request, not after it comes back 409. Otherwise the reason is optional.
 */
export function EvaluationRevisionDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
  reasonRequired = true,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (reason: string) => void
  pending?: boolean
  /**
   * False while no quote has left the lab: the revision is still recorded in the
   * history, and the motivo is welcome but not demanded.
   */
  reasonRequired?: boolean
}) {
  const [reason, setReason] = useState('')
  const trimmed = reason.trim()

  function handleOpenChange(next: boolean) {
    // Drop a half-typed reason when the dialog is dismissed, so reopening it
    // never silently reuses stale text.
    if (!next) setReason('')
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Revisar avaliação técnica`}</DialogTitle>
          <DialogDescription>
            {reasonRequired
              ? t`O orçamento enviado ao cliente se baseia nesta avaliação. A revisão fica registrada no histórico da OS.`
              : t`A revisão fica registrada no histórico da OS. Se a ação recomendada mudar, a OS não muda de etapa sozinha.`}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="evaluation-revision-reason">
              {reasonRequired
                ? t`Motivo da revisão`
                : t`Motivo da revisão (opcional)`}
            </FieldLabel>
            <Textarea
              id="evaluation-revision-reason"
              className="min-h-24 resize-y"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t`Ex.: diagnóstico corrigido após novo teste na bancada.`}
              disabled={pending}
            />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <DialogClose
            render={
              <Button variant="outline" disabled={pending}>
                {t`Cancelar`}
              </Button>
            }
          />
          <Button
            className="transition-transform active:scale-[0.96]"
            onClick={() => onConfirm(trimmed)}
            disabled={pending || (reasonRequired && trimmed.length === 0)}
          >
            {t`Salvar revisão`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
