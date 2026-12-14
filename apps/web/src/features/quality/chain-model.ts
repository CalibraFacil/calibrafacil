import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import type {
  CapaDetail,
  CorrectiveActionRow,
  NonConformanceAuditLogEntry,
  NonConformanceDetail,
  OotNotification,
  StandardRecall,
} from '@calibra-facil/contracts'
import {
  CORRECTIVE_ACTION_STATUS,
  isCapaOverdue,
  NON_CONFORMANCE_STATUS,
  OOT_NOTIFICATION_STATUS,
  STANDARD_RECALL_STATUS,
} from '@calibra-facil/schemas/machines'
import { formatCalendarDate, formatLocale } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import {
  CAPA_SOURCE_LABELS,
  labelOf,
  capaStatusTone,
  NC_DISPOSITION_LABELS,
  ncStatusTone,
} from '@/features/quality/labels'

type ChainNodeId = 'source' | 'nc' | 'impact' | 'capa' | 'effectiveness'

export type ChainNodeState = 'done' | 'current' | 'pending' | 'none'

export type ChainLink =
  | { kind: 'job'; id: string }
  | { kind: 'standard'; id: string }
  | { kind: 'nc'; id: string }
  | { kind: 'capa'; id: string }
  | { kind: 'tab'; tab: string }

export type ChainNode = {
  id: ChainNodeId
  step: string
  title: string
  mono: boolean
  detail?: string
  status?: { label: string; tone: SignalTone }
  state: ChainNodeState
  link?: ChainLink
  self?: boolean
  absent?: string
}

export function splitChain(nodes: ReadonlyArray<ChainNode>): {
  rows: ChainNode[]
  absent: string[]
} {
  return {
    rows: nodes.filter((node) => !node.self && node.absent === undefined),
    absent: nodes
      .filter((node) => !node.self && node.absent)
      .map((node) => node.absent ?? ''),
  }
}

const STEP = {
  source: msg`Origem`,
  nc: msg`NC`,
  impact: msg`Impacto`,
  capa: msg`CAPA`,
  effectiveness: msg`Eficácia`,
} as const satisfies Record<ChainNodeId, MessageDescriptor>

export function standardIdFromAuditLog(
  entries: ReadonlyArray<
    Pick<NonConformanceAuditLogEntry, 'action' | 'changes'>
  >,
): number | null {
  for (const entry of entries) {
    if (entry.action !== 'create') continue
    const changes: unknown = entry.changes
    if (typeof changes !== 'object' || changes === null) continue
    const initial: unknown = Reflect.get(changes, 'initial')
    if (typeof initial !== 'object' || initial === null) continue
    const standardId: unknown = Reflect.get(initial, 'standardId')
    if (
      typeof standardId === 'number' &&
      Number.isInteger(standardId) &&
      standardId > 0
    ) {
      return standardId
    }
  }
  return null
}

type ChainStandard = {
  id: number
  publicId?: string
  name: string
  serialNumber: string | null
}

export type NcChainInput = {
  nc: Pick<
    NonConformanceDetail,
    | 'id'
    | 'publicId'
    | 'ncNumber'
    | 'type'
    | 'status'
    | 'disposition'
    | 'triggerSource'
    | 'job'
    | 'capa'
  >
  standard?: ChainStandard | null
  standardId?: number | null
  ootNotification?: Pick<OotNotification, 'status'> | null
  recall?: Pick<StandardRecall, 'ncId' | 'status' | 'counts'> | null
  now?: Date
}

function sourceNode(input: NcChainInput): ChainNode {
  const { nc } = input
  if (nc.job) {
    return {
      id: 'source',
      step: i18n._(STEP.source),
      title: nc.job.jobId,
      mono: true,
      detail:
        nc.triggerSource === 'as_found_verdict'
          ? t`Calibração · fora de tolerância (como encontrado)`
          : t`Calibração`,
      state: 'done',
      link: { kind: 'job', id: nc.job.publicId },
    }
  }
  if (nc.triggerSource === 'standard_recall') {
    const standardId = input.standard?.id ?? input.standardId ?? null
    const serialNumber = input.standard?.serialNumber
    return {
      id: 'source',
      step: i18n._(STEP.source),
      title: input.standard?.name ?? t`Padrão de referência`,
      mono: false,
      detail: serialNumber
        ? t`Padrão · nº de série ${serialNumber}`
        : t`Padrão fora de tolerância`,
      state: 'done',
      ...(standardId
        ? {
            link: {
              kind: 'standard',
              id: input.standard?.publicId ?? String(standardId),
            },
          }
        : {}),
    }
  }
  return {
    id: 'source',
    step: i18n._(STEP.source),
    title: t`Registro manual`,
    mono: false,
    state: 'done',
  }
}

