import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import {
  DownloadIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  FileCodeIcon,
  RefreshCwIcon,
} from 'lucide-react'
import type { NfseDocument } from '@calibra-facil/contracts'
import { formatInstant } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@calibra-facil/ui/menu'
import { StatusLabel } from '@calibra-facil/ui/status-badge'

import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import { formatNationalTaxCode } from '@/features/settings/nfse/forms'

import { noteSituation, noteTitle, type NoteSituation } from './forms'
import {
  AccessKeyRow,
  EnvironmentBadge,
  RejectionList,
  SendProgress,
} from './nfse-parts'
import { NfseStatusBadge } from './nfse-status-badge'

export type NoteActions = {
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
  onIssueAgain?: () => void
  onLink?: () => void
}

export function isRemovable(note: NfseDocument): boolean {
  return (
    note.source === 'linked' ||
    note.status === 'DRAFT' ||
    (note.environment === 'restricted_production' && note.status !== 'SENT')
  )
}

export function removeLabel(note: NfseDocument): string {
  if (note.source === 'linked') return t`Desvincular`
  if (note.status === 'DRAFT') return t`Descartar`
  return t`Remover nota de teste`
}

export function NoAnswerNotice({
  note,
  action,
}: {
  note: NfseDocument
  action?: React.ReactNode
}) {
  return (
    <Alert variant="warning" data-slot="nfse-no-answer">
      <AlertTitle>{t`O envio não foi concluído`}</AlertTitle>
      <AlertDescription>
        <p className="text-foreground">{note.lastError}</p>
        <p>
          {t`A declaração está guardada. Enviar de novo manda a mesma declaração e nunca cria uma segunda nota.`}
        </p>
        {action}
      </AlertDescription>
    </Alert>
  )
}

export function HeldNotice({
  note,
  action,
}: {
  note: NfseDocument
  action?: React.ReactNode
}) {
  return (
    <Alert variant="warning" data-slot="nfse-held">
      <AlertTitle>
        {t`O número desta declaração pertence a outra nota`}
      </AlertTitle>
      <AlertDescription>
        <p className="text-foreground">
          {t`A série e o número foram usados por outro emissor do laboratório. A nota deste documento não foi emitida.`}
        </p>
        {note.heldNoteAccessKey ? (
          <div className="flex flex-col gap-1">
            <span className="text-xs">{t`Chave da nota encontrada`}</span>
            <AccessKeyRow
              accessKey={note.heldNoteAccessKey}
              label={t`a chave da nota encontrada`}
            />
          </div>
        ) : null}
        <ol className="flex list-decimal flex-col gap-1 ps-4">
          <li>
            {t`Escolha uma série usada só por este sistema.`}{' '}
            <Link
              to="/dashboard/settings/nfse"
              hash="emissao"
              className="rounded-sm text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t`Abrir as configurações da NFS-e`}
            </Link>
          </li>
          <li>{t`Depois, encerre este registro para liberar as linhas.`}</li>
        </ol>
        <p>
          {t`Enviar de novo consulta o sistema nacional outra vez; encerrar o registro libera as linhas, e só o proprietário ou um administrador pode fazer isso.`}
        </p>
        <Collapsible>
          <CollapsibleTrigger className="w-fit rounded-sm text-link text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            {t`Ver a resposta completa`}
          </CollapsibleTrigger>
          <CollapsiblePanel>
            <p className="pt-1.5 text-xs">{note.lastError}</p>
          </CollapsiblePanel>
        </Collapsible>
        {action}
      </AlertDescription>
    </Alert>
  )
}

export function RejectedNotice({
  note,
  action,
}: {
  note: NfseDocument
  action?: React.ReactNode
}) {
  const closed = noteSituation(note) === 'closed_without_note'
  return (
    <Alert variant={closed ? 'default' : 'error'} data-slot="nfse-rejected">
      <AlertTitle>
        {closed
          ? t`A declaração foi encerrada sem nota`
          : t`O sistema nacional recusou a declaração`}
      </AlertTitle>
      <AlertDescription>
        <RejectionList rejections={note.rejections} />
        <p>
          {closed
            ? t`Nenhuma nota foi criada. As linhas do documento estão livres para uma nova nota.`
            : t`Nenhuma nota foi criada. Corrija a causa e emita de novo: é uma nova declaração, com outro número.`}
        </p>
        {action}
      </AlertDescription>
    </Alert>
  )
}

