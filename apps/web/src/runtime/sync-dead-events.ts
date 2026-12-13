import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

import type {
  LocalBlockedOutboxEvent,
  LocalDeadOutboxEvent,
} from '@calibra-facil/contracts'
import {
  type OutboxFailureCode,
  isKnownOutboxRejectionCode,
} from '@calibra-facil/contracts/outbox-rejections'
import {
  type RetiredSyncEntityType,
  type SyncCommandEntityType,
  syncOperationLabel,
} from '@calibra-facil/contracts/sync-protocol'
import { translateUiText } from '@calibra-facil/shared/ui-text'

/**
 * How the desktop presents an event the cloud refused for good.
 *
 * The cloud answers with a code (`STANDARD_EXPIRED`) and an English message
 * written for logs. The person looking at the queue is a technician or a quality
 * manager: they get the reason in their words, and the cloud's own message
 * stays underneath as detail for support.
 */

const GENERIC_REASON = msg`A nuvem recusou esta alteração e ela não será reenviada sozinha.`

/**
 * Why the cloud (or the desktop itself) refused an event, by code. Typed against the
 * decision tables of the contract (`OutboxFailureCode`): a code that does not exist
 * cannot be given a reason. A code without one (the transient ones, a code of a newer
 * cloud) reads as the generic reason.
 */
const REASONS: Partial<Record<OutboxFailureCode, MessageDescriptor>> = {
  UNSUPPORTED_SYNC_OPERATION: msg`A nuvem não reconhece este tipo de alteração, provavelmente feita por uma versão antiga do aplicativo.`,
  STATUS_PAYLOAD_MISMATCH: msg`O status informado por esta alteração não é o que a calibração assume na nuvem.`,
  INVALID_DESKTOP_EVENT_PAYLOAD: msg`Os dados desta alteração estão incompletos ou inválidos para a nuvem.`,
  INVALID_SYNC_COMMAND: msg`Esta alteração não está no formato que a nuvem aceita. Atualize o aplicativo e, se persistir, descarte-a.`,
  INVALID_STANDARD_SNAPSHOT: msg`O registro dos padrões usados nesta calibração está incompleto.`,
  COMPILED_METHOD_SNAPSHOT_INVALID: msg`O método de calibração salvo com esta execução não é válido para a nuvem.`,
  CALIBRATION_RECORD_INCOMPLETE: msg`O registro desta calibração está incompleto.`,
  OFFICIAL_EXECUTION_FAILED: msg`A nuvem não conseguiu reproduzir o cálculo desta execução.`,
  DOMAIN_VALIDATION_FAILED: msg`A nuvem recusou esta alteração por uma regra de validação.`,
  TAG_ALREADY_EXISTS: msg`A etiqueta (tag) deste instrumento já está em uso na nuvem.`,
  ASSET_NOT_FOUND: msg`O instrumento desta calibração não foi encontrado na nuvem.`,
  ASSET_SPECIFICATION_MISSING: msg`O instrumento não tem as especificações necessárias para esta calibração.`,
  REMOTE_ENTITY_NOT_FOUND: msg`O registro ao qual esta alteração se refere não existe mais na nuvem.`,
  SYNC_PERMISSION_DENIED: msg`Seu perfil de acesso não permite esta operação na nuvem, mesmo online. Peça a um gestor para fazê-la, ou reenvie depois que o perfil for alterado.`,
  SYNC_ATTACHMENT_TYPE_NOT_ALLOWED: msg`Este tipo de arquivo não é aceito como anexo. Use foto (JPEG, PNG, WebP, HEIC), PDF ou texto.`,
  SYNC_ATTACHMENT_TOO_LARGE: msg`O arquivo deste anexo é maior que o limite de 25 MB.`,
  SYNC_ATTACHMENT_INTEGRITY_FAILED: msg`O arquivo enviado não confere com o anexo registrado neste computador. Reenvie o anexo.`,
  SYNC_ATTACHMENT_UPLOAD_UNSUPPORTED: msg`Esta versão do aplicativo não envia arquivos de anexo. Atualize o aplicativo e reenvie o anexo.`,
  ATTACHMENT_FILE_MISSING: msg`O arquivo deste anexo não está mais neste computador, então não pode ser enviado.`,
  ATTACHMENT_FILE_CHANGED: msg`O arquivo deste anexo foi alterado depois de registrado e não corresponde mais ao que foi capturado.`,
  ATTACHMENT_UPLOAD_REJECTED: msg`A nuvem recusou o envio do arquivo deste anexo.`,
  PUSH_REQUEST_REJECTED: msg`A nuvem recusou o envio desta alteração mesmo sozinha (por exemplo, por ser grande demais ou estar malformada). As demais alterações seguiram normalmente. Atualize o aplicativo e, se persistir, descarte-a.`,
  INVALID_STATUS_TRANSITION: msg`Na nuvem, a calibração está em um status que não permite esta alteração.`,
  STANDARD_EXPIRED: msg`Um padrão usado nesta calibração está com o certificado vencido.`,
  STANDARD_NOT_ACTIVE: msg`Um padrão usado nesta calibração está inativo.`,
  STANDARD_SCOPE_MISMATCH: msg`Um padrão usado nesta calibração não existe ou está fora do escopo do laboratório na nuvem.`,
  STANDARD_CERTIFIED_VALUES_MISSING: msg`Um padrão usado nesta calibração não tem valores certificados registrados.`,
  STANDARD_BACKDATE_REASON_REQUIRED: msg`O certificado de um padrão venceu depois da data da calibração: é preciso justificar o registro retroativo.`,
  TECHNICIAN_COMPETENCE_MISSING: msg`O técnico da calibração não tem competência ativa para este tipo de instrumento.`,
}

