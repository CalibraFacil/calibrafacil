import { clientRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link } from '@tanstack/react-router'
import {
  Alert02Icon,
  Building03Icon,
  Clock01Icon,
  ToolsIcon,
} from '@hugeicons/core-free-icons'

import { useCustomerGroupDetailData } from '@/features/customer-groups/queries'
import { TableFrame } from '@/features/customers/components/client-detail-ui'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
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
        <AlertTitle>Grupo não encontrado</AlertTitle>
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
      <StatStrip columns={4} aria-label="Programa metrológico do grupo">
        <SignalTile
          icon={Building03Icon}
          label="Unidades"
          value={String(branches.length)}
        />
        <SignalTile
          icon={ToolsIcon}
          label="Instrumentos ativos"
          value={String(totals.total)}
        />
        <SignalTile
          icon={Alert02Icon}
          label="Vencidos"
          tone={totals.overdue > 0 ? 'critical' : 'neutral'}
          value={String(totals.overdue)}
          hint={totals.overdue > 0 ? 'recalibrar' : 'nenhum em atraso'}
        />
        <SignalTile
          icon={Clock01Icon}
          label="A vencer em 30 dias"
          tone={totals.dueSoon > 0 ? 'warning' : 'neutral'}
          value={String(totals.dueSoon)}
          hint={totals.dueSoon > 0 ? 'agendar' : 'nenhum no prazo'}
        />
      </StatStrip>

      <DetailsSection title="Por unidade">
        {branches.length === 0 ? (
          <div className="rounded-xl border bg-card">
            <EmptyState
              size="sm"
              icon={Building03Icon}
              title="Nenhuma unidade"
              description="Vincule clientes a este grupo na aba Unidades para acompanhar o programa metrológico consolidado."
            />
          </div>
        ) : (
          <TableFrame>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Unidade</TableHead>
                  <TableHead className="text-end">Ativos</TableHead>
                  <TableHead className="text-end">Vencidos</TableHead>
                  <TableHead className="text-end">A vencer</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rankedBranches.map((branch) => (
                  <TableRow key={branch.id}>
                    <TableCell>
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
                      {branch.taxId ? (
                        <span className="block font-mono text-muted-foreground text-xs tabular-nums">
                          {branch.taxId}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-end tabular-nums">
                      {branch.total}
                    </TableCell>
                    <TableCell className="text-end">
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
                    <TableCell className="text-end">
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
            </Table>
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
