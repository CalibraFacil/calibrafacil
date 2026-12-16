import { t } from '@lingui/core/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, ReceiptTextIcon } from 'lucide-react'
import { Suspense, lazy, useState } from 'react'
import type { NfseDocument, NfseLinkWarning } from '@calibra-facil/contracts'
import { NFSE_DOCUMENT_STATUS } from '@calibra-facil/schemas'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Dialog } from '@calibra-facil/ui/dialog'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'

import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { calibraApi } from '@/utils/api'

import {
  ERP_BLOCKER,
  LINES_HELD_BLOCKER,
  importResultText,
  linkWarningText,
  noteSituation,
  noteTitle,
  notesSummary,
} from './forms'
import { NfseNoteCard, type NoteActions } from './nfse-note-card'
import { blockerLines, nfseBlockerText } from './blocker-text'
import { BlockerList, EnvironmentLine } from './nfse-parts'
import {
  nfseIssueCheckQueryOptions,
  nfseKeys,
  nfseOfBillingDocumentQueryOptions,
} from './queries'

const IssueNfseDialog = lazy(() =>
  import('./issue-nfse-dialog').then((module) => ({
    default: module.IssueNfseDialog,
  })),
)
const ConfirmNfseDialog = lazy(() =>
  import('./confirm-nfse-dialog').then((module) => ({
    default: module.ConfirmNfseDialog,
  })),
)
const CancelNfseDialog = lazy(() =>
  import('./cancel-nfse-dialog').then((module) => ({
    default: module.CancelNfseDialog,
  })),
)
const CloseHeldNfseDialog = lazy(() =>
  import('./close-held-nfse-dialog').then((module) => ({
    default: module.CloseHeldNfseDialog,
  })),
)
const LinkNfseDialog = lazy(() =>
  import('./link-nfse-dialog').then((module) => ({
    default: module.LinkNfseDialog,
  })),
)

const SENT_POLL_MS = 4000
const TRACKING_POLL_MS = 1500
const DANFSE_WAIT_MS = 60_000

const LIVE_STATUSES = new Set(['DRAFT', 'SENT', 'AUTHORIZED', 'SUBSTITUTED'])

function awaitsDanfse(note: NfseDocument, requestedAt: number): boolean {
  if (note.hasPdf) return false
  if (Date.now() - requestedAt < DANFSE_WAIT_MS) return true
  return (
    note.source === 'issued' &&
    note.status === 'AUTHORIZED' &&
    note.issuedAt !== null &&
    Date.now() - Date.parse(note.issuedAt) < DANFSE_WAIT_MS
  )
}

