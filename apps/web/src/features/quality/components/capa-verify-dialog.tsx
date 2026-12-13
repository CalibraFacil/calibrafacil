import { useState } from 'react'
import { t } from '@lingui/core/macro'

import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import { Textarea } from '@calibra-facil/ui/textarea'
import { isIndependenceWaiverOffered } from '@/features/quality/capa-verification'
import { minTextDescription } from '@/features/quality/labels'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'

/**
 * The effectiveness check of a CAPA. Two explicit outcome buttons and no preset
 * (a verdict is never a default or a toggle left where it started); Enter in
 * the notes never picks one. The spinner sits on the button that was clicked.
 */
export function VerifyDialog({
  open,
  onOpenChange,
  pending,
  onSubmit,
  lastError,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  pending: boolean
  onSubmit: (input: {
    effectivenessConfirmed: boolean
    verificationNotes: string
    independenceJustification?: string
  }) => void
  lastError: Error | null
}) {
  const [notes, setNotes] = useState('')
  const [justification, setJustification] = useState('')
  // Which outcome button was clicked, so the spinner sits on that one.
  const [outcome, setOutcome] = useState<'effective' | 'ineffective' | null>(
    null,
  )
  // Sole eligible verifier: the API offers to verify with a justification.
  // Once offered it stays on the form, even if a later attempt fails otherwise.
  const [waiverOffered, setWaiverOffered] = useState(false)
  if (!waiverOffered && isIndependenceWaiverOffered(lastError)) {
    setWaiverOffered(true)
  }
  const justificationTooShort =
    waiverOffered && justification.trim().length < 30
  const incomplete = notes.trim().length < 10 || justificationTooShort

  useResetWhenClosed(open, () => {
    setNotes('')
    setJustification('')
    setOutcome(null)
    setWaiverOffered(false)
  })

  // There is no preset outcome: a verdict is recorded only by clicking one of
  // the two buttons (and Enter in a field never picks one).
  const submit = (effectivenessConfirmed: boolean) => {
    if (pending || incomplete) return
    setOutcome(effectivenessConfirmed ? 'effective' : 'ineffective')
    onSubmit({
      effectivenessConfirmed,
      verificationNotes: notes.trim(),
      ...(waiverOffered && justification.trim()
        ? { independenceJustification: justification.trim() }
        : {}),
    })
  }

  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t`Verificar eficácia`}
      description={t`Registre o resultado da verificação. Confirmar a eficácia leva a CAPA ao fechamento, que continua sendo um passo à parte. Registrar como ineficaz a devolve para “Implementação” para um novo ciclo: a evidência de implementação sai do registro ativo (permanece no histórico) e uma nova precisa ser registrada. Uma CAPA nunca é fechada com verificação ineficaz.`}
      submitLabel={t`Confirmar eficácia`}
      submitOnEnter={false}
      pending={pending}
      submitLoading={pending && outcome === 'effective'}
      submitDisabled={incomplete}
      error={lastError?.message}
      // The command moves the CAPA on and this trigger goes with it.
      finalFocus={() => pageHeaderFocusTarget()}
      onSubmit={() => submit(true)}
      footerExtra={
        <Button
          type="button"
          variant="destructive-outline"
          loading={pending && outcome === 'ineffective'}
          focusableWhenDisabled
          disabled={incomplete || pending}
          onClick={() => submit(false)}
        >
          {t`Registrar como ineficaz`}
        </Button>
      }
    >
      <Field
        label={t`Notas da verificação`}
        description={minTextDescription(
          notes,
          t`Como a eficácia foi verificada e o que foi observado.`,
        )}
      >
        <Textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder={t`Descreva a verificação e os resultados observados…`}
          rows={4}
        />
      </Field>
      {waiverOffered ? (
        <Field
          label={t`Justificativa para verificar sem independência`}
          description={minTextDescription(
            justification,
            t`Você é o único verificador habilitado do laboratório. Explique por que a verificação é feita sem independência.`,
            30,
          )}
        >
          <Textarea
            value={justification}
            onChange={(event) => setJustification(event.target.value)}
            rows={3}
          />
        </Field>
      ) : null}
    </RecordActionDialog>
  )
}
