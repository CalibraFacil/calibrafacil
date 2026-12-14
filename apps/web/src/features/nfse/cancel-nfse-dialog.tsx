import { t } from '@lingui/core/macro'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { NfseDocument } from '@calibra-facil/contracts'
import {
  NFSE_CANCEL_REASONS,
  NFSE_CANCEL_REASON_LABELS,
  NFSE_CANCEL_TEXT_MAX,
  NFSE_CANCEL_TEXT_MIN,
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
import { Textarea } from '@calibra-facil/ui/textarea'

import { formatFinanceMoney } from '@/lib/finance-formatters'
import { RadioOptionList } from '@/shared/radio-option-list'
import { calibraApi } from '@/utils/api'

import {
  EMPTY_CANCEL_FORM,
  buildCancelPayload,
  noteTitle,
  validateCancelForm,
  type CancelNfseErrors,
  type CancelNfseForm,
} from './forms'
import { CharCount, EnvironmentBadge, FactList } from './nfse-parts'

export function CancelNfseDialog({
  note,
  currency,
  onCanceled,
  onCancel,
}: {
  note: NfseDocument
  currency: string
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

        <div
          data-slot="nfse-cancel-target"
          className="flex flex-col gap-2 rounded-xl border bg-card p-3.5 shadow-xs/5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-sm">{noteTitle(note)}</span>
            {note.environment ? (
              <EnvironmentBadge environment={note.environment} />
            ) : null}
          </div>
          <FactList
            rows={[
              ...(note.customerName
                ? [{ label: t`Tomador`, value: note.customerName }]
                : []),
              ...(note.serviceAmountCents === null
                ? []
                : [
                    {
                      label: t`Valor do serviço`,
                      value: (
                        <span className="tabular-nums">
                          {formatFinanceMoney(
                            note.serviceAmountCents,
                            currency,
                          )}
                        </span>
                      ),
                    },
                  ]),
            ]}
          />
        </div>

        <Field label={t`Motivo`} error={errors.reason}>
          <RadioOptionList
            aria-label={t`Motivo`}
            value={form.reason}
            disabled={pending}
            onValueChange={(reason) => {
              setForm((previous) => ({ ...previous, reason }))
              setErrors((previous) => ({ ...previous, reason: undefined }))
            }}
            options={NFSE_CANCEL_REASONS.map((reason) => ({
              value: reason,
              label: NFSE_CANCEL_REASON_LABELS[reason],
            }))}
          />
        </Field>

        <Field
          label={t`Explicação`}
          description={
            <span className="flex flex-wrap justify-between gap-x-3">
              <span>{t`De 15 a 255 caracteres. Vai no registro do cancelamento.`}</span>
              <CharCount
                text={form.text}
                min={NFSE_CANCEL_TEXT_MIN}
                max={NFSE_CANCEL_TEXT_MAX}
              />
            </span>
          }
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

        <p className="text-muted-foreground text-sm">
          {t`Cancelada, a nota deixa de valer e as linhas dela podem entrar em outra nota. O XML e o DANFSe continuam guardados.`}
        </p>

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