/**
 * The entity types of the push protocol's commands and of the retired ones an upgraded
 * outbox may still hold, in the words of the person at the queue.
 */
const ENTITY_LABELS: Record<
  SyncCommandEntityType | RetiredSyncEntityType,
  MessageDescriptor
> = {
  asset: msg`Instrumento`,
  attachment: msg`Anexo`,
  calibration_job: msg`Calibração`,
  customer: msg`Cliente`,
  non_conformance: msg`Não conformidade`,
  service_order: msg`Ordem de serviço`,
  service_order_execution: msg`Execução da OS`,
  service_order_quote: msg`Orçamento da OS`,
  service_order_delivery_document: msg`Documento de entrega`,
  certificate_draft: msg`Certificado`,
}

function entityLabel(entityType: string | null): string | undefined {
  if (entityType === null) return undefined
  const label = Object.entries(ENTITY_LABELS).find(
    ([candidate]) => candidate === entityType,
  )?.[1]
  return label ? i18n._(label) : undefined
}

/** The label of a sync operation, in the active language. */
function operationLabel(operation: string | null): string | undefined {
  const label = syncOperationLabel(operation)
  return label === undefined ? undefined : translateUiText(label)
}

function reasonFor(code: string | null): string | undefined {
  if (code === null || !isKnownOutboxRejectionCode(code)) return undefined
  const reason = REASONS[code]
  return reason ? i18n._(reason) : undefined
}

function lookup(
  table: ReadonlyArray<readonly [string, MessageDescriptor]>,
  key: string | null,
) {
  if (key === null) return undefined
  const reason = table.find(([candidate]) => candidate === key)?.[1]
  return reason ? i18n._(reason) : undefined
}

export type DeadEventDescription = {
  title: string
  /** Why the cloud refused it, in pt-BR. */
  reason: string
  /** The cloud's own message, for support. */
  detail: string | null
}

