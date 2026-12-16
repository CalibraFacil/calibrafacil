import { Link } from '@tanstack/react-router'
import { PackageIcon, PlusIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { MARK_TYPE_REGISTRY } from '@calibra-facil/shared/country/marks'
import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Skeleton } from '@calibra-facil/ui/skeleton'

import { useIsLabManager } from '@/hooks/use-current-role'

import { markTypeLabel, supplyModelLabel, formatDay } from './display'
import { MarksLayout } from './marks-layout'
import { useMarkLots } from './queries'

export function MarksStockPage({ role }: { role: 'repair' | 'sealing' }) {
  const lots = useMarkLots()
  const isManager = useIsLabManager()
  const rows = (lots.data?.data ?? []).filter((lot) => {
    const lotRole = MARK_TYPE_REGISTRY[lot.markType].role
    return role === 'repair'
      ? lotRole === 'repair' || lotRole === 'verification'
      : lotRole === 'sealing' || lotRole === 'rejection'
  })
  return (
    <MarksLayout
      active={role}
      primaryAction={
        isManager ? (
          <Button render={<Link to="/dashboard/marks/receive" />}>
            <PlusIcon />
            {t`Receber marcas`}
          </Button>
        ) : undefined
      }
    >
      {lots.isPending ? (
        <Skeleton className="h-48" />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={PackageIcon}
          title={
            role === 'repair'
              ? t`Nenhuma cartela recebida`
              : t`Nenhum pacote recebido`
          }
          description={t`Receba as marcas com a faixa de numeração. Cada número vira um registro com a sua situação.`}
        />
      ) : (
        <Card className="divide-y overflow-hidden p-0">
          {rows.map((lot) => {
            const first = lot.firstDisplay ?? ''
            const last = lot.lastDisplay ?? ''
            const received = formatDay(lot.receivedOn)
            const available = lot.available
            const held = lot.withTechnicians
            return (
              <Link
                key={lot.id}
                to="/dashboard/marks/lots/$lotId"
                params={{ lotId: lot.publicId }}
                className="flex flex-wrap items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-accent/48 focus-visible:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">
                    {markTypeLabel(lot.markType)}
                    {lot.tracking === 'serial' ? (
                      <span className="ms-2 font-mono text-muted-foreground text-xs">
                        {first} – {last}
                      </span>
                    ) : null}
                  </span>
                  <span className="block text-muted-foreground text-xs">
                    {t`Recebido em ${received}`} ·{' '}
                    {supplyModelLabel(lot.supplyModel)}
                  </span>
                </span>
                <span className="text-muted-foreground text-sm tabular-nums">
                  {plural(available, {
                    0: 'nenhuma na oficina',
                    one: '# na oficina',
                    other: '# na oficina',
                  })}
                  {' · '}
                  {plural(held, {
                    0: 'nenhuma com técnicos',
                    one: '# com técnico',
                    other: '# com técnicos',
                  })}
                </span>
              </Link>
            )
          })}
        </Card>
      )}
    </MarksLayout>
  )
}
