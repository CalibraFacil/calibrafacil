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

/**
 * The quality chain of one event as one linked view (spec §3.7):
 * Origem → NC → Impacto → CAPA → Eficácia. Each node says where that step
 * stands and links to its record; the records link back to the chain. Built
 * only from existing reads: the NC's `job`, `capa` and `triggerSource`, the
 * standard named by its creation audit entry, the 7.10 customer notification
 * and the standard's recall.
 */

type ChainNodeId = 'source' | 'nc' | 'impact' | 'capa' | 'effectiveness'

/** Where a step of the chain stands. */
export type ChainNodeState =
  /** Done: the step happened and needs nothing more. */
  | 'done'
  /** The step the event waits on now. */
  | 'current'
  /** Not reached yet. */
  | 'pending'
  /** This event never needs the step. */
  | 'none'

export type ChainLink =
  | { kind: 'job'; id: string }
  | { kind: 'standard'; id: string }
  | { kind: 'nc'; id: string }
  | { kind: 'capa'; id: string }
  /** A tab of the record page the chain sits on. */
  | { kind: 'tab'; tab: string }

export type ChainNode = {
  id: ChainNodeId
  /** The step's name ("Origem", "Impacto"). */
  step: string
  /** What fills the step: a code, a name, "Sem CAPA". */
  title: string
  /** Codes and numbers are mono (spec §5). */
  mono: boolean
  /** One muted line under the title. */
  detail?: string
  /** A status badge (tone + text) when the step has a state machine. */
  status?: { label: string; tone: SignalTone }
  state: ChainNodeState
  /** The record the node opens; none for a step with no record. */
  link?: ChainLink
  /** This page's own record: marked, not linked. */
  self?: boolean
  /**
   * A step with nothing to open ("Sem CAPA", "Não se aplica"): not a row of
   * its own. The phrase ("sem CAPA vinculada") joins the one muted line of
   * absent steps; an empty phrase leaves the step out entirely (implied by
   * another one, e.g. no effectiveness check without a CAPA).
   */
  absent?: string
}

/**
 * The chain as a page shows it: the rows worth a line (a record to open, a
 * state to read), and one phrase per absent step for a single muted line.
 * This page's own step is neither: its facts are the page.
 */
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

/**
 * The reference standard an NC was opened for. The NC row has no standard
 * column; the API records it in the creation audit entry of a standard recall
 * (`changes.initial.standardId`), so it is read from there.
 */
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

/** The standard a recall NC came from, as the chain shows it. */
type ChainStandard = {
  id: number
  name: string
  serialNumber: string | null
}

export type NcChainInput = {
  nc: Pick<
    NonConformanceDetail,
    | 'id'
    | 'ncNumber'
    | 'type'
    | 'status'
    | 'disposition'
    | 'triggerSource'
    | 'job'
    | 'capa'
  >
  /** The NC's standard (recall NCs only), when known. */
  standard?: ChainStandard | null
  /** The standard's id from the audit log, when the standard is not loaded. */
  standardId?: number | null
  /** The 7.10 notification of an out-of-tolerance NC on a calibration. */
  ootNotification?: Pick<OotNotification, 'status'> | null
  /** The recall campaign of the NC's standard. */
  recall?: Pick<StandardRecall, 'ncId' | 'status' | 'counts'> | null
  /** "Now", for whether the CAPA is late. */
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
      link: { kind: 'job', id: String(nc.job.id) },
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
        ? { link: { kind: 'standard', id: String(standardId) } }
        : {}),
    }
  }
  return {
    id: 'source',
    step: i18n._(STEP.source),
    title: t`Registro manual`,
    mono: false,
    // The NC's type is a property of the record page, not repeated here.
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
    // Without one, the status badge already says "Sem disposição".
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
    ...(self ? { self: true } : { link: { kind: 'nc', id: String(nc.id) } }),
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
      detail: t`Só um resultado fora de tolerância exige avaliar o impacto (7.10).`,
      state: 'none',
      absent: t`impacto 7.10 não se aplica`,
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
                id: String(input.standard?.id ?? input.standardId),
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
      // The notifications exist only once the recall is sent.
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
              id: String(input.standard?.id ?? input.standardId),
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
    detail: t`Aviso 7.10 e avaliação de impacto`,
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
    ...(self
      ? { self: true }
      : { link: { kind: 'capa', id: String(capa.id) } }),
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
      // Implied by the absent CAPA.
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
    // A failed check sends the CAPA back to implementation (§8.7.1 e).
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
    // The CAPA's own status says it; nothing to open yet.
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

/** The chain of an NC record (the NC is this page: marked, not linked). */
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

/**
 * The chain of a CAPA record. A CAPA links its NCs (`linkedNCs`); its origin
 * is its own `source` (audit, complaint, NC detection) and reference.
 */
export function buildCapaChain(
  capa: Pick<
    CapaDetail,
    | 'id'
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
  // A reference that names a linked NC is that NC's row: said once.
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
    // Opened from an NC that is linked: the NC row is the origin.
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
        // The NC's description is its own page's (and the CAPA's own
        // description says the problem): not repeated in the chain.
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
        link: { kind: 'nc', id: String(first.id) },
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
