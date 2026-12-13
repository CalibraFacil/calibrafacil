import { t } from '@lingui/core/macro'
import { clientRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link } from '@tanstack/react-router'
import {
  BuildingIcon,
  ClockIcon,
  TriangleAlertIcon,
  WrenchIcon,
} from 'lucide-react'

import { useCustomerGroupDetailData } from '@/features/customer-groups/queries'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { TruncatedText, TwoLineCell } from '@calibra-facil/ui/table-cells'
import { DetailsSection } from '@calibra-facil/ui/details-list'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { Alert, AlertTitle } from '@calibra-facil/ui/alert'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { EmptyState } from '@calibra-facil/ui/empty'

export function CustomerGroupOverviewTab({ groupId }: { groupId: number }) {
  const { data: group, isLoading } = useCustomerGroupDetailData(groupId)

  if (isLoading) {
    return <OverviewSkeleton />
  }

  if (!group) {
    return (
      <Alert variant="error">
        <AlertTitle>{t`Grupo não encontrado`}</AlertTitle>
      </Alert>
    )
  }

  const branches = group.branches
  const totals = branches.reduce(
    (acc, branch) => ({
      total: acc.total + branch.total,
      overdue: acc.overdue + branch.overdue,
      dueSoon: acc.dueSoon + branch.dueSoon,
    }),
    { total: 0, overdue: 0, dueSoon: 0 },
  )

  // Worst-first: the units that most need attention surface at the top.
  // (Copy first — sort mutates; the lint warning about sort() is moot here.)
  const rankedBranches = [...branches].sort(
    (a, b) =>
      b.overdue - a.overdue || b.dueSoon - a.dueSoon || b.total - a.total,
  )

  return (
    <div className="flex flex-col gap-6">
      <StatStrip columns={4} aria-label={t`Programa metrológico do grupo`}>
        <SignalTile
          icon={BuildingIcon}
          label={t`Unidades`}
          value={String(branches.length)}
        />
        <SignalTile
          icon={WrenchIcon}
          label={t`Instrumentos ativos`}
          value={String(totals.total)}
        />
        <SignalTile
          icon={TriangleAlertIcon}
          label={t`Vencidos`}
          tone={totals.overdue > 0 ? 'critical' : 'neutral'}
          value={String(totals.overdue)}
          hint={totals.overdue > 0 ? t`recalibrar` : t`nenhum em atraso`}
        />
        <SignalTile
          icon={ClockIcon}
          label={t`A vencer em 30 dias`}
          tone={totals.dueSoon > 0 ? 'warning' : 'neutral'}
          value={String(totals.dueSoon)}
          hint={totals.dueSoon > 0 ? t`agendar` : t`nenhum no prazo`}
        />
      </StatStrip>

      <DetailsSection title={t`Por unidade`}>
        {branches.length === 0 ? (
          <div className="rounded-xl border bg-card">
            <EmptyState
              size="sm"
              icon={BuildingIcon}
              title={t`Nenhuma unidade`}
              description={t`Vincule clientes a este grupo na aba Unidades para acompanhar o programa metrológico consolidado.`}
            />
          </div>
        ) : (
          <TableFrame label={t`Situação por unidade`} density="rich">
            <TableHeader>
              <TableRow>
                <TableHead>
                  {t({ message: 'Unidade', context: 'organization unit' })}
                </TableHead>
                <TableHead numeric>{t`Instrumentos`}</TableHead>
                <TableHead numeric>{t`Vencidos`}</TableHead>
                <TableHead numeric>{t`A vencer`}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rankedBranches.map((branch) => (
                <TableRow key={branch.id}>
                  <TableCell>
                    <TwoLineCell
                      primary={
                        <TruncatedText text={branch.name} size="lg">
                          <Link
                            to="/dashboard/clients/$id/overview"
                            params={{
                              id: clientRouteId({
                                name: branch.name,
                                taxId: branch.taxId,
                              }),
                            }}
                            className="font-medium hover:underline"
                          >
                            {branch.name}
                          </Link>
                        </TruncatedText>
                      }
                      secondary={
                        branch.taxId ? (
                          <span className="font-mono">{branch.taxId}</span>
                        ) : null
                      }
                    />
                  </TableCell>
                  <TableCell numeric>{branch.total}</TableCell>
                  <TableCell numeric>
                    {branch.overdue > 0 ? (
                      <StatusBadge tone="critical" className="tabular-nums">
                        {branch.overdue}
                      </StatusBadge>
                    ) : (
                      <span className="text-muted-foreground tabular-nums">
                        0
                      </span>
                    )}
                  </TableCell>
                  <TableCell numeric>
                    {branch.dueSoon > 0 ? (
                      <StatusBadge tone="warning" className="tabular-nums">
                        {branch.dueSoon}
                      </StatusBadge>
                    ) : (
                      <span className="text-muted-foreground tabular-nums">
                        0
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </TableFrame>
        )}
      </DetailsSection>
    </div>
  )
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}
