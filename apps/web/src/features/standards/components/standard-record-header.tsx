import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'

import { formatLocale } from '@calibra-facil/shared/format'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { StandardStatusBadge } from '@/features/standards/components/columns'
import { formatStandardDate } from '@/features/standards/dates'
import type { StandardDetail } from '@/features/standards/types'
import type { StandardValidity } from '@/features/standards/validity'

export function StandardRecordHeader({
  standard,
  kindLabel,
  primaryId,
  actions,
}: {
  standard: StandardDetail
  kindLabel: string
  primaryId?: string
  actions: ReadonlyArray<ActionPanelAction>
}) {
  const identity: Array<{ key: string; node: ReactNode }> = []
  if (kindLabel) identity.push({ key: 'kind', node: kindLabel })
  if (standard.type) identity.push({ key: 'type', node: standard.type })
  const model = [standard.manufacturer, standard.model]
    .filter(Boolean)
    .join(' ')
  if (model) identity.push({ key: 'model', node: model })

  return (
    <RecordHeader
      label={t`Dados do padrão`}
      back={{
        label: t`Padrões de referência`,
        render: <Link to="/dashboard/standards" />,
      }}
      title={standard.name}
      code={standard.serialNumber}
      status={<StandardStatusBadge status={standard.status} />}
      identity={identity}
      actions={actions}
      actionsLabel={t`Ações do padrão`}
      primaryId={primaryId}
    />
  )
}

export function standardValiditySentence(
  standard: StandardDetail,
  validity: StandardValidity,
): ReactNode {
  const nextDate = formatStandardDate(standard.nextCalibrationDate)
  const validityLabel = validity.label.toLocaleLowerCase(formatLocale())
  if (standard.isExpired) {
    return (
      <Trans>
        Venceu em{' '}
        <span className="text-foreground tabular-nums">{nextDate}</span>{' '}
        <span className={STATUS_TONE.critical.text}>({validityLabel})</span>.
        Não pode ser usado em novas calibrações até a renovação.
      </Trans>
    )
  }
  if (validity.needsAttention) {
    return (
      <Trans>
        Válido até{' '}
        <span className="text-foreground tabular-nums">{nextDate}</span>{' '}
        <span className={STATUS_TONE[validity.tone].text}>
          ({validityLabel})
        </span>
        .
      </Trans>
    )
  }
  return (
    <Trans>
      Válido até{' '}
      <span className="text-foreground tabular-nums">{nextDate}</span>.
    </Trans>
  )
}

export function StandardProperties({
  standard,
  distributionLabel,
  drift,
}: {
  standard: StandardDetail
  distributionLabel: string
  drift: string | null
}) {
  const mra = standard.calibrationProviderMraRecognized
  return (
    <PropertiesList>
      <Property label={t`Certificado`}>
        {standard.certificateNumber ? (
          <span className="font-mono text-[0.8125rem] tabular-nums">
            {standard.certificateNumber}
          </span>
        ) : null}
      </Property>
      <Property label={t`Calibrado em`}>
        <span className="tabular-nums">
          {formatStandardDate(standard.calibrationDate)}
        </span>
      </Property>
      <Property
        label={t`Calibrado por`}
        detail={
          mra === undefined || mra === null
            ? null
            : mra
              ? t`Reconhecimento MRA`
              : t`Sem reconhecimento MRA`
        }
      >
        {standard.calibratedBy}
      </Property>
      <Property label={t`Acreditação`}>
        {standard.calibrationProviderAccreditationNumber ? (
          <span className="font-mono text-[0.8125rem] tabular-nums">
            {standard.calibrationProviderAccreditationNumber}
          </span>
        ) : null}
      </Property>
      <Property label={t`Distribuição`}>{distributionLabel}</Property>
      <Property label={t`Deriva`}>
        {drift ? <span className="tabular-nums">{drift}</span> : null}
      </Property>
    </PropertiesList>
  )
}
