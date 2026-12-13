import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  BuildingIcon,
  CopyIcon,
  PencilIcon,
  PlusIcon,
  UserIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { toast } from '@calibra-facil/ui/toast-facade'

import { formatInstant, formatLocale } from '@calibra-facil/shared/format'
import { clientRouteId } from '@calibra-facil/shared/route-identifiers'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import {
  CalibrationIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

import { NextActionCard } from '@/components/record/next-action-card'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { AssetStatusBadge } from '@/features/assets/components/columns'
import {
  buildAssetCalibrationStatus,
  formatDate,
} from '@/features/assets/detail-model'
import { METROLOGY_REGIME_SHORT_LABELS } from '@/features/assets/forms'
import {
  dueDistance,
  type AssetCommand,
  type AssetCommandId,
} from '@/features/assets/record-model'
import type { AssetDetail } from '@/features/assets/types'
import { jobRouteId } from '@/lib/route-identifiers'

const NO_ACTIONS: ReadonlyArray<ActionPanelAction> = []

const COMMAND_ICON: Record<AssetCommandId, LucideIcon> = {
  'new-service-order': ServiceOrderIcon,
  'new-calibration': CalibrationIcon,
  edit: PencilIcon,
  'open-customer': UserIcon,
  'copy-tag': CopyIcon,
}

function prefillOf(asset: AssetDetail) {
  return { customerId: asset.customerId, assetId: asset.id }
}

/**
 * The ONE badge of the header says whether the instrument can be used, so it
 * never contradicts the rail's due sentence: an instrument that is not active
 * shows its lifecycle status; an active one with an overdue or due-soon
 * calibration shows that (critical / warning, the same tone as the rail); an
 * active, in-date one keeps the quiet lifecycle badge ("Ativo").
 */
function AssetRecordStatusBadge({ asset }: { asset: AssetDetail }) {
  if (asset.status !== 'ACTIVE')
    return <AssetStatusBadge status={asset.status} />
  const calibration = buildAssetCalibrationStatus(asset)
  if (calibration.level === 'overdue' || calibration.level === 'due_soon') {
    return (
      <StatusBadge
        tone={calibration.tone}
        description={calibration.description}
      >
        {calibration.label}
      </StatusBadge>
    )
  }
  return <AssetStatusBadge status={asset.status} />
}

/**
 * The instrument's header (direction B): the instrument's name as the title,
 * its tag muted beside it, the one status badge (`AssetRecordStatusBadge`), `⋯` with every command (the
 * primary first, Enter runs it), and one identity line: the customer, the
 * make and model, the serial. Every other fact is in `AssetProperties`.
 */
export function AssetRecordHeader({
  asset,
  routeId,
  primary,
  secondary,
  extraActions = NO_ACTIONS,
}: {
  asset: AssetDetail
  /** The record's URL id (the tag slug), for the edit link. */
  routeId: string
  primary: AssetCommand | null
  secondary: ReadonlyArray<AssetCommand>
  /** Panel commands owned by other features ("Registrar NC", under Qualidade). */
  extraActions?: ReadonlyArray<ActionPanelAction>
}) {
  const navigate = useNavigate()
  const customerRouteId = clientRouteId({
    name: asset.customerName,
    taxId: asset.customerTaxId,
  })
  const prefill = prefillOf(asset)

  const run = (id: AssetCommandId) => {
    switch (id) {
      case 'new-service-order':
        void navigate({ to: '/dashboard/service-orders/new', search: prefill })
        return
      case 'new-calibration':
        void navigate({ to: '/dashboard/jobs/new', search: prefill })
        return
      case 'edit':
        void navigate({
          to: '/dashboard/assets/$id/edit',
          params: { id: routeId },
        })
        return
      case 'open-customer':
        void navigate({
          to: '/dashboard/clients/$id/overview',
          params: { id: customerRouteId },
        })
        return
      case 'copy-tag':
        void navigator.clipboard
          ?.writeText(asset.tag)
          .then(() => toast.success(t`Tag copiada`))
          .catch(() => toast.error(t`Não foi possível copiar`))
    }
  }

  // The primary is listed first in ⋯ too, so Enter there runs it (spec §4).
  const actions: ActionPanelAction[] = [
    ...(primary ? [primary] : []).concat(secondary).map((command) => {
      const Icon = COMMAND_ICON[command.id]
      return {
        id: command.id,
        label: command.label,
        icon: <Icon />,
        onSelect: () => run(command.id),
        ...(command.disabledReason
          ? { disabledReason: command.disabledReason }
          : {}),
      }
    }),
    ...extraActions,
  ]

  const identity: Array<{ key: string; node: ReactNode }> = [
    {
      key: 'customer',
      node: (
        <Link
          to="/dashboard/clients/$id/overview"
          params={{ id: customerRouteId }}
          className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
        >
          <BuildingIcon aria-hidden className="size-3.5" />
          {asset.customerName}
        </Link>
      ),
    },
  ]
  const makeModel = [asset.manufacturer, asset.model].filter(Boolean).join(' ')
  // Most names already carry the make and model ("Balança Marte AUY220").
  if (makeModel && !asset.name.includes(makeModel)) {
    identity.push({ key: 'make-model', node: makeModel })
  }
  const serialNumber = asset.serialNumber
  if (serialNumber) {
    identity.push({
      key: 'serial',
      node: (
        <span>
          <Trans>
            série{' '}
            <span className="font-mono text-[0.8125rem] tabular-nums">
              {serialNumber}
            </span>
          </Trans>
        </span>
      ),
    })
  }

  return (
    <RecordHeader
      label={t`Dados do instrumento`}
      back={{ label: t`Instrumentos`, render: <Link to="/dashboard/assets" /> }}
      title={asset.name}
      code={asset.tag}
      status={<AssetRecordStatusBadge asset={asset} />}
      identity={identity}
      actions={actions}
      actionsLabel={t`Ações do instrumento`}
      primaryId={primary?.id}
    />
  )
}

function commandLink(command: AssetCommand, asset: AssetDetail) {
  const prefill = prefillOf(asset)
  return command.id === 'new-service-order' ? (
    <Link to="/dashboard/service-orders/new" search={prefill} />
  ) : command.id === 'new-calibration' ? (
    <Link to="/dashboard/jobs/new" search={prefill} />
  ) : undefined
}

/** "Vence em 20/04/2027 (em 130 dias)." with the urgent part toned. */
function dueSentence(asset: AssetDetail): ReactNode {
  const calibration = buildAssetCalibrationStatus(asset)
  if (calibration.level === 'retired') return calibration.description
  if (!asset.nextCalibrationDate) {
    return t`Sem data definida para a próxima calibração.`
  }
  const nextDate = formatDate(asset.nextCalibrationDate)
  const distance = dueDistance(calibration.daysUntilNext)
  if (calibration.level === 'overdue') {
    return (
      <Trans>
        Venceu em{' '}
        <span className="text-foreground tabular-nums">{nextDate}</span>{' '}
        <span className={STATUS_TONE.critical.text}>({distance})</span>.
        Recalibração necessária antes do uso.
      </Trans>
    )
  }
  if (calibration.level === 'due_soon') {
    return (
      <Trans>
        Vence em{' '}
        <span className="text-foreground tabular-nums">{nextDate}</span>{' '}
        <span className={STATUS_TONE.warning.text}>({distance})</span>.
      </Trans>
    )
  }
  return (
    <Trans>
      Vence em <span className="text-foreground tabular-nums">{nextDate}</span>{' '}
      ({distance}).
    </Trans>
  )
}

/**
 * The rail's next action for an instrument: when it falls due, then the one
 * command that starts its next calibration (Nova calibração; Nova OS for a
 * role that cannot open a calibration) and, visible beside it, the other way
 * in. A retired instrument keeps the command, blocked with why.
 */
export function AssetNextActionCard({
  asset,
  primary,
  secondary,
  openCalibration = null,
}: {
  asset: AssetDetail
  primary: AssetCommand | null
  secondary: ReadonlyArray<AssetCommand>
  /**
   * A calibration of this instrument already under way: the next step is
   * to continue it (a second one would duplicate the work).
   */
  openCalibration?: { jobId: string; statusLabel: string } | null
}) {
  const calibration = buildAssetCalibrationStatus(asset)
  if (openCalibration && calibration.level !== 'retired') {
    const openJobId = openCalibration.jobId
    const openStatusLabel =
      openCalibration.statusLabel.toLocaleLowerCase(formatLocale())
    return (
      <NextActionCard
        title={t`Próxima calibração`}
        description={
          <>
            {dueSentence(asset)}{' '}
            <Trans>
              A calibração{' '}
              <span className="font-mono text-foreground tabular-nums">
                {openJobId}
              </span>{' '}
              já está aberta ({openStatusLabel}).
            </Trans>
          </>
        }
        primary={
          <PrimaryCommandButton
            render={
              <Link
                to="/dashboard/jobs/$id"
                params={{ id: jobRouteId(openCalibration) }}
              />
            }
          >
            <CalibrationIcon />
            {t`Abrir calibração`}
          </PrimaryCommandButton>
        }
        note={t`A periodicidade é definida pelo cliente no portal; o laboratório não atribui periodicidade.`}
        noteOnPhone={false}
      />
    )
  }
  const startCommand = (command: AssetCommand, outline: boolean) => (
    <PrimaryCommandButton
      variant={outline ? 'outline' : undefined}
      render={command.disabledReason ? undefined : commandLink(command, asset)}
      disabledReason={command.disabledReason}
    >
      <PlusIcon />
      {command.label}
    </PrimaryCommandButton>
  )
  const starts =
    primary?.id === 'new-service-order' || primary?.id === 'new-calibration'
  // The other way to start a calibration, only when this role may run it.
  const other = secondary.find(
    (command) =>
      (command.id === 'new-service-order' ||
        command.id === 'new-calibration') &&
      command.disabledReason === undefined,
  )

  return (
    <NextActionCard
      title={
        calibration.level === 'retired'
          ? t`Instrumento descartado`
          : t`Próxima calibração`
      }
      description={dueSentence(asset)}
      primary={primary && starts ? startCommand(primary, false) : null}
      secondary={starts && other ? startCommand(other, true) : null}
      note={t`A periodicidade é definida pelo cliente no portal; o laboratório não atribui periodicidade.`}
      noteOnPhone={false}
    />
  )
}

/**
 * The instrument's properties, each fact once: the type, the base unit, the
 * metrological regime and its legal verification, the last calibration and
 * the record dates. The customer, the make and model and the serial are in
 * the header's identity line; the next calibration is in the rail's card.
 */
export function AssetProperties({ asset }: { asset: AssetDetail }) {
  const legalVerificationDate = formatDate(asset.nextLegalVerificationDate)
  return (
    <PropertiesList>
      <Property label={t`Tipo`}>{asset.assetTypeName}</Property>
      <Property label={t`Unidade base`}>{asset.baseMeasurementUnit}</Property>
      <Property label={t`Regime`}>
        {METROLOGY_REGIME_SHORT_LABELS[asset.metrologyRegime]}
      </Property>
      <Property label={t`Verificação legal`}>
        {asset.nextLegalVerificationDate ? (
          <span className="tabular-nums">{t`até ${legalVerificationDate}`}</span>
        ) : null}
      </Property>
      <Property label={t`Calibrado em`} empty={t`Nunca calibrado`}>
        {asset.lastCalibrationDate ? (
          <span className="tabular-nums">
            {formatDate(asset.lastCalibrationDate)}
          </span>
        ) : null}
      </Property>
      <Property label={t`Instalado em`}>
        {asset.installedAt ? (
          <span className="tabular-nums">{formatDate(asset.installedAt)}</span>
        ) : null}
      </Property>
      <Property label={t`Cadastrado em`}>
        <span className="tabular-nums">
          {formatInstant(asset.createdAt, 'date')}
        </span>
      </Property>
    </PropertiesList>
  )
}
