import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Panel, PanelHeader } from '@calibra-facil/ui/instrument-panel'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'
import { useSpcStandardChartsData } from '@/features/spc/queries'
import { spcChartTypeLabel } from '@/features/spc/types'
import { SpcStatusBadge } from '@/features/spc/components/spc-status-badge'

function chartSummary(chartType: string, count: number): string {
  return t`${chartType} · ${count} leituras`
}

/**
 * §7.7.1 tie-in on the standard detail page: this standard's control charts
 * (check-standard monitoring) with a shortcut to open a new chart pre-filled.
 */
export function StandardSpcPanel({ standardId }: { standardId: string }) {
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const numericStandardId = Number(standardId)
  const canLoad =
    !cloudOnlyUnavailable &&
    Number.isInteger(numericStandardId) &&
    numericStandardId > 0

  const { data, isLoading } = useSpcStandardChartsData({
    standardId: numericStandardId,
    enabled: canLoad,
  })

  if (cloudOnlyUnavailable) return null

  const charts = data?.data ?? []

  return (
    <Panel className="p-4 sm:p-5">
      <PanelHeader
        title={t`CEP — Cartas de controle`}
        description={t`Monitoramento estatístico das leituras de verificação intermediária deste padrão.`}
        action={
          <Button
            variant="outline"
            size="sm"
            render={
              <Link to="/dashboard/spc" search={{ standardId: standardId }} />
            }
          >
            <PlusIcon className="mr-2 size-4" />
            {t`Nova carta`}
          </Button>
        }
      />
      <div className="mt-4">
        {isLoading ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            {t`Carregando...`}
          </p>
        ) : charts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t`Nenhuma carta de controle para este padrão ainda.`}
          </p>
        ) : (
          <div className="space-y-2">
            {charts.map((chart) => (
              <Link
                key={chart.id}
                to="/dashboard/spc/$id"
                params={{ id: String(chart.id) }}
                className="flex min-h-12 items-center justify-between gap-3 rounded-xl px-3 py-2 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.07)] transition-colors hover:bg-muted/60 dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.09)]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {chart.parameter}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {chartSummary(
                      spcChartTypeLabel(chart.chartType),
                      chart.lastEvaluation?.sampleSize ?? 0,
                    )}
                  </span>
                </span>
                <SpcStatusBadge status={chart.status} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </Panel>
  )
}
