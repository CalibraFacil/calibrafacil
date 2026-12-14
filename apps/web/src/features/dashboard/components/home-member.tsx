import { HistoryIcon, SearchIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import { EmptyState } from '@calibra-facil/ui/empty'

import { NavAnchor } from '@/app/shell/nav-anchor'
import { useLocalStore } from '@/app/shell/local-store'
import {
  isPinned,
  recordMemoryKey,
  recordMemoryStore,
  recordNoun,
  type RememberedRecord,
} from '@/app/shell/record-memory'
import { useCommandPalette } from '@/features/command-palette/command-context'

function recordLabel(record: RememberedRecord) {
  return record.label ?? `${recordNoun(record.kind)} ${record.id}`
}

export function MemberRecords({
  userId,
  organizationId,
}: {
  userId: string | undefined
  organizationId: string
}) {
  const palette = useCommandPalette()
  const key =
    recordMemoryKey(userId, organizationId) ?? 'calibra:shell:records:anonymous'
  const memory = useLocalStore(recordMemoryStore, key)
  const recent = memory.recent.filter((record) => !isPinned(memory, record))
  const records = [...memory.pinned, ...recent]

  return (
    <section aria-labelledby="home-records" className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center gap-2">
        <h2 id="home-records" className="text-sm font-semibold">
          {t`Fixados e recentes`}
        </h2>
        <Button
          variant="outline"
          size="sm"
          className="ms-auto"
          onClick={() => palette.setOpen(true)}
        >
          <SearchIcon />
          {t`Buscar`}
        </Button>
      </div>
      {records.length === 0 ? (
        <Card size="sm" className="p-4">
          <EmptyState
            size="sm"
            icon={HistoryIcon}
            title={t`Nenhum registro recente`}
            description={t`Os registros que você abrir ou fixar aparecem aqui.`}
          />
        </Card>
      ) : (
        <Card size="sm" className="overflow-hidden">
          <ul className="divide-y">
            {records.map((record) => (
              <li key={`${record.kind}:${record.id}`}>
                <NavAnchor
                  href={record.path}
                  className="flex min-h-11 items-center gap-3 px-4 py-2 text-sm outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="min-w-0 flex-1 truncate">
                    {recordLabel(record)}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {isPinned(memory, record)
                      ? t`Fixado`
                      : recordNoun(record.kind)}
                  </span>
                </NavAnchor>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  )
}
