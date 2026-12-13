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

import { formatAccessKey, importResultText, linkWarningText } from './forms'
import { LinkNfseDialog } from './link-nfse-dialog'
import { NfseStatusBadge } from './nfse-status-badge'
import { nfseKeys, nfseOfBillingDocumentQueryOptions } from './queries'

/**
 * The NFS-e of a billing document: the notes linked to it or issued for it,
 * with their files. Shown once the document is issued; a draft or a void
 * document carries no fiscal note.
 */
export function NfseSection({
  billingDocumentId,
  currency,
  canManage,
}: {
  billingDocumentId: number
  currency: string
  /** Whether the person may link, issue and remove notes. */
  canManage: boolean
}) {
  const queryClient = useQueryClient()
  const notes = useQuery(nfseOfBillingDocumentQueryOptions(billingDocumentId))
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
      setRemoving(null)
      toast.success(t`NFS-e desvinculada`)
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

  // The read-only import: the national system is asked for the note of the
  // access key and the record is filled in from its answer.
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
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setLinkOpen(true)}
          >
            {t`Vincular NFS-e`}
          </Button>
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
          {t`Nenhuma NFS-e para este documento. Vincule uma nota emitida fora do sistema para guardá-la aqui e entregá-la ao cliente pelo portal.`}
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
              onRemove={() => setRemoving(note)}
            />
          ))}
        </ul>
      )}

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
        title={t`Desvincular esta NFS-e?`}
        description={t`O registro e os arquivos guardados saem deste documento. A nota em si não muda: ela continua válida onde foi emitida.`}
        confirmLabel={t`Desvincular`}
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
  onOpenFile,
  onImport,
  onRemove,
}: {
  note: NfseDocument
  currency: string
  canManage: boolean
  opening: boolean
  importing: boolean
  onOpenFile: (kind: 'xml' | 'pdf') => void
  onImport: () => void
  onRemove: () => void
}) {
  const number = note.nfseNumber
  const issuedAt = note.issuedAt ? formatInstant(note.issuedAt, 'date') : null
  const verifiedAt = note.verifiedAt
    ? formatInstant(note.verifiedAt, 'date')
    : null

  return (
    <li
      data-testid={`nfse-${note.id}`}
      className="flex flex-col gap-2 rounded-xl border bg-card p-3.5"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium text-sm">
          {number ? t`NFS-e nº ${number}` : t`NFS-e sem número`}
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

      {note.rejections.length > 0 ? (
        <Alert variant="error">
          <AlertTitle>{t`O sistema nacional recusou a declaração`}</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {note.rejections.map((rejection) => (
                <li key={`${rejection.code}-${rejection.message}`}>
                  <span className="font-mono">{rejection.code}</span>
                  {': '}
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
        {canManage && note.source === 'linked' ? (
          <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
            {t`Desvincular`}
          </Button>
        ) : null}
      </div>
    </li>
  )
}
