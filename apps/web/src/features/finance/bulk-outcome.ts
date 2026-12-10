import { toast } from '@calibra-facil/ui/toast-facade'

export type BulkOutcome = {
  total: number
  ok: number
  failed: number
  /** The ids whose request was refused, in the order they were given. */
  failedIds: number[]
  /** The message of the first refusal, when it carried one. */
  firstError: string | null
}

/** Requests in flight at once: a long selection must not flood the API (or the ERP). */
const BULK_CONCURRENCY = 4

/**
 * Runs one request per id with a small concurrency limit and reports which were
 * accepted (none throws, and none toasts: the caller raises one outcome toast).
 */
export async function runBulk(
  ids: ReadonlyArray<number>,
  action: (id: number) => Promise<unknown>,
  { concurrency = BULK_CONCURRENCY }: { concurrency?: number } = {},
): Promise<BulkOutcome> {
  const refused = new Map<number, string | null>()
  let next = 0
  async function worker() {
    while (next < ids.length) {
      const index = next
      next += 1
      const id = ids[index]
      if (id === undefined) return
      try {
        // Sequential per worker on purpose: the pool bounds the concurrency.
        // oxlint-disable-next-line no-await-in-loop
        await action(id)
      } catch (error) {
        refused.set(id, error instanceof Error ? error.message : null)
      }
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, ids.length) }, worker),
  )
  const failedIds = ids.filter((id) => refused.has(id))
  const firstError =
    failedIds.map((id) => refused.get(id) ?? null).find(Boolean) ?? null
  return {
    total: ids.length,
    ok: ids.length - failedIds.length,
    failed: failedIds.length,
    failedIds,
    firstError,
  }
}

/**
 * One toast by outcome: green only when everything went through, a warning when
 * some did, an error when none did. `remain` says where the refused ones are:
 * still selected (the page reselects them) or still in the queue.
 */
export function toastBulkOutcome(
  outcome: BulkOutcome,
  copy: {
    /** "documento emitido" / "documentos emitidos". */
    done: readonly [string, string]
    /** Subject of the failure: "documento" / "documentos". */
    noun: readonly [string, string]
    /** "Não foi possível emitir". */
    failure: string
  },
  remain: 'selected' | 'queue' = 'selected',
) {
  const { ok, failed, total, firstError } = outcome
  const reason = firstError ? ` ${firstError}` : ''
  if (failed === 0) {
    toast.success(`${ok} ${ok === 1 ? copy.done[0] : copy.done[1]}`)
  } else if (ok === 0) {
    toast.error(
      `${copy.failure} ${failed} ${failed === 1 ? copy.noun[0] : copy.noun[1]}.${reason}`,
    )
  } else {
    const where =
      remain === 'selected'
        ? failed === 1
          ? 'segue selecionado'
          : 'seguem selecionados'
        : failed === 1
          ? 'segue na fila'
          : 'seguem na fila'
    toast.warning(
      `${ok} de ${total} concluídos; ${failed} ${failed === 1 ? 'falhou' : 'falharam'} e ${where}.${reason}`,
    )
  }
}