export function NfseSection({
  billingDocumentId,
  currency,
  canManage,
  customerId,
  customerName,
}: {
  billingDocumentId: number
  currency: string
  canManage: boolean
  customerId?: number
  customerName?: string
}) {
  const queryClient = useQueryClient()
  const [danfseRequests, setDanfseRequests] = useState<Record<number, number>>(
    {},
  )
  const [issueOpen, setIssueOpen] = useState(false)
  const [review, setReview] = useState<{ id: number; batch: number[] } | null>(
    null,
  )
  const [canceling, setCanceling] = useState<NfseDocument | null>(null)
  const [closingHeld, setClosingHeld] = useState<NfseDocument | null>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkWarnings, setLinkWarnings] = useState<NfseLinkWarning[]>([])
  const [removing, setRemoving] = useState<NfseDocument | null>(null)

  const notes = useQuery({
    ...nfseOfBillingDocumentQueryOptions(billingDocumentId),
    refetchInterval: (query) => {
      const data = query.state.data?.data ?? []
      const waiting = data.some(
        (note) =>
          note.status === 'SENT' ||
          awaitsDanfse(note, danfseRequests[note.id] ?? 0),
      )
      if (!waiting) return false
      return review === null ? SENT_POLL_MS : TRACKING_POLL_MS
    },
  })
  const check = useQuery({
    ...nfseIssueCheckQueryOptions(billingDocumentId),
    enabled: canManage,
  })

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: nfseKeys.all })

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
  const hasLiveNote = rows.some((note) => LIVE_STATUSES.has(note.status))
  const blockers = (check.data?.blockers ?? []).filter(
    (blocker) => blocker.code !== LINES_HELD_BLOCKER,
  )
  const erpBlocker = blockers.find((blocker) => blocker.code === ERP_BLOCKER)
  const canIssue = canManage && check.data?.canIssue === true
  const showErp = canManage && !hasLiveNote && erpBlocker !== undefined
  const showBlockers =
    canManage && !hasLiveNote && !showErp && blockers.length > 0
  const retryNote = canIssue
    ? rows
        .filter((note) => !LIVE_STATUSES.has(note.status))
        .reduce<
          NfseDocument | undefined
        >((latest, note) => (latest && latest.createdAt >= note.createdAt ? latest : note), undefined)
    : undefined
  const summary = notesSummary(rows, (status) =>
    NFSE_DOCUMENT_STATUS.label(status),
  )
  const reviewing = review
    ? (rows.find((note) => note.id === review.id) ?? null)
    : null
  const nextDraftId = review
    ? review.batch.find(
        (id) =>
          id !== review.id &&
          rows.some((note) => note.id === id && note.status === 'DRAFT'),
      )
    : undefined
  const openReview = (note: NfseDocument) => {
    const drafts = rows
      .filter((row) => row.status === 'DRAFT')
      .map((row) => row.id)
    setReview({
      id: note.id,
      batch: drafts.includes(note.id) ? drafts : [note.id],
    })
  }

  const actionsOf = (note: NfseDocument): NoteActions => ({
    canManage,
    opening: fileMutation.isPending,
    importing: importMutation.isPending && importMutation.variables === note.id,
    resending: resendMutation.isPending && resendMutation.variables === note.id,
    drawing: danfseMutation.isPending && danfseMutation.variables === note.id,
    onOpenFile: (kind) => fileMutation.mutate({ id: note.id, kind }),
    onImport: () => importMutation.mutate(note.id),
    onResend: () => resendMutation.mutate(note.id),
    onDrawDanfse: () => danfseMutation.mutate(note.id),
    onConfirm: () => openReview(note),
    onCancelNote: () => setCanceling(note),
    onCloseHeld: () => setClosingHeld(note),
    onRemove: () => setRemoving(note),
    onIssueAgain:
      retryNote?.id === note.id ? () => setIssueOpen(true) : undefined,
    onLink: () => setLinkOpen(true),
  })

  const showHeaderActions = canManage && rows.length > 0
  const headerIssue = canIssue && rows.length > 0 && retryNote === undefined

  return (
    <section aria-labelledby="doc-nfse" className="flex flex-col gap-2">
      <div className="flex min-h-7 flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <h2
            id="doc-nfse"
            className="font-medium text-muted-foreground text-sm"
          >
            {t`NFS-e`}
          </h2>
          {summary ? (
            <span className="text-muted-foreground text-xs">{summary}</span>
          ) : null}
        </div>
        {showHeaderActions ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLinkOpen(true)}
            >
              {t`Vincular NFS-e`}
            </Button>
            {headerIssue ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setIssueOpen(true)}
              >
                {t`Emitir NFS-e`}
              </Button>
            ) : null}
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

      {notes.isLoading ||
      (canManage && rows.length === 0 && check.isLoading) ? (
        <Skeleton className="h-20 w-full" />
      ) : notes.error ? (
        <Alert variant="error">
          <AlertDescription>{notes.error.message}</AlertDescription>
        </Alert>
      ) : (
        <>
          {rows.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {rows.map((note) => (
                <NfseNoteCard
                  key={note.id}
                  note={note}
                  currency={currency}
                  documentCustomerName={customerName}
                  actions={actionsOf(note)}
                />
              ))}
            </ul>
          ) : null}

          {canManage && check.error && !hasLiveNote ? (
            <Alert variant="error" data-slot="nfse-check-error">
              <AlertDescription>{check.error.message}</AlertDescription>
            </Alert>
          ) : null}

          {showErp ? (
            <Alert variant="info" data-slot="nfse-erp-block">
              <AlertTitle>
                {t`As notas desta unidade são emitidas pela integração financeira`}
              </AlertTitle>
              <AlertDescription>
                <p>{nfseBlockerText(erpBlocker)}</p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setLinkOpen(true)}
                  >
                    {t`Vincular NFS-e`}
                  </Button>
                  <Link
                    to="/dashboard/finance/erp"
                    className="inline-flex items-center gap-1 rounded-sm text-link text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t`Abrir a integração financeira`}
                    <ArrowRightIcon aria-hidden className="size-3.5" />
                  </Link>
                </div>
              </AlertDescription>
            </Alert>
          ) : null}

          {showBlockers ? (
            <div
              data-slot="nfse-readiness"
              className="flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs/5"
            >
              <div className="flex flex-col gap-0.5">
                <h3 className="font-medium text-sm">
                  {t`Antes de emitir a NFS-e`}
                </h3>
                <p className="text-muted-foreground text-sm">
                  {t`Esta nota ainda não pode ser emitida. Resolva o que falta, ou vincule uma nota emitida fora do sistema.`}
                </p>
              </div>
              <BlockerList
                blockers={blockerLines(blockers)}
                customerId={customerId}
                label={t`O que falta para emitir`}
              />
              <div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setLinkOpen(true)}
                >
                  {t`Vincular NFS-e`}
                </Button>
              </div>
            </div>
          ) : null}

          {rows.length === 0 && !showErp && !showBlockers ? (
            <div className="rounded-xl border bg-card shadow-xs/5">
              <EmptyState
                size="sm"
                titleAs="h3"
                icon={ReceiptTextIcon}
                title={t`Nenhuma NFS-e para este documento`}
                description={
                  canManage
                    ? t`Emita a nota por aqui, ou vincule uma nota emitida fora do sistema para guardá-la e entregá-la ao cliente pelo portal.`
                    : t`A nota aparece aqui quando for emitida ou vinculada.`
                }
                primaryAction={
                  canIssue
                    ? {
                        label: t`Emitir NFS-e`,
                        onClick: () => setIssueOpen(true),
                      }
                    : undefined
                }
                secondaryAction={
                  canManage
                    ? {
                        label: t`Vincular NFS-e`,
                        onClick: () => setLinkOpen(true),
                      }
                    : undefined
                }
              />
              {canIssue && check.data?.environment ? (
                <EnvironmentLine
                  environment={check.data.environment}
                  className="justify-center border-t px-4 py-2.5"
                />
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <Suspense fallback={null}>
        <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
          {issueOpen ? (
            <IssueNfseDialog
              billingDocumentId={billingDocumentId}
              customerId={customerId}
              onCancel={() => setIssueOpen(false)}
              onPrepared={(drafts) => {
                setIssueOpen(false)
                void invalidate()
                const first = drafts[0]
                setReview(
                  first
                    ? { id: first.id, batch: drafts.map((draft) => draft.id) }
                    : null,
                )
                queryClient.setQueryData(
                  nfseKeys.ofBillingDocument(billingDocumentId),
                  (previous: { data: NfseDocument[] } | undefined) => ({
                    data: [
                      ...(previous?.data ?? []).filter(
                        (note) => !drafts.some((draft) => draft.id === note.id),
                      ),
                      ...drafts,
                    ],
                  }),
                )
              }}
            />
          ) : null}
        </Dialog>

        <Dialog
          open={reviewing !== null}
          onOpenChange={(open) => {
            if (!open) setReview(null)
          }}
        >
          {reviewing && review ? (
            <ConfirmNfseDialog
              key={reviewing.id}
              note={reviewing}
              currency={currency}
              position={{
                index: review.batch.indexOf(reviewing.id) + 1,
                total: review.batch.length,
              }}
              tracking={{
                canManage,
                opening: fileMutation.isPending,
                resending:
                  resendMutation.isPending &&
                  resendMutation.variables === reviewing.id,
                drawing:
                  danfseMutation.isPending &&
                  danfseMutation.variables === reviewing.id,
                onOpenFile: (kind) =>
                  fileMutation.mutate({ id: reviewing.id, kind }),
                onResend: () => resendMutation.mutate(reviewing.id),
                onDrawDanfse: () => danfseMutation.mutate(reviewing.id),
                onCloseHeld: () => {
                  setReview(null)
                  setClosingHeld(reviewing)
                },
              }}
              onConfirmed={() => void invalidate()}
              onDiscard={() => {
                setReview(null)
                setRemoving(reviewing)
              }}
              onNext={
                nextDraftId === undefined
                  ? undefined
                  : () => setReview({ id: nextDraftId, batch: review.batch })
              }
              onClose={() => {
                setReview(null)
                if (noteSituation(reviewing) === 'waiting') {
                  const title = noteTitle(reviewing)
                  toast.info(
                    t`${title}: o envio continua e a resposta aparece nesta página.`,
                  )
                }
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
              currency={currency}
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
      </Suspense>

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
