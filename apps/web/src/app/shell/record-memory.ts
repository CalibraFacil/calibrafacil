import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import { createLocalStore } from './local-store'

export type RecordKind =
  | 'customer'
  | 'asset'
  | 'method'
  | 'job'
  | 'service'
  | 'serviceOrder'
  | 'standard'
  | 'nonConformance'
  | 'capa'
  | 'competence'

type RecordSection = {
  kind: RecordKind
  noun: MessageDescriptor
  staticSegments: readonly string[]
}

const RECORD_SECTIONS: Record<string, RecordSection> = {
  clients: {
    kind: 'customer',
    noun: msg`Cliente`,
    staticSegments: ['new', 'groups'],
  },
  assets: { kind: 'asset', noun: msg`Instrumento`, staticSegments: ['new'] },
  methods: {
    kind: 'method',
    noun: msg`Método`,
    staticSegments: ['new', 'from-template'],
  },
  jobs: { kind: 'job', noun: msg`Calibração`, staticSegments: ['new'] },
  services: { kind: 'service', noun: msg`Serviço`, staticSegments: ['new'] },
  'service-orders': {
    kind: 'serviceOrder',
    noun: msg`Ordem de serviço`,
    staticSegments: ['new'],
  },
  standards: {
    kind: 'standard',
    noun: msg`Padrão`,
    staticSegments: ['new', 'composition-profiles'],
  },
  nc: {
    kind: 'nonConformance',
    noun: msg`Não conformidade`,
    staticSegments: ['new'],
  },
  capa: { kind: 'capa', noun: msg`CAPA`, staticSegments: ['new'] },
  personnel: {
    kind: 'competence',
    noun: msg`Competência`,
    staticSegments: ['new'],
  },
}

export type RecordRef = {
  kind: RecordKind
  id: string
  path: string
}

export function recordRefFromPath(pathname: string): RecordRef | null {
  const [empty, root, section, id] = pathname.split('/')
  if (empty !== '' || root !== 'dashboard' || !section || !id) return null
  const entry = RECORD_SECTIONS[section]
  if (!entry || entry.staticSegments.includes(id)) return null
  return { kind: entry.kind, id, path: `/${root}/${section}/${id}` }
}

export function recordNoun(kind: RecordKind): string {
  for (const section of Object.values(RECORD_SECTIONS)) {
    if (section.kind === kind) return i18n._(section.noun)
  }
  return t`Registro`
}

export type RememberedRecord = RecordRef & {
  label: string | null
}

export type RecordMemory = {
  pinned: RememberedRecord[]
  recent: RememberedRecord[]
}

export const RECORD_MEMORY_LIMIT = 5

const RECORD_KINDS: ReadonlySet<string> = new Set(
  Object.values(RECORD_SECTIONS).map((section) => section.kind),
)

function isRecordKind(value: unknown): value is RecordKind {
  return typeof value === 'string' && RECORD_KINDS.has(value)
}

function parseRecord(value: unknown): RememberedRecord | null {
  if (!value || typeof value !== 'object') return null
  const kind = Reflect.get(value, 'kind')
  const id = Reflect.get(value, 'id')
  const path = Reflect.get(value, 'path')
  const label = Reflect.get(value, 'label')
  if (!isRecordKind(kind) || typeof id !== 'string') return null
  if (typeof path !== 'string' || !path.startsWith('/dashboard/')) return null
  return { kind, id, path, label: typeof label === 'string' ? label : null }
}

function parseList(value: unknown): RememberedRecord[] {
  if (!Array.isArray(value)) return []
  return value
    .map(parseRecord)
    .filter((record): record is RememberedRecord => record !== null)
    .slice(0, RECORD_MEMORY_LIMIT)
}

const EMPTY: RecordMemory = { pinned: [], recent: [] }

export function parseRecordMemory(raw: unknown): RecordMemory | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  return {
    pinned: parseList(Reflect.get(raw, 'pinned')),
    recent: parseList(Reflect.get(raw, 'recent')),
  }
}

const RECORD_MEMORY_PREFIX = 'calibra:shell:records:'

export function forgetRecordMemory() {
  recordMemoryStore.removeByPrefix(RECORD_MEMORY_PREFIX)
}

export const recordMemoryStore = createLocalStore<RecordMemory>({
  parse: parseRecordMemory,
  fallback: EMPTY,
})

export function recordMemoryKey(
  userId: string | null | undefined,
  organizationId: string | null | undefined,
): string | null {
  if (!userId || !organizationId) return null
  return `${RECORD_MEMORY_PREFIX}${userId}:${organizationId}`
}

function sameRecord(a: RecordRef, b: RecordRef) {
  return a.kind === b.kind && a.id === b.id
}

export function withVisit(
  memory: RecordMemory,
  record: RememberedRecord,
): RecordMemory {
  const previous = memory.recent.find((entry) => sameRecord(entry, record))
  const label = record.label ?? previous?.label ?? null
  return {
    pinned: memory.pinned.map((entry) =>
      sameRecord(entry, record) && label ? { ...entry, label } : entry,
    ),
    recent: [
      { ...record, label },
      ...memory.recent.filter((entry) => !sameRecord(entry, record)),
    ].slice(0, RECORD_MEMORY_LIMIT),
  }
}

export function withPinToggled(
  memory: RecordMemory,
  record: RememberedRecord,
): RecordMemory {
  const pinned = memory.pinned.some((entry) => sameRecord(entry, record))
  return {
    ...memory,
    pinned: pinned
      ? memory.pinned.filter((entry) => !sameRecord(entry, record))
      : [record, ...memory.pinned].slice(0, RECORD_MEMORY_LIMIT),
  }
}

export function isPinned(memory: RecordMemory, record: RecordRef): boolean {
  return memory.pinned.some((entry) => sameRecord(entry, record))
}