export function describeDeadEvent(
  event: LocalDeadOutboxEvent,
): DeadEventDescription {
  const entity = entityLabel(event.entityType) ?? event.entityType
  const operation = operationLabel(event.operation) ?? event.operation

  return {
    title: t`${entity} · ${operation}`,
    reason: reasonFor(event.errorCode) ?? i18n._(GENERIC_REASON),
    detail: event.errorMessage,
  }
}

export type DeadEventDiscardWarning = {
  title: string
  description: string
  confirmLabel: string
  /** The event carries calibration readings. */
  regulated: boolean
}

/**
 * What to say before a dead event is thrown away. Discarding an execution is
 * not like discarding an edit: the readings were taken at the bench and the
 * cloud will never receive them, so the person must know they now live only on
 * this computer.
 */
export function getDeadEventDiscardWarning(
  event: LocalDeadOutboxEvent,
): DeadEventDiscardWarning {
  if (event.regulated) {
    return {
      title: t`Descartar as leituras desta calibração?`,
      description: t`As leituras ficam salvas somente neste computador e não serão enviadas à nuvem: a calibração não poderá ser concluída com elas. Se o problema puder ser corrigido (por exemplo, renovando o padrão vencido), use "Tentar novamente" em vez de descartar. O descarte fica registrado neste computador.`,
      confirmLabel: t`Descartar mesmo assim`,
      regulated: true,
    }
  }

  return {
    title: t`Descartar esta alteração?`,
    description: t`O registro local permanece neste computador, mas esta alteração sai da fila e não será enviada à nuvem. O descarte fica registrado neste computador.`,
    confirmLabel: t`Descartar`,
    regulated: false,
  }
}

const BLOCKER_STATUS_REASONS: ReadonlyArray<
  readonly [string, MessageDescriptor]
> = [
  ['dead', msg`foi recusada pela nuvem e precisa de uma decisão`],
  ['conflict', msg`está em conflito e precisa de uma decisão`],
  [
    'discarded',
    msg`foi descartada e o registro nunca chegou à nuvem, então esta alteração não pode ser aplicada`,
  ],
]

export type BlockedEventDescription = {
  title: string
  /** Why it is not being sent, in pt-BR. */
  reason: string
}

/**
 * An event that is not sent because another one it depends on (an earlier edit of the same
 * record, or the record's parent) was refused or is in conflict. It leaves the queue by itself
 * once that one is resolved; it can also be discarded here.
 */
export function describeBlockedEvent(
  event: LocalBlockedOutboxEvent,
): BlockedEventDescription {
  const entity = entityLabel(event.entityType) ?? event.entityType
  const operation = operationLabel(event.operation) ?? event.operation
  const blockerOperation =
    operationLabel(event.blockedByOperation) ?? t`Uma alteração`
  const blockerEntity = entityLabel(event.blockedByEntityType) ?? t`registro`
  const blockerStatus =
    lookup(BLOCKER_STATUS_REASONS, event.blockedByStatus) ??
    t`precisa de uma decisão`

  return {
    title: t`${entity} · ${operation}`,
    reason: t`Aguardando outra alteração: ${blockerOperation} (${blockerEntity}) ${blockerStatus}. Esta alteração será enviada assim que ela for resolvida.`,
  }
}

export function getBlockedEventsBannerLabel(count: number | undefined) {
  if (count === undefined || count <= 0) return null

  return plural(count, {
    0: '0 alterações aguardam outra que precisa de decisão.',
    one: '# alteração aguarda outra que precisa de decisão.',
    other: '# alterações aguardam outra que precisa de decisão.',
  })
}

export function getDeadEventsBannerLabel(count: number | undefined) {
  if (count === undefined || count <= 0) return null

  return plural(count, {
    0: '0 alterações foram recusadas pela nuvem e não serão reenviadas.',
    one: '# alteração foi recusada pela nuvem e não será reenviada.',
    other: '# alterações foram recusadas pela nuvem e não serão reenviadas.',
  })
}
