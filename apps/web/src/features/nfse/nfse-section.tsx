import { t } from '@lingui/core/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { NfseDocument, NfseLinkWarning } from '@calibra-facil/contracts'
import { NFSE_ENVIRONMENT_LABELS } from '@calibra-facil/schemas'
import { formatInstant } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Dialog } from '@calibra-facil/ui/dialog'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'

import { formatFinanceMoney } from '@/lib/finance-formatters'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { calibraApi } from '@/utils/api'

import { CancelNfseDialog } from './cancel-nfse-dialog'
import { CloseHeldNfseDialog } from './close-held-nfse-dialog'
import { ConfirmNfseDialog } from './confirm-nfse-dialog'
import { formatAccessKey, importResultText, linkWarningText } from './forms'
import { IssueNfseDialog } from './issue-nfse-dialog'
import { LinkNfseDialog } from './link-nfse-dialog'
import { NfseStatusBadge } from './nfse-status-badge'
import { nfseKeys, nfseOfBillingDocumentQueryOptions } from './queries'

const SENT_POLL_MS = 4000

const DANFSE_WAIT_MS = 60_000

function hasNote(status: string): boolean {
  return ['AUTHORIZED', 'CANCELED', 'SUBSTITUTED'].includes(status)
}

export function NfseSection({
  billingDocumentId,
  currency,
  canManage,
}: {
  billingDocumentId: number
  currency: string
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const [danfseRequests, setDanfseRequests] = useState<Record<number, number>>(
    {},
  )
  const notes = useQuery({
    ...nfseOfBillingDocumentQueryOptions(billingDocumentId),
    refetchInterval: (query) =>
      query.state.data?.data.some(
        (note) =>
          note.status === 'SENT' ||
          (!note.hasPdf &&
            Date.now() - (danfseRequests[note.id] ?? 0) < DANFSE_WAIT_MS),
      )
        ? SENT_POLL_MS
        : false,
  })
  const [issueOpen, setIssueOpen] = useState(false)
  const [confirming, setConfirming] = useState<NfseDocument | null>(null)
  const [canceling, setCanceling] = useState<NfseDocument | null>(null)
  const [closingHeld, setClosingHeld] = useState<NfseDocument | null>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkWarnings, setLinkWarnings] = useState<NfseLinkWarning[]>([])
  const [removing, setRemoving] = useState<NfseDocument | null>(null)

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: nfseKeys.ofBillingDocument(billingDocumentId),
    })

  const removeMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.nfse.removeDocument({ params: { id } }),
    onSuccess: () => {
      void invalidate()
      const removed = removing
      setRemoving(null)
      toast.success(
        removed?.source === 'linked'
          ? t`NFS-e desvinculada`
          : removed?.status === 'DRAFT'
            ? t`Rascunho descartado`
            : t`Nota de teste removida`,
      )
    },
  })

  const danfseMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.nfse.requestDanfse({ params: { id } }),
    onSuccess: (_result, id) => {
      setDanfseRequests((previous) => ({ ...previous, [id]: Date.now() }))
      void invalidate()
      toast.success(t`O DANFSe está sendo gerado e aparece aqui em instantes`)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const resendMutation = useMutation({
    mutationFn: (id: number) => calibraApi.nfse.resendIssue({ params: { id } }),
    onSuccess: () => {
      void invalidate()
      toast.success(t`NFS-e enviada de novo ao sistema nacional`)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const fileMutation = useMutation({
    mutationFn: (input: { id: number; kind: 'xml' | 'pdf' }) =>
      calibraApi.nfse.getDocumentFile({ params: input }),
    onSuccess: (file) => {
      window.open(file.url, '_blank', 'noopener')
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const importMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.nfse.importDocument({ params: { id } }),
    onSuccess: ({ result }) => {
      void invalidate()
      const message = importResultText(result)
      if (result.remoteState === 'authorized') toast.success(message)
      else toast.warning(message)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const rows = notes.data?.data ?? []

  return (
    <section aria-labelledby="doc-nfse" className="flex flex-col gap-2">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2 px-0.5">
        <h2 id="doc-nfse" className="font-medium text-muted-foreground text-sm">
          {t`NFS-e`}
        </h2>
        {canManage ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLinkOpen(true)}
            >
              {t`Vincular NFS-e`}
            </Button>
            <Button type="button" size="sm" onClick={() => setIssueOpen(true)}>
              {t`Emitir NFS-e`}
            </Button>
          </div>
        ) : null}
      </div>

      {linkWarnings.length > 0 ? (
        <Alert variant="warning">
          <AlertTitle>{t`Nota vinculada. Confira:`}</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {linkWarnings.map((warning) => (
                <li key={warning}>{linkWarningText(warning)}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      {notes.isLoading ? (
        <Skeleton className="h-20 w-full" />
      ) : notes.error ? (
        <Alert variant="error">
          <AlertDescription>{notes.error.message}</AlertDescription>
        </Alert>
      ) : rows.length === 0 ? (
        <Panel className="p-3.5 text-muted-foreground text-sm">
          {t`Nenhuma NFS-e para este documento. Emita a nota por aqui, ou vincule uma nota emitida fora do sistema para guardá-la e entregá-la ao cliente pelo portal.`}
        </Panel>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((note) => (
            <NfseCard
              key={note.id}
              note={note}
              currency={currency}
              canManage={canManage}
              opening={fileMutation.isPending}
              onOpenFile={(kind) => fileMutation.mutate({ id: note.id, kind })}
              importing={
                importMutation.isPending && importMutation.variables === note.id
              }
              onImport={() => importMutation.mutate(note.id)}
              resending={
                resendMutation.isPending && resendMutation.variables === note.id
              }
              onResend={() => resendMutation.mutate(note.id)}
              drawing={
                danfseMutation.isPending && danfseMutation.variables === note.id
              }
              onDrawDanfse={() => danfseMutation.mutate(note.id)}
              onConfirm={() => setConfirming(note)}
              onCancelNote={() => setCanceling(note)}
              onCloseHeld={() => setClosingHeld(note)}
              onRemove={() => setRemoving(note)}
            />
          ))}
        </ul>
      )}

      <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
        {issueOpen ? (
          <IssueNfseDialog
            billingDocumentId={billingDocumentId}
            onCancel={() => setIssueOpen(false)}
            onPrepared={(drafts) => {
              setIssueOpen(false)
              void invalidate()
              setConfirming(drafts[0] ?? null)
            }}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null)
        }}
      >
        {confirming ? (
          <ConfirmNfseDialog
            note={confirming}
            currency={currency}
            onCancel={() => setConfirming(null)}
            onConfirmed={() => {
              setConfirming(null)
              void invalidate()
              toast.success(t`NFS-e enviada ao sistema nacional`)
            }}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={canceling !== null}
        onOpenChange={(open) => {
          if (!open) setCanceling(null)
        }}
      >
        {canceling ? (
          <CancelNfseDialog
            note={canceling}
            onCancel={() => setCanceling(null)}
            onCanceled={() => {
              setCanceling(null)
              void invalidate()
              toast.success(t`NFS-e cancelada`)
            }}
          />
        ) : null}
      </Dialog>

      <Dialog
        open={closingHeld !== null}
        onOpenChange={(open) => {
          if (!open) setClosingHeld(null)
        }}
      >
        {closingHeld ? (
          <CloseHeldNfseDialog
            note={closingHeld}
            onCancel={() => setClosingHeld(null)}
            onClosed={() => {
              setClosingHeld(null)
              void invalidate()
              toast.success(t`Registro encerrado; as linhas estão livres`)
            }}
          />
        ) : null}
      </Dialog>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        {linkOpen ? (
          <LinkNfseDialog
            billingDocumentId={billingDocumentId}
            onCancel={() => setLinkOpen(false)}
            onLinked={(warnings) => {
              setLinkOpen(false)
              setLinkWarnings(warnings)
              void invalidate()
              toast.success(t`NFS-e vinculada`)
            }}
          />
        ) : null}
      </Dialog>

      <ConfirmActionDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !removeMutation.isPending) {
            setRemoving(null)
            removeMutation.reset()
          }
        }}
        destructive
        pending={removeMutation.isPending}
        title={
          removing?.source === 'linked'
            ? t`Desvincular esta NFS-e?`
            : removing?.status === 'DRAFT'
              ? t`Descartar este rascunho?`
              : t`Remover esta nota de teste?`
        }
        description={
          removing?.source === 'linked'
            ? t`O registro e os arquivos guardados saem deste documento. A nota em si não muda: ela continua válida onde foi emitida.`
            : removing?.status === 'DRAFT'
              ? t`Nada foi enviado ao sistema nacional. As linhas do documento ficam livres para uma nova nota.`
              : t`A nota foi emitida no ambiente de testes e não tem valor fiscal. O registro sai deste documento e as linhas ficam livres para a nota de verdade.`
        }
        confirmLabel={
          removing?.source === 'linked'
            ? t`Desvincular`
            : removing?.status === 'DRAFT'
              ? t`Descartar`
              : t`Remover`
        }
        error={removeMutation.error?.message}
        onConfirm={() => {
          if (removing) removeMutation.mutate(removing.id)
        }}
      />
    </section>
  )
}

function NfseCard({
  note,
  currency,
  canManage,
  opening,
  importing,
  resending,
  drawing,
  onOpenFile,
  onImport,
  onResend,
  onDrawDanfse,
  onConfirm,
  onCancelNote,
  onCloseHeld,
  onRemove,
}: {
  note: NfseDocument
  currency: string
  canManage: boolean
  opening: boolean
  importing: boolean
  resending: boolean
  drawing: boolean
  onOpenFile: (kind: 'xml' | 'pdf') => void
  onImport: () => void
  onResend: () => void
  onDrawDanfse: () => void
  onConfirm: () => void
  onCancelNote: () => void
  onCloseHeld: () => void
  onRemove: () => void
}) {
  const number = note.nfseNumber
  const issuedAt = note.issuedAt ? formatInstant(note.issuedAt, 'date') : null
  const verifiedAt = note.verifiedAt
    ? formatInstant(note.verifiedAt, 'date')
    : null
  const isTestNote = note.environment === 'restricted_production'
  const removable =
    note.source === 'linked' ||
    note.status === 'DRAFT' ||
    (isTestNote && note.status !== 'SENT')

  return (
    <li
      data-testid={`nfse-${note.id}`}
      className="flex flex-col gap-2 rounded-xl border bg-card p-3.5"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium text-sm">
          {number
            ? t`NFS-e nº ${number}`
            : note.status === 'DRAFT'
              ? t`NFS-e em rascunho`
              : t`NFS-e sem número`}
        </span>
        <NfseStatusBadge status={note.status} />
        {note.source === 'linked' ? (
          <Badge variant="outline">{t`Emitida fora do sistema`}</Badge>
        ) : null}
        {note.environment === 'restricted_production' ? (
          <Badge variant="warning">
            {NFSE_ENVIRONMENT_LABELS.restricted_production}
          </Badge>
        ) : null}
        {note.status === 'AUTHORIZED' ? (
          verifiedAt ? (
            <Badge variant="success">{t`Conferida em ${verifiedAt}`}</Badge>
          ) : (
            <Badge variant="outline">{t`Não conferida`}</Badge>
          )
        ) : null}
        {note.source === 'linked' &&
        note.hasXml &&
        !note.signatureVerified &&
        !note.verifiedAt ? (
          <Badge variant="warning">{t`Assinatura não verificada`}</Badge>
        ) : null}
      </div>

      {note.accessKey ? (
        <p className="break-all font-mono text-muted-foreground text-xs tabular-nums">
          {formatAccessKey(note.accessKey)}
        </p>
      ) : null}

      <p className="text-muted-foreground text-sm">
        {[
          issuedAt ? t`Emitida em ${issuedAt}` : null,
          note.serviceAmountCents === null
            ? null
            : formatFinanceMoney(note.serviceAmountCents, currency),
          note.customerName,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>

      {note.status === 'DRAFT' ? (
        <p className="text-muted-foreground text-sm">
          {t`Nada foi enviado ainda. Confira a declaração e confirme para emitir.`}
        </p>
      ) : null}

      {note.status === 'SENT' ? (
        note.lastError ? (
          <Alert variant="warning">
            <AlertTitle>{t`A nota ainda não foi autorizada`}</AlertTitle>
            <AlertDescription>
              {note.lastError}{' '}
              {note.heldNoteAccessKey
                ? t`Enviar de novo consulta o sistema nacional outra vez; encerrar o registro libera as linhas, e só o proprietário ou um administrador pode fazer isso.`
                : t`Enviar de novo manda a mesma declaração e nunca cria uma segunda nota.`}
            </AlertDescription>
          </Alert>
        ) : (
          <p className="text-muted-foreground text-sm">
            {t`Aguardando a resposta do sistema nacional.`}
          </p>
        )
      ) : null}

      {note.rejections.length > 0 ? (
        <Alert variant="error">
          <AlertTitle>
            {note.rejections.every((rejection) => rejection.code === '')
              ? t`A declaração foi encerrada sem nota`
              : t`O sistema nacional recusou a declaração`}
          </AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {note.rejections.map((rejection) => (
                <li key={`${rejection.code}-${rejection.message}`}>
                  {rejection.code ? (
                    <>
                      <span className="font-mono">{rejection.code}</span>
                      {': '}
                    </>
                  ) : null}
                  {rejection.message}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}

      {note.cancelReason ? (
        <p className="text-muted-foreground text-sm">
          {t`Motivo do cancelamento:`} {note.cancelReason}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {note.hasXml ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={opening}
            onClick={() => onOpenFile('xml')}
          >
            {t`Baixar XML`}
          </Button>
        ) : null}
        {note.hasPdf ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={opening}
            onClick={() => onOpenFile('pdf')}
          >
            {t`Baixar DANFSe`}
          </Button>
        ) : null}
        {canManage && note.hasXml && !note.hasPdf && hasNote(note.status) ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={drawing}
            onClick={onDrawDanfse}
          >
            {t`Gerar DANFSe`}
          </Button>
        ) : null}
        {note.consultUrl ? (
          <Button
            variant="ghost"
            size="sm"
            render={
              // oxlint-disable-next-line jsx-a11y/anchor-has-content -- Button renders its children into the anchor.
              <a href={note.consultUrl} target="_blank" rel="noreferrer" />
            }
          >
            {t`Consulta pública`}
          </Button>
        ) : null}
        {canManage && note.status === 'DRAFT' ? (
          <Button type="button" size="sm" onClick={onConfirm}>
            {t`Conferir e enviar`}
          </Button>
        ) : null}
        {canManage && note.status === 'SENT' && note.lastError ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={resending}
            onClick={onResend}
          >
            {t`Enviar de novo`}
          </Button>
        ) : null}
        {canManage && note.status === 'SENT' && note.heldNoteAccessKey ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCloseHeld}
          >
            {t`Encerrar registro`}
          </Button>
        ) : null}
        {canManage && note.accessKey ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={importing}
            onClick={onImport}
          >
            {note.verifiedAt
              ? t`Conferir de novo`
              : t`Conferir no sistema nacional`}
          </Button>
        ) : null}
        {canManage && note.status === 'AUTHORIZED' ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancelNote}
          >
            {t`Cancelar nota`}
          </Button>
        ) : null}
        {canManage && removable ? (
          <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
            {note.source === 'linked'
              ? t`Desvincular`
              : note.status === 'DRAFT'
                ? t`Descartar`
                : t`Remover nota de teste`}
          </Button>
        ) : null}
      </div>
    </li>
  )
}
