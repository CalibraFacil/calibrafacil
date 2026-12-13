import { t } from '@lingui/core/macro'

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
    /** "3 documentos emitidos", already inflected for the count. */
    done: (count: number) => string
    /** "Não foi possível emitir 3 documentos.", already inflected. */
    failure: (count: number) => string
  },
  remain: 'selected' | 'queue' = 'selected',
) {
  const { ok, failed, total, firstError } = outcome
  const reason = firstError ? ` ${firstError}` : ''
  if (failed === 0) {
    toast.success(copy.done(ok))
  } else if (ok === 0) {
    toast.error(`${copy.failure(failed)}${reason}`)
  } else {
    toast.warning(
      remain === 'selected'
        ? failed === 1
          ? t`${ok} de ${total} concluídos; ${failed} falhou e segue selecionado.${reason}`
          : t`${ok} de ${total} concluídos; ${failed} falharam e seguem selecionados.${reason}`
        : failed === 1
          ? t`${ok} de ${total} concluídos; ${failed} falhou e segue na fila.${reason}`
          : t`${ok} de ${total} concluídos; ${failed} falharam e seguem na fila.${reason}`,
    )
  }
}