function facts(
  note: NfseDocument,
  documentCustomerName: string | undefined,
): string {
  const parts: string[] = []
  if (note.nationalTaxCode) {
    const code = formatNationalTaxCode(note.nationalTaxCode)
    parts.push(t`Código ${code}`)
  }
  if (note.issuedAt) {
    const issuedAt = formatInstant(note.issuedAt, 'date')
    parts.push(t`Emitida em ${issuedAt}`)
  } else if (note.competenceDate) {
    const serviceDate = formatFinanceDate(note.competenceDate)
    parts.push(t`Serviço de ${serviceDate}`)
  }
  if (note.customerName && note.customerName !== documentCustomerName) {
    parts.push(note.customerName)
  }
  return parts.join(' · ')
}

function leadLine(situation: NoteSituation): string | null {
  if (situation === 'draft') {
    return t`Nada foi enviado ainda. Confira a declaração e confirme para emitir.`
  }
  if (situation === 'substituted') {
    return t`Esta nota foi substituída por outra, que cobre o mesmo serviço. As linhas continuam presas: vincule a nota substituta a este documento.`
  }
  return null
}

export function NfseNoteCard({
  note,
  currency,
  documentCustomerName,
  actions,
}: {
  note: NfseDocument
  currency: string
  documentCustomerName?: string
  actions: NoteActions
}) {
  const situation = noteSituation(note)
  const { canManage } = actions
  const hasNote =
    situation === 'authorized' ||
    situation === 'canceled' ||
    situation === 'substituted'
  const verifiedAt = note.verifiedAt
    ? formatInstant(note.verifiedAt, 'date')
    : null
  const canceledAt = note.canceledAt
    ? formatInstant(note.canceledAt, 'date')
    : null
  const outsidePortal =
    note.source === 'linked' &&
    situation === 'authorized' &&
    !note.verifiedAt &&
    !note.signatureVerified
  const importIsPrimary = outsidePortal && canManage && Boolean(note.accessKey)
  const canImport = canManage && Boolean(note.accessKey)
  const canCancel = canManage && note.status === 'AUTHORIZED'
  const removable = canManage && isRemovable(note)
  const removeInMenu = removable && note.status !== 'DRAFT'
  const menuHasItems =
    (canImport && !importIsPrimary) || canCancel || removeInMenu
  const lead = leadLine(situation)
  const fact = facts(note, documentCustomerName)
  const title = noteTitle(note)
  const retry =
    actions.onIssueAgain && canManage ? (
      <div>
        <Button type="button" size="sm" onClick={actions.onIssueAgain}>
          {t`Emitir de novo`}
        </Button>
      </div>
    ) : null

  return (
    <li
      data-testid={`nfse-${note.id}`}
      data-situation={situation}
      className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-xs/5 not-dark:bg-clip-padding"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-medium text-sm">{title}</h3>
            <NfseStatusBadge status={note.status} />
            {note.source === 'linked' ? (
              <Badge variant="outline">{t`Emitida fora do sistema`}</Badge>
            ) : null}
            {note.environment === 'restricted_production' ? (
              <EnvironmentBadge environment="restricted_production" />
            ) : null}
          </div>
          {fact ? (
            <p className="text-muted-foreground text-sm">{fact}</p>
          ) : null}
        </div>
        {note.serviceAmountCents === null ? null : (
          <p
            data-slot="nfse-amount"
            className="font-semibold text-base tabular-nums leading-6"
          >
            {formatFinanceMoney(note.serviceAmountCents, currency)}
          </p>
        )}
      </div>

      {lead ? <p className="text-muted-foreground text-sm">{lead}</p> : null}

      {situation === 'waiting' ? <SendProgress note={note} /> : null}
      {situation === 'no_answer' ? <NoAnswerNotice note={note} /> : null}
      {situation === 'held' ? <HeldNotice note={note} /> : null}
      {situation === 'rejected' || situation === 'closed_without_note' ? (
        <RejectedNotice note={note} action={retry} />
      ) : null}

      {note.accessKey ? <AccessKeyRow accessKey={note.accessKey} /> : null}

      {situation === 'authorized' ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {verifiedAt ? (
            <StatusLabel tone="ok" glyph="done">
              {t`Conferida em ${verifiedAt}`}
            </StatusLabel>
          ) : (
            <StatusLabel tone="neutral" glyph="open">
              {t`Não conferida`}
            </StatusLabel>
          )}
          {note.source === 'linked' &&
          note.hasXml &&
          !note.signatureVerified &&
          !note.verifiedAt ? (
            <Badge variant="warning">{t`Assinatura não verificada`}</Badge>
          ) : null}
        </div>
      ) : null}

      {outsidePortal ? (
        <p className="text-muted-foreground text-sm">
          {t`Fica fora do portal do cliente até ser conferida no sistema nacional.`}
        </p>
      ) : null}

      {situation === 'canceled' ? (
        <div className="flex flex-col gap-1 text-muted-foreground text-sm">
          {canceledAt ? <p>{t`Cancelada em ${canceledAt}.`}</p> : null}
          {note.cancelReason ? (
            <p>
              {t`Motivo do cancelamento:`} {note.cancelReason}
            </p>
          ) : null}
          <p>{t`As linhas desta nota estão livres para outra nota.`}</p>
          {retry}
        </div>
      ) : null}

      <div
        data-slot="nfse-actions"
        className="flex flex-wrap items-center gap-2 empty:hidden"
      >
        {canManage && situation === 'draft' ? (
          <Button type="button" size="sm" onClick={actions.onConfirm}>
            {t`Conferir e enviar`}
          </Button>
        ) : null}
        {canManage && situation === 'no_answer' ? (
          <Button
            type="button"
            size="sm"
            loading={actions.resending}
            onClick={actions.onResend}
          >
            <RefreshCwIcon />
            {t`Enviar de novo`}
          </Button>
        ) : null}
        {canManage && situation === 'held' ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={actions.onCloseHeld}
            >
              {t`Encerrar registro`}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={actions.resending}
              onClick={actions.onResend}
            >
              <RefreshCwIcon />
              {t`Enviar de novo`}
            </Button>
          </>
        ) : null}
        {importIsPrimary ? (
          <Button
            type="button"
            size="sm"
            loading={actions.importing}
            onClick={actions.onImport}
          >
            {t`Conferir no sistema nacional`}
          </Button>
        ) : null}
        {canManage && situation === 'substituted' && actions.onLink ? (
          <Button type="button" size="sm" onClick={actions.onLink}>
            {t`Vincular NFS-e`}
          </Button>
        ) : null}
        {note.hasPdf ? (
          <Button
            type="button"
            variant={
              situation === 'authorized' && !importIsPrimary
                ? 'default'
                : 'outline'
            }
            size="sm"
            disabled={actions.opening}
            onClick={() => actions.onOpenFile('pdf')}
          >
            <DownloadIcon />
            {t`Baixar DANFSe`}
          </Button>
        ) : null}
        {canManage && note.hasXml && !note.hasPdf && hasNote ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={actions.drawing}
            onClick={actions.onDrawDanfse}
          >
            {t`Gerar DANFSe`}
          </Button>
        ) : null}
        {note.hasXml ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={actions.opening}
            onClick={() => actions.onOpenFile('xml')}
          >
            <FileCodeIcon />
            {t`Baixar XML`}
          </Button>
        ) : null}
        {note.consultUrl ? (
          <Button
            variant="ghost"
            size="sm"
            render={
              // oxlint-disable-next-line jsx-a11y/anchor-has-content
              <a href={note.consultUrl} target="_blank" rel="noreferrer" />
            }
          >
            {t`Consulta pública`}
            <ExternalLinkIcon />
          </Button>
        ) : null}
        {removable && note.status === 'DRAFT' ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={actions.onRemove}
          >
            {removeLabel(note)}
          </Button>
        ) : null}
        {menuHasItems ? (
          <Menu>
            <MenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t`Mais ações da ${title}`}
                  loading={actions.importing && !importIsPrimary}
                />
              }
            >
              <EllipsisIcon />
            </MenuTrigger>
            <MenuPopup align="end">
              {canImport && !importIsPrimary ? (
                <MenuItem onClick={actions.onImport}>
                  {note.verifiedAt
                    ? t`Conferir de novo`
                    : t`Conferir no sistema nacional`}
                </MenuItem>
              ) : null}
              {canCancel ? (
                <MenuItem variant="destructive" onClick={actions.onCancelNote}>
                  {t`Cancelar nota`}
                </MenuItem>
              ) : null}
              {removeInMenu ? (
                <MenuItem variant="destructive" onClick={actions.onRemove}>
                  {removeLabel(note)}
                </MenuItem>
              ) : null}
            </MenuPopup>
          </Menu>
        ) : null}
      </div>
    </li>
  )
}
