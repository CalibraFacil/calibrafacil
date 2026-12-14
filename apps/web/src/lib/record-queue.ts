const STORAGE_KEY = 'calibra.record-queue'

export type RecordQueue = {
  kind: string
  label: string
  ids: readonly string[]
}

export type RecordQueuePosition = {
  label: string
  index: number
  total: number
  previousId: string | null
  nextId: string | null
}

let memory: RecordQueue | null = null

function isRecordQueue(value: unknown): value is RecordQueue {
  if (typeof value !== 'object' || value === null) return false
  if (!('kind' in value) || typeof value.kind !== 'string') return false
  if (!('label' in value) || typeof value.label !== 'string') return false
  if (!('ids' in value) || !Array.isArray(value.ids)) return false
  return value.ids.every((id) => typeof id === 'string')
}

function readStored(): RecordQueue | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(STORAGE_KEY)
    if (!raw) return memory
    const parsed: unknown = JSON.parse(raw)
    return isRecordQueue(parsed) ? parsed : memory
  } catch {
    return memory
  }
}

export function rememberRecordQueue(queue: RecordQueue): void {
  memory = { ...queue, ids: [...queue.ids] }
  try {
    globalThis.sessionStorage?.setItem(STORAGE_KEY, JSON.stringify(memory))
  } catch {}
}

export function forgetRecordQueue(): void {
  memory = null
  try {
    globalThis.sessionStorage?.removeItem(STORAGE_KEY)
  } catch {}
}

export function recordQueuePosition(
  queue: RecordQueue | null,
  kind: string,
  id: string,
): RecordQueuePosition | null {
  if (!queue || queue.kind !== kind || queue.ids.length < 2) return null
  const index = queue.ids.indexOf(id)
  if (index === -1) return null
  return {
    label: queue.label,
    index,
    total: queue.ids.length,
    previousId: queue.ids[index - 1] ?? null,
    nextId: queue.ids[index + 1] ?? null,
  }
}

export function readRecordQueuePosition(
  kind: string,
  id: string,
): RecordQueuePosition | null {
  return recordQueuePosition(readStored(), kind, id)
}
