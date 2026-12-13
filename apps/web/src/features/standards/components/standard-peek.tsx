import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { ReferenceStandardIcon } from '@calibra-facil/ui/metrology-icons'
import { type PeekCan, usePeekCan } from '@/components/list/peek-access'
import { RecordPeek, type PeekNextStep } from '@/components/list/record-peek'
import type { ListPeek } from '@/components/list/use-list-peek'
import {
  type ReferenceStandard,
  StandardStatusBadge,
} from '@/features/standards/components/columns'
import { formatStandardDate } from '@/features/standards/dates'
import { standardDetailQueryOptions } from '@/features/standards/queries'
import { formatCertifiedNumber } from '@/features/standards/uncertainty'
import { standardNextStep } from '@/features/standards/peek-model'
import { describeStandardValidity } from '@/features/standards/validity'

/** The standard's next step, with its link to the standard's page. */
function standardPeekNext(
  standard: ReferenceStandard,
  routeId: string,
  can: PeekCan,
): PeekNextStep | undefined {
  const step = standardNextStep(standard, can)
  if (!step) return undefined
  return {
    sentence: step.sentence,
    blockedReason: step.blockedReason,
    action: step.actionLabel
      ? {
          label: step.actionLabel,
          render: (
            <Link to="/dashboard/standards/$id" params={{ id: routeId }} />
          ),
        }
      : undefined,
  }
}

/** The peek of a reference standard: its certificate, validity and uncertainty. */
export function StandardPeek({
  peek,
  id,
  row,
}: {
  peek: ListPeek['peekProps']
  id: string | null
  row?: ReferenceStandard
}) {
  const { data: detail, error } = useQuery({
    ...standardDetailQueryOptions(id ?? ''),
    enabled: id !== null,
  })
  const standard = detail ?? row
  const can = usePeekCan()
  const validity = standard
    ? describeStandardValidity(standard.daysUntilExpiry, standard.isExpired)
    : null
  const nextDate = standard
    ? formatStandardDate(standard.nextCalibrationDate)
    : ''
  const validityLabel = validity?.label ?? ''

  return (
    <RecordPeek
      peek={peek}
      title={standard?.name ?? id ?? ''}
      icon={<ReferenceStandardIcon />}
      status={
        standard ? <StandardStatusBadge status={standard.status} /> : undefined
      }
      subtitle={standard?.type ?? undefined}
      isLoading={!standard && !error}
      error={standard ? null : error}
      next={standard ? standardPeekNext(standard, id ?? '', can) : undefined}
      fieldsLabel={t`Dados do padrão`}
      fields={
        standard
          ? [
              {
                id: 'model',
                label: t`Fabricante / modelo`,
                value: [standard.manufacturer, standard.model]
                  .filter(Boolean)
                  .join(' · '),
              },
              {
                id: 'calibrated-by',
                label: t`Calibrado por`,
                value: standard.calibratedBy,
              },
              ...(standard.uncertainty != null && standard.uncertaintyUnit
                ? [
                    {
                      id: 'uncertainty',
                      label: t`Incerteza expandida`,
                      value: `U = ${formatCertifiedNumber(standard.uncertainty)} ${standard.uncertaintyUnit} · k = ${formatCertifiedNumber(standard.coverageFactor)}`,
                    },
                  ]
                : []),
              {
                id: 'serial',
                label: t`Nº de série`,
                value: standard.serialNumber,
                mono: true,
                short: true,
              },
              {
                id: 'certificate',
                label: t`Certificado`,
                value: standard.certificateNumber,
                mono: true,
                short: true,
              },
              {
                id: 'calibrated-at',
                label: t`Calibrado em`,
                value: formatStandardDate(standard.calibrationDate),
                short: true,
              },
              {
                id: 'next',
                label: t`Próxima calibração`,
                value: validity?.needsAttention
                  ? t`${nextDate} · ${validityLabel}`
                  : nextDate,
                tone: validity?.needsAttention ? validity.tone : undefined,
                short: true,
              },
            ]
          : undefined
      }
    />
  )
}
