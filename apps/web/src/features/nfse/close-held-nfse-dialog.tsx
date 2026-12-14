import { t } from '@lingui/core/macro'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import type { NfseDocument } from '@calibra-facil/contracts'
import { NFSE_CLOSE_HELD_REASON_MAX } from '@calibra-facil/schemas'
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

import { calibraApi } from '@/utils/api'

import {
  buildCloseHeldPayload,
  formatAccessKey,
  validateCloseHeldReason,
} from './forms'

export function CloseHeldNfseDialog({
  note,
  onClosed,
  onCancel,
}: {
  note: NfseDocument
  onClosed: (note: NfseDocument) => void
  onCancel: () => void
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | undefined>(undefined)

  const closeMutation = useMutation({
    mutationFn: () =>
      calibraApi.nfse.closeHeldDocument({
        params: { id: note.id },
        body: buildCloseHeldPayload(reason),
      }),
    onSuccess: (result) => onClosed(result.data),
  })
  const pending = closeMutation.isPending
  const foreignKey = formatAccessKey(note.heldNoteAccessKey ?? '')

  return (
    <DialogContent>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (pending) return
          const found = validateCloseHeldReason(reason)
          setError(found)
          if (!found) closeMutation.mutate()
        }}
      >
        <DialogHeader>
          <DialogTitle>{t`Encerrar este registro sem nota`}</DialogTitle>
          <DialogDescription>
            {t`A série e o número desta declaração pertencem a uma NFS-e de outro emissor (chave ${foreignKey}). A nota deste documento não foi emitida.`}
          </DialogDescription>
        </DialogHeader>

        <p className="text-sm">
          {t`Antes de encerrar, o sistema consulta de novo o sistema nacional. O registro só é encerrado se a nota encontrada continuar não sendo a desta declaração; se for a nota deste documento, ou se não houver mais nota, nada muda e a tela diz o que fazer.`}
        </p>
        <p className="text-sm">
          {t`Encerrar libera as linhas do documento para uma nova nota. Faça isso depois de escolher, em Configurações → NFS-e, uma série usada só por este sistema.`}
        </p>

        <Field
          label={t`Motivo`}
          description={t`De 15 a 500 caracteres. Fica no histórico, com o seu nome e a chave da nota encontrada.`}
          error={error}
        >
          <Textarea
            value={reason}
            maxLength={NFSE_CLOSE_HELD_REASON_MAX}
            readOnly={pending}
            onChange={(event) => {
              setReason(event.target.value)
              setError(undefined)
            }}
          />
        </Field>

        {closeMutation.error ? (
          <Alert variant="error">
            <AlertDescription>{closeMutation.error.message}</AlertDescription>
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
            {t`Encerrar registro`}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
