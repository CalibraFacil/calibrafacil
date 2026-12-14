import { t } from '@lingui/core/macro'
import { useMutation } from '@tanstack/react-query'
import type { NfseDocument } from '@calibra-facil/contracts'
import { NFSE_ENVIRONMENT_LABELS } from '@calibra-facil/schemas'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'

import { formatFinanceMoney } from '@/lib/finance-formatters'
import { calibraApi } from '@/utils/api'

import { draftPreview } from './forms'

export function ConfirmNfseDialog({
  note,
  currency,
  onConfirmed,
  onCancel,
}: {
  note: NfseDocument
  currency: string
  onConfirmed: (note: NfseDocument) => void
  onCancel: () => void
}) {
  const confirmMutation = useMutation({
    mutationFn: () => calibraApi.nfse.confirmIssue({ params: { id: note.id } }),
    onSuccess: (result) => onConfirmed(result.data),
  })
  const pending = confirmMutation.isPending
  const draft = note.draft
  const production = draft?.environment === 'production'

  return (
    <DialogContent className="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{t`Conferir e enviar a NFS-e`}</DialogTitle>
        <DialogDescription>
          {t`Esta é a declaração que será assinada com o certificado do laboratório e enviada ao sistema nacional. Confira cada valor: depois de autorizada, uma nota só é corrigida com cancelamento.`}
        </DialogDescription>
      </DialogHeader>

      {draft ? (
        <div className="flex flex-col gap-4">
          <Alert variant={production ? 'warning' : 'info'}>
            <AlertTitle>
              {NFSE_ENVIRONMENT_LABELS[draft.environment]}
            </AlertTitle>
            <AlertDescription>
              {production
                ? t`Esta nota tem valor fiscal: ao confirmar, ela é emitida de verdade.`
                : t`Ambiente de testes do sistema nacional: a nota não tem valor fiscal.`}
            </AlertDescription>
          </Alert>

          {draftPreview(draft, (cents) =>
            formatFinanceMoney(cents, currency),
          ).map((section) => (
            <section key={section.title} className="flex flex-col gap-1">
              <h3 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
                {section.title}
              </h3>
              <dl className="grid grid-cols-[minmax(8rem,1fr)_2fr] gap-x-3 gap-y-1 text-sm">
                {section.rows.map((row) => (
                  <div key={row.label} className="contents">
                    <dt className="text-muted-foreground">{row.label}</dt>
                    <dd className="break-words">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          {draft.amounts.unconditionalDiscountCents > 0 ? (
            <p className="text-muted-foreground text-sm">
              {t`O desconto do documento vai na nota como desconto incondicionado, que reduz a base de cálculo do ISS. Um desconto que depende de algo futuro, como o pagamento em dia, é condicionado e não deve ser lançado como desconto do documento.`}
            </p>
          ) : null}
        </div>
      ) : (
        <Alert variant="error">
          <AlertDescription>
            {t`Este rascunho não pode mais ser enviado. Descarte-o e prepare a NFS-e de novo.`}
          </AlertDescription>
        </Alert>
      )}

      {confirmMutation.error ? (
        <Alert variant="error">
          <AlertDescription>{confirmMutation.error.message}</AlertDescription>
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
        {draft ? (
          <Button
            type="button"
            loading={pending}
            onClick={() => {
              if (!pending) confirmMutation.mutate()
            }}
          >
            {production
              ? t`Confirmar e emitir a nota`
              : t`Confirmar e enviar a nota de teste`}
          </Button>
        ) : null}
      </DialogFooter>
    </DialogContent>
  )
}
