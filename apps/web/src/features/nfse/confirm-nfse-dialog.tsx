import { t } from '@lingui/core/macro'
import { useMutation } from '@tanstack/react-query'
import { DownloadIcon, FileCodeIcon, RefreshCwIcon } from 'lucide-react'
import { useState } from 'react'
import type { NfseDocument } from '@calibra-facil/contracts'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Spinner } from '@calibra-facil/ui/spinner'
import { StatusLabel } from '@calibra-facil/ui/status-badge'

import { formatFinanceMoney } from '@/lib/finance-formatters'
import { calibraApi } from '@/utils/api'

import {
  buildConfirmPayload,
  draftAddsIbsCbsToTotal,
  draftNetCents,
  ibsCbsOnTopText,
  noteSituation,
  noteTitle,
} from './forms'
import { NfseDeclaration } from './nfse-declaration'
import { HeldNotice, NoAnswerNotice, RejectedNotice } from './nfse-note-card'
import {
  AccessKeyRow,
  EnvironmentLine,
  FlowSteps,
  SendProgress,
} from './nfse-parts'

export type ConfirmNfseTracking = {
  canManage: boolean
  opening: boolean
  resending: boolean
  drawing: boolean
  onOpenFile: (kind: 'xml' | 'pdf') => void
  onResend: () => void
  onDrawDanfse: () => void
  onCloseHeld: () => void
}

