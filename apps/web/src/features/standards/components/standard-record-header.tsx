import type { ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import {
  ActivityIcon,
  CalendarIcon,
  FileBadgeIcon,
  LandmarkIcon,
  TrendingUpIcon,
} from 'lucide-react'

import type { StandardUsageData } from '@calibra-facil/contracts'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { REFERENCE_STANDARD_STATUS } from '@calibra-facil/schemas/machines'
import { formatLocale } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

import { PropertyRow, PropertyRows } from '@/components/record/property-rows'
import { RecordTitle } from '@/components/record/record-title'
import { RecordTopBar } from '@/components/record/record-top-bar'
import { RelationRow, RelationSection } from '@/components/record/relation-rows'
import { recordRouteId } from '@/lib/route-identifiers'
import { StandardCertificateDocumentRow } from '@/features/standards/components/standard-certificate-document-panel'
import { formatStandardDate } from '@/features/standards/dates'
import type { StandardDetail } from '@/features/standards/types'
import type { StandardValidity } from '@/features/standards/validity'

export function StandardTopBar({
  standard,
  primaryId,
  actions,
}: {
  standard: Pick<StandardDetail, 'serialNumber' | 'status'>
  primaryId?: string
  actions: ReadonlyArray<ActionPanelAction>
}) {
  return (
    <RecordTopBar
      section={{
        label: t`Padrões de referência`,
        render: <Link to="/dashboard/standards" />,
      }}
      code={standard.serialNumber}
      status={{
        glyph: REFERENCE_STANDARD_STATUS.glyph(standard.status),
        tone: REFERENCE_STANDARD_STATUS.tone(standard.status),
        label: REFERENCE_STANDARD_STATUS.label(standard.status),
      }}
      actions={actions}
      actionsLabel={t`Ações do padrão`}
      primaryId={primaryId}
    />
  )
}

export function StandardTitle({
  standard,
  kindLabel,
}: {
  standard: StandardDetail
  kindLabel: string
}) {
  const identity: Array<{ key: string; node: ReactNode }> = []
  if (kindLabel) identity.push({ key: 'kind', node: kindLabel })
  if (standard.type) identity.push({ key: 'type', node: standard.type })
  const model = [standard.manufacturer, standard.model]
    .filter(Boolean)
    .join(' ')
  if (model) identity.push({ key: 'model', node: model })
  return (
    <RecordTitle
      label={t`Dados do padrão`}
      title={standard.name}
      identity={identity}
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
        <span className="text-foreground tabular-nums">{nextDate}</span>. Depois
        disso, não pode entrar em novas calibrações até a renovação.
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

export function standardHealth(
  standard: Pick<StandardDetail, 'isExpired' | 'status'>,
  validity: StandardValidity,
  inUse: number | null,
): { tone: SignalTone; label: string } | null {
  if (standard.status !== 'ACTIVE') return null
  const using =
    inUse && inUse > 0
      ? plural(inUse, {
          0: 'nenhuma calibração aberta o usa',
          one: '# calibração aberta o usa',
          other: '# calibrações abertas o usam',
        })
      : null
  if (standard.isExpired) {
    return using ? { tone: 'critical', label: using } : null
  }
  if (!validity.needsAttention) return null
  return {
    tone: validity.tone,
    label: using ? `${validity.label} · ${using}` : validity.label,
  }
}

export function StandardPropertyRows({
  standard,
  distributionLabel,
  drift,
}: {
  standard: StandardDetail
  distributionLabel: string
  drift: string | null
}) {
  const mra = standard.calibrationProviderMraRecognized
  const calibrated = formatStandardDate(standard.calibrationDate)
  const accreditation = standard.calibrationProviderAccreditationNumber
  const distribution = distributionLabel.toLocaleLowerCase(formatLocale())
  const providerSub = [
    accreditation ? t`Acreditação ${accreditation}` : null,
    mra === undefined || mra === null
      ? null
      : mra
        ? t`Reconhecimento MRA`
        : t`Sem reconhecimento MRA`,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <PropertyRows>
      <PropertyRow
        icon={
          <StatusGlyph
            glyph={REFERENCE_STANDARD_STATUS.glyph(standard.status)}
            tone={REFERENCE_STANDARD_STATUS.tone(standard.status)}
            label={REFERENCE_STANDARD_STATUS.label(standard.status)}
          />
        }
        label={t`Situação`}
      >
        {REFERENCE_STANDARD_STATUS.label(standard.status)}
      </PropertyRow>
      <PropertyRow icon={<FileBadgeIcon />} label={t`Certificado`}>
        {standard.certificateNumber ? (
          <span className="font-mono text-[0.8125rem] tabular-nums">
            {standard.certificateNumber}
          </span>
        ) : null}
      </PropertyRow>
      <StandardCertificateDocumentRow standard={standard} />
      <PropertyRow icon={<CalendarIcon />} label={t`Calibrado em`}>
        <span className="tabular-nums">{t`Calibrado em ${calibrated}`}</span>
      </PropertyRow>
      <PropertyRow
        icon={<LandmarkIcon />}
        label={t`Calibrado por`}
        sub={providerSub || null}
      >
        {standard.calibratedBy}
      </PropertyRow>
      <PropertyRow icon={<ActivityIcon />} label={t`Distribuição`}>
        {t`Distribuição ${distribution}`}
      </PropertyRow>
      {drift ? (
        <PropertyRow icon={<TrendingUpIcon />} label={t`Limite de deriva`}>
          <span className="tabular-nums">{t`Limite de deriva ${drift}`}</span>
        </PropertyRow>
      ) : null}
    </PropertyRows>
  )
}

export function StandardUsageSection({
  usage,
}: {
  usage: StandardUsageData['data'] | null
}) {
  if (!usage) return null
  const issued = usage.issuedCount
  if (usage.inUseTotal === 0 && issued === 0) return null
  const issuedText = plural(issued, {
    0: 'nenhum certificado emitido com este padrão',
    one: '# certificado emitido com este padrão',
    other: '# certificados emitidos com este padrão',
  })
  const hidden = usage.inUseTotal - usage.inUse.length
  return (
    <RelationSection
      title={t({
        message: 'Em uso',
        context: 'open calibrations that use a reference standard',
      })}
      count={usage.inUseTotal}
      action={
        <span className="text-muted-foreground text-sm">{issuedText}</span>
      }
    >
      {usage.inUse.length === 0 ? (
        <RelationRow
          icon={<CalendarIcon />}
          title={t`Nenhuma calibração aberta usa este padrão`}
        />
      ) : (
        usage.inUse.map((job) => (
          <RelationRow
            key={job.id}
            icon={
              <StatusGlyph
                glyph={JOB_STATUS.glyph(job.status)}
                tone={JOB_STATUS.tone(job.status)}
                label={JOB_STATUS.label(job.status)}
              />
            }
            title={
              <Link
                to="/dashboard/jobs/$id"
                params={{ id: recordRouteId(job) }}
                className="hover:underline"
              >
                <span className="font-mono text-[0.8125rem] tabular-nums">
                  {job.jobId}
                </span>
                {job.assetName ? ` ${job.assetName}` : null}
              </Link>
            }
            trailing={
              job.technicianName ? (
                <span className="text-muted-foreground text-xs">
                  {job.technicianName}
                </span>
              ) : null
            }
          />
        ))
      )}
      {hidden > 0 ? (
        <li className="py-1 text-muted-foreground text-xs">
          {plural(hidden, {
            0: '',
            one: 'e mais # calibração',
            other: 'e mais # calibrações',
          })}
        </li>
      ) : null}
    </RelationSection>
  )
}
