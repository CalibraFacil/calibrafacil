import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { ChartLineIcon, PlusIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'

import {
  RelationRow,
  RelationSection,
} from '@/components/record/relation-rows'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'
import { useSpcStandardChartsData } from '@/features/spc/queries'
import { spcChartTypeLabel } from '@/features/spc/types'
import { SpcStatusBadge } from '@/features/spc/components/spc-status-badge'

function chartSummary(chartType: string, count: number): string {
  return t`${chartType} · ${count} leituras`
}

export function StandardSpcPanel({ standardId }: { standardId: number }) {
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const canLoad =
    !cloudOnlyUnavailable && Number.isInteger(standardId) && standardId > 0

  const { data, isLoading } = useSpcStandardChartsData({
    standardId,
    enabled: canLoad,
  })

  if (cloudOnlyUnavailable) return null

  const charts = data?.data ?? []
  const newChart = (
    <Button
      variant="ghost"
      size="sm"
      render={
        <Link to="/dashboard/spc" search={{ standardId: String(standardId) }} />
      }
    >
      <PlusIcon />
      {t`Nova carta`}
    </Button>
  )

  return (
    <RelationSection title={t`Verificação intermediária`}>
      {isLoading ? (
        <RelationRow
          icon={<ChartLineIcon />}
          title={t`Cartas de controle (CEP)`}
          meta={t`carregando…`}
        />
      ) : charts.length === 0 ? (
        <RelationRow
          icon={<ChartLineIcon />}
          title={t`Cartas de controle (CEP)`}
          meta={t`nenhuma ainda`}
          trailing={newChart}
        />
      ) : (
        <>
          {charts.map((chart) => (
            <RelationRow
              key={chart.id}
              icon={<ChartLineIcon />}
              title={
                <Link
                  to="/dashboard/spc/$id"
                  params={{ id: chart.publicId }}
                  className="hover:underline"
                >
                  {chart.parameter}
                </Link>
              }
              meta={chartSummary(
                spcChartTypeLabel(chart.chartType),
                chart.lastEvaluation?.sampleSize ?? 0,
              )}
              trailing={<SpcStatusBadge status={chart.status} />}
            />
          ))}
          <li className="py-1">{newChart}</li>
        </>
      )}
    </RelationSection>
  )
}