export function ConfirmNfseDialog({
  note,
  currency,
  position,
  tracking,
  onConfirmed,
  onDiscard,
  onNext,
  onClose,
}: {
  note: NfseDocument
  currency: string
  position?: { index: number; total: number }
  tracking: ConfirmNfseTracking
  onConfirmed: (note: NfseDocument) => void
  onDiscard: () => void
  onNext?: () => void
  onClose: () => void
}) {
  const [sent, setSent] = useState<NfseDocument | null>(null)
  const [acceptedOnTop, setAcceptedOnTop] = useState(false)
  const body = note.draft
    ? buildConfirmPayload(note.draft, acceptedOnTop)
    : null
  const confirmMutation = useMutation({
    mutationFn: () => {
      if (!body) throw new Error(t`Confirme como o IBS e a CBS entram na nota`)
      return calibraApi.nfse.confirmIssue({ params: { id: note.id }, body })
    },
    onSuccess: (result) => {
      setSent(result.data)
      onConfirmed(result.data)
    },
  })
  const shown = note.status === 'DRAFT' && sent ? sent : note

  if (shown.status !== 'DRAFT') {
    return (
      <TrackingView
        note={shown}
        currency={currency}
        tracking={tracking}
        onNext={onNext}
        onClose={onClose}
      />
    )
  }

  const pending = confirmMutation.isPending
  const draft = note.draft
  const production = draft?.environment === 'production'
  const amount = draft ? formatFinanceMoney(draftNetCents(draft), currency) : ''
  const onTop = draft ? draftAddsIbsCbsToTotal(draft) : false

  return (
    <DialogContent className="sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{t`Conferir e enviar a NFS-e`}</DialogTitle>
        <DialogDescription>
          {t`Esta é a declaração que será assinada com o certificado do laboratório e enviada ao sistema nacional. Confira cada valor.`}
        </DialogDescription>
      </DialogHeader>

      <FlowSteps current="review" />

      {draft ? (
        <div className="flex flex-col gap-4">
          <EnvironmentLine environment={draft.environment} />
          <NfseDeclaration
            draft={draft}
            currency={currency}
            position={position}
          />
          {draft.amounts.unconditionalDiscountCents > 0 ? (
            <p className="text-muted-foreground text-sm">
              {t`O desconto do documento vai na nota como desconto incondicionado, que reduz a base de cálculo do ISS. Um desconto que depende de algo futuro, como o pagamento em dia, é condicionado e não deve ser lançado como desconto do documento.`}
            </p>
          ) : null}
          {onTop ? (
            <Alert variant="warning" data-slot="nfse-ibscbs-on-top">
              <AlertTitle>{t`O total da nota será maior que o valor cobrado`}</AlertTitle>
              <AlertDescription className="flex flex-col gap-2">
                <span>
                  {ibsCbsOnTopText(draft, (cents) =>
                    formatFinanceMoney(cents, currency),
                  )}
                </span>
                <label className="flex items-start gap-2">
                  <Checkbox
                    checked={acceptedOnTop}
                    disabled={pending}
                    onCheckedChange={(checked) =>
                      setAcceptedOnTop(checked === true)
                    }
                  />
                  {t`Entendi: emitir a nota com o IBS e a CBS somados ao valor cobrado`}
                </label>
              </AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-col gap-1.5 text-sm">
            <p className="font-medium">{t`Ao confirmar`}</p>
            <ol className="flex list-decimal flex-col gap-1 ps-4 text-muted-foreground">
              <li>{t`A declaração recebe o próximo número da série.`}</li>
              <li>{t`É assinada com o certificado do laboratório.`}</li>
              <li>
                {t`É enviada ao sistema nacional, e a resposta aparece aqui.`}
              </li>
            </ol>
            <p className="text-muted-foreground">
              {t`Depois de autorizada, uma nota só é corrigida com cancelamento. Algo errado? Descarte o rascunho, corrija o cadastro e prepare a nota de novo.`}
            </p>
          </div>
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

      <DialogFooter className="sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          onClick={onDiscard}
        >
          {t`Descartar rascunho`}
        </Button>
        <span className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={onClose}
          >
            {t`Voltar`}
          </Button>
          {draft ? (
            <Button
              type="button"
              loading={pending}
              disabled={!body}
              onClick={() => {
                if (!pending && body) confirmMutation.mutate()
              }}
            >
              {production
                ? t`Emitir nota de ${amount}`
                : t`Enviar nota de teste de ${amount}`}
            </Button>
          ) : null}
        </span>
      </DialogFooter>
    </DialogContent>
  )
}

function trackingTitle(note: NfseDocument): string {
  const situation = noteSituation(note)
  const title = noteTitle(note)
  switch (situation) {
    case 'authorized':
      return t`${title} autorizada`
    case 'rejected':
    case 'closed_without_note':
      return t`A declaração não virou nota`
    case 'no_answer':
      return t`O envio não foi concluído`
    case 'held':
      return t`O número desta declaração pertence a outra nota`
    default:
      return t`Enviando a NFS-e`
  }
}

function TrackingView({
  note,
  currency,
  tracking,
  onNext,
  onClose,
}: {
  note: NfseDocument
  currency: string
  tracking: ConfirmNfseTracking
  onNext?: () => void
  onClose: () => void
}) {
  const situation = noteSituation(note)
  const authorized = situation === 'authorized'
  const amount =
    note.serviceAmountCents === null
      ? null
      : formatFinanceMoney(note.serviceAmountCents, currency)
  const test = note.environment === 'restricted_production'

  return (
    <DialogContent className="sm:max-w-xl" data-slot="nfse-tracking">
      <DialogHeader>
        <DialogTitle>{trackingTitle(note)}</DialogTitle>
        <DialogDescription>
          {authorized
            ? test
              ? t`A nota de teste foi autorizada no ambiente de testes e não tem valor fiscal.`
              : t`A nota existe no sistema nacional. O XML é o documento fiscal e fica guardado com este documento.`
            : situation === 'waiting'
              ? t`A declaração foi assinada e está com o sistema nacional. A resposta costuma chegar em segundos.`
              : t`Veja abaixo o que o sistema nacional respondeu e o que fazer.`}
        </DialogDescription>
      </DialogHeader>

      <FlowSteps current="send" done={authorized} />

      <div className="flex flex-col gap-4" aria-live="polite">
        <SendProgress note={note} />

        {authorized ? (
          <div
            data-slot="nfse-authorized"
            className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs/5"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <StatusLabel tone="ok" glyph="done" className="font-medium">
                {noteTitle(note)}
              </StatusLabel>
              {amount ? (
                <span className="font-semibold tabular-nums">{amount}</span>
              ) : null}
            </div>
            {note.accessKey ? (
              <AccessKeyRow accessKey={note.accessKey} />
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              {note.hasPdf ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={tracking.opening}
                  onClick={() => tracking.onOpenFile('pdf')}
                >
                  <DownloadIcon />
                  {t`Baixar DANFSe`}
                </Button>
              ) : (
                <span className="flex items-center gap-2 text-muted-foreground text-sm">
                  <Spinner aria-hidden className="size-3.5" />
                  {t`O DANFSe está sendo gerado.`}
                </span>
              )}
              {note.hasXml ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={tracking.opening}
                  onClick={() => tracking.onOpenFile('xml')}
                >
                  <FileCodeIcon />
                  {t`Baixar XML`}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}

        {situation === 'rejected' || situation === 'closed_without_note' ? (
          <RejectedNotice note={note} />
        ) : null}

        {situation === 'no_answer' ? (
          <NoAnswerNotice
            note={note}
            action={
              tracking.canManage ? (
                <div>
                  <Button
                    type="button"
                    size="sm"
                    loading={tracking.resending}
                    onClick={tracking.onResend}
                  >
                    <RefreshCwIcon />
                    {t`Enviar de novo`}
                  </Button>
                </div>
              ) : null
            }
          />
        ) : null}

        {situation === 'held' ? (
          <HeldNotice
            note={note}
            action={
              tracking.canManage ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={tracking.onCloseHeld}
                  >
                    {t`Encerrar registro`}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    loading={tracking.resending}
                    onClick={tracking.onResend}
                  >
                    <RefreshCwIcon />
                    {t`Enviar de novo`}
                  </Button>
                </div>
              ) : null
            }
          />
        ) : null}
      </div>

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose}>
          {t`Fechar`}
        </Button>
        {onNext ? (
          <Button type="button" onClick={onNext}>
            {t`Conferir a próxima nota`}
          </Button>
        ) : null}
      </DialogFooter>
    </DialogContent>
  )
}