function ncNode(input: NcChainInput, self: boolean): ChainNode {
  const { nc } = input
  const disposition = labelOf(NC_DISPOSITION_LABELS, nc.disposition)
  const dispositionLower = disposition?.toLocaleLowerCase(formatLocale()) ?? ''
  return {
    id: 'nc',
    step: i18n._(STEP.nc),
    title: nc.ncNumber,
    mono: true,
    ...(disposition
      ? {
          detail: t`Disposição: ${dispositionLower}`,
        }
      : {}),
    status: {
      label:
        nc.status === 'open'
          ? t`Sem disposição`
          : NON_CONFORMANCE_STATUS.label(nc.status),
      tone: ncStatusTone(nc),
    },
    state: nc.status === 'resolved' ? 'done' : 'current',
    ...(self ? { self: true } : { link: { kind: 'nc', id: nc.publicId } }),
  }
}

function impactNode(input: NcChainInput): ChainNode {
  const { nc } = input
  const base = {
    id: 'impact',
    step: i18n._(STEP.impact),
    mono: false,
  } as const
  if (nc.type !== 'out_of_tolerance') {
    return {
      ...base,
      title: t`Não se aplica`,
      detail: t`Só um resultado fora de tolerância exige avaliar o impacto.`,
      state: 'none',
      absent: t`avaliação de impacto não se aplica`,
    }
  }
  if (nc.triggerSource === 'standard_recall') {
    const recall =
      input.recall && input.recall.ncId === nc.id ? input.recall : null
    if (!recall) {
      return {
        ...base,
        title: t`Recall do padrão`,
        detail: t`Avalie os certificados emitidos com o padrão.`,
        state: 'current',
        ...(input.standard?.id || input.standardId
          ? {
              link: {
                kind: 'standard',
                id:
                  input.standard?.publicId ??
                  String(input.standard?.id ?? input.standardId),
              },
            }
          : {}),
      }
    }
    const { counts } = recall
    const acknowledged = counts.acknowledged
    const total = counts.total
    return {
      ...base,
      title: t`Recall do padrão`,
      detail:
        recall.status === 'SENT'
          ? t`${acknowledged} de ${total} clientes confirmaram`
          : t`Avalie os certificados afetados e envie o recall.`,
      status: {
        label: STANDARD_RECALL_STATUS.label(recall.status),
        tone: STANDARD_RECALL_STATUS.tone(recall.status),
      },
      state:
        recall.status === 'SENT' && counts.acknowledged >= counts.total
          ? 'done'
          : 'current',
      ...(input.standard?.id || input.standardId
        ? {
            link: {
              kind: 'standard',
              id:
                input.standard?.publicId ??
                String(input.standard?.id ?? input.standardId),
            },
          }
        : {}),
    }
  }
  const notification = input.ootNotification
  if (!notification) {
    return {
      ...base,
      title: t`Notificação ao cliente`,
      detail: t`Nenhuma notificação gerada.`,
      state: nc.status === 'resolved' ? 'none' : 'pending',
      link: { kind: 'tab', tab: 'impact' },
    }
  }
  return {
    ...base,
    title: t`Notificação ao cliente`,
    detail: t`Aviso ao cliente e avaliação de impacto`,
    status: {
      label: OOT_NOTIFICATION_STATUS.label(notification.status),
      tone: OOT_NOTIFICATION_STATUS.tone(notification.status),
    },
    state: notification.status === 'ACKNOWLEDGED' ? 'done' : 'current',
    link: { kind: 'tab', tab: 'impact' },
  }
}

type ChainCapa = Pick<
  CorrectiveActionRow,
  | 'id'
  | 'publicId'
  | 'capaNumber'
  | 'status'
  | 'dueDate'
  | 'verifiedAt'
  | 'effectivenessConfirmed'
>

function capaNode(
  capa: ChainCapa | null,
  ncResolved: boolean,
  self: boolean,
  overdue: boolean,
): ChainNode {
  const base = { id: 'capa', step: i18n._(STEP.capa) } as const
  if (!capa) {
    return {
      ...base,
      title: t`Sem CAPA`,
      mono: false,
      detail: ncResolved
        ? t`A NC foi tratada sem ação corretiva.`
        : t`Escale para CAPA se a causa precisar de ação corretiva.`,
      state: ncResolved ? 'none' : 'pending',
      absent: ncResolved ? t`tratada sem CAPA` : t`sem CAPA vinculada`,
    }
  }
  const dueDate = capa.dueDate ? formatCalendarDate(capa.dueDate, 'date') : null
  const due = dueDate
    ? overdue
      ? t`Prazo ${dueDate} · atrasada`
      : t`Prazo ${dueDate}`
    : t`Sem prazo definido`
  return {
    ...base,
    title: capa.capaNumber,
    mono: true,
    detail: due,
    status: {
      label: CORRECTIVE_ACTION_STATUS.label(capa.status),
      tone: capaStatusTone(capa.status, overdue),
    },
    state: capa.status === 'CLOSED' ? 'done' : 'current',
    ...(self ? { self: true } : { link: { kind: 'capa', id: capa.publicId } }),
  }
}

