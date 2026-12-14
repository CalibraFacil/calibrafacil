import { t } from '@lingui/core/macro'

import { toast } from '@calibra-facil/ui/toast-facade'

export type BulkOutcome<TId = number> = {
  total: number
  ok: number
  failed: number
  failedIds: TId[]
  firstError: string | null
}

const BULK_CONCURRENCY = 4

export async function runBulk<TId = number>(
  ids: ReadonlyArray<TId>,
  action: (id: TId) => Promise<unknown>,
  { concurrency = BULK_CONCURRENCY }: { concurrency?: number } = {},
): Promise<BulkOutcome<TId>> {
  const refused = new Map<TId, string | null>()
  let next = 0
  async function worker() {
    while (next < ids.length) {
      const index = next
      next += 1
      const id = ids[index]
      if (id === undefined) return
      try {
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

export function toastBulkOutcome<TId>(
  outcome: BulkOutcome<TId>,
  copy: {
    done: (count: number) => string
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
