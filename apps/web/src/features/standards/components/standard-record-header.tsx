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

/**
 * The header of a reference standard (direction B): the name as the title,
 * the serial muted beside it, the one status badge, `⋯` with every command
 * (the primary first), and one identity line: the quantity, the type, the
 * make and model. The certificate facts are in `StandardProperties`, the
 * validity in the rail's card, the values in the evidence.
 */
export function StandardRecordHeader({
  standard,
  kindLabel,
  primaryId,
  actions,
}: {
  standard: StandardDetail
  kindLabel: string
  /** The action in `actions` the rail's primary stands for (Enter runs it). */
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

/**
 * "Válido até 21/12/2026 (vence em 10 dias)." The relative part only when it
 * needs attention, in its tone.
 */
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

/**
 * The standard's certificate and traceability facts, each once: the
 * certificate number and date, who calibrated it and their accreditation, the
 * distribution and drift. The values, U and k are in the evidence; the
 * validity in the rail's card.
 */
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
