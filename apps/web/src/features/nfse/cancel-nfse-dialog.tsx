import { t } from '@lingui/core/macro'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { NfseDocument } from '@calibra-facil/contracts'
import {
  NFSE_CANCEL_REASONS,
  NFSE_CANCEL_REASON_LABELS,
  NFSE_CANCEL_TEXT_MAX,
} from '@calibra-facil/schemas'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Radio, RadioGroup } from '@calibra-facil/ui/radio-group'
import { Textarea } from '@calibra-facil/ui/textarea'

import { calibraApi } from '@/utils/api'

import {
  EMPTY_CANCEL_FORM,
  buildCancelPayload,
  validateCancelForm,
  type CancelNfseErrors,
  type CancelNfseForm,
} from './forms'

function isCancelReason(
  value: unknown,
): value is (typeof NFSE_CANCEL_REASONS)[number] {
  return NFSE_CANCEL_REASONS.some((reason) => reason === value)
}

/**
 * Cancels an authorised NFS-e with a reason. Whether the note can still be
 * canceled is the municipality's rule; the national system's answer is shown
 * as it comes.
 */
export function CancelNfseDialog({
  note,
  onCanceled,
  onCancel,
}: {
  note: NfseDocument
  onCanceled: (note: NfseDocument) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<CancelNfseForm>(EMPTY_CANCEL_FORM)
  const [errors, setErrors] = useState<CancelNfseErrors>({})

  const cancelMutation = useMutation({
    mutationFn: async () => {
      const body = buildCancelPayload(form)
      if (!body) throw new Error(t`Escolha o motivo do cancelamento`)
      return calibraApi.nfse.cancelDocument({ params: { id: note.id }, body })
    },
    onSuccess: (result) => onCanceled(result.data),
  })
  const pending = cancelMutation.isPending
  const number = note.nfseNumber ?? ''

  return (
    <DialogContent>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (pending) return
          const found = validateCancelForm(form)
          setErrors(found)
          if (Object.keys(found).length === 0) cancelMutation.mutate()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t`Cancelar a NFS-e nº ${number}`}</DialogTitle>
          <DialogDescription>
            {t`O pedido de cancelamento é assinado e enviado ao sistema nacional. O prazo e as condições são do município da nota: se ele não permitir mais o cancelamento, a resposta do sistema nacional aparece aqui e nada muda.`}
          </DialogDescription>
        </DialogHeader>

        <Field label={t`Motivo`} error={errors.reason}>
          <RadioGroup
            aria-label={t`Motivo`}
            value={form.reason}
            onValueChange={(value) => {
              setForm((previous) => ({
                ...previous,
                reason: isCancelReason(value) ? value : '',
              }))
              setErrors((previous) => ({ ...previous, reason: undefined }))
            }}
          >
            {NFSE_CANCEL_REASONS.map((reason) => (
              <label key={reason} className="flex items-center gap-2 text-sm">
                <Radio value={reason} disabled={pending} />
                {NFSE_CANCEL_REASON_LABELS[reason]}
              </label>
            ))}
          </RadioGroup>
        </Field>

        <Field
          label={t`Explicação`}
          description={t`De 15 a 255 caracteres. Vai no registro do cancelamento.`}
          error={errors.text}
        >
          <Textarea
            value={form.text}
            maxLength={NFSE_CANCEL_TEXT_MAX}
            readOnly={pending}
            onChange={(event) => {
              setForm((previous) => ({ ...previous, text: event.target.value }))
              setErrors((previous) => ({ ...previous, text: undefined }))
            }}
          />
        </Field>

        {cancelMutation.error ? (
          <Alert variant="error">
            <AlertDescription>{cancelMutation.error.message}</AlertDescription>
          </Alert>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onCancel}
          >
            {t`Voltar`}
          </Button>
          <Button type="submit" variant="destructive" loading={pending}>
            {t`Cancelar a nota`}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