function effectivenessNode(capa: ChainCapa | null): ChainNode {
  const base = {
    id: 'effectiveness',
    step: i18n._(STEP.effectiveness),
    mono: false,
  } as const
  if (!capa) {
    return {
      ...base,
      title: t`Não se aplica`,
      detail: t`Sem CAPA, sem verificação.`,
      state: 'none',
      absent: '',
    }
  }
  if (capa.verifiedAt && capa.effectivenessConfirmed === true) {
    const verifiedOn = formatCalendarDate(capa.verifiedAt, 'date')
    return {
      ...base,
      title: t`Eficaz`,
      detail: t`Verificada em ${verifiedOn}`,
      status: { label: t`Confirmada`, tone: 'ok' },
      state: 'done',
    }
  }
  if (
    capa.status === 'IMPLEMENTATION' &&
    capa.effectivenessConfirmed === false
  ) {
    return {
      ...base,
      title: t`Não eficaz`,
      detail: t`A CAPA voltou para implementação.`,
      status: { label: t`Reprovada`, tone: 'critical' },
      state: 'current',
    }
  }
  return {
    ...base,
    title: t`Aguardando verificação`,
    detail: t`Verificada depois da implementação.`,
    state: 'pending',
    absent: '',
  }
}

function isOverdue(capa: ChainCapa | null, now: Date): boolean {
  if (!capa) return false
  return isCapaOverdue(
    {
      status: capa.status,
      dueDate: capa.dueDate ? new Date(capa.dueDate) : null,
    },
    now,
  )
}

export function buildNcChain(input: NcChainInput): ChainNode[] {
  const capa = input.nc.capa
  const overdue = isOverdue(capa, input.now ?? new Date())
  return [
    sourceNode(input),
    ncNode(input, true),
    impactNode(input),
    capaNode(capa, input.nc.status === 'resolved', false, overdue),
    effectivenessNode(capa),
  ]
}

export function buildCapaChain(
  capa: Pick<
    CapaDetail,
    | 'id'
    | 'publicId'
    | 'capaNumber'
    | 'status'
    | 'dueDate'
    | 'verifiedAt'
    | 'effectivenessConfirmed'
    | 'source'
    | 'sourceReference'
    | 'linkedNCs'
    | 'isOverdue'
  >,
): ChainNode[] {
  const [first, ...rest] = capa.linkedNCs
  const referenceIsLinkedNc = capa.linkedNCs.some(
    (nc) => nc.ncNumber === capa.sourceReference?.trim(),
  )
  const source: ChainNode = {
    id: 'source',
    step: i18n._(STEP.source),
    title: labelOf(CAPA_SOURCE_LABELS, capa.source) ?? capa.source,
    mono: false,
    ...(capa.sourceReference && !referenceIsLinkedNc
      ? { detail: capa.sourceReference }
      : {}),
    state: 'done',
    ...(capa.source === 'nc_detection' && first ? { absent: '' } : {}),
  }
  const ncStatus = first ? NON_CONFORMANCE_STATUS.parse(first.status) : null
  const linkedCount = capa.linkedNCs.length
  const restNumbers = rest.map((item) => item.ncNumber).join(', ')
  const nc: ChainNode = first
    ? {
        id: 'nc',
        step: rest.length > 0 ? t`NCs (${linkedCount})` : i18n._(STEP.nc),
        title: first.ncNumber,
        mono: true,
        ...(rest.length > 0 ? { detail: t`e ${restNumbers}` } : {}),
        ...(ncStatus
          ? {
              status: {
                label:
                  ncStatus === 'open'
                    ? t`Sem disposição`
                    : NON_CONFORMANCE_STATUS.label(ncStatus),
                tone: ncStatusTone({ status: ncStatus }),
              },
            }
          : {}),
        state: ncStatus === 'resolved' ? 'done' : 'current',
        link: { kind: 'nc', id: first.publicId },
      }
    : {
        id: 'nc',
        step: i18n._(STEP.nc),
        title: t`Sem NC vinculada`,
        mono: false,
        detail: t`A CAPA foi aberta direto da origem.`,
        state: 'none',
        absent: t`sem NC vinculada`,
      }
  return [
    source,
    nc,
    capaNode(capa, false, true, capa.isOverdue === true),
    effectivenessNode(capa),
  ]
}
