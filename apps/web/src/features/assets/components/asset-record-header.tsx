import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useId, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  BuildingIcon,
  CalendarCheckIcon,
  CalendarPlusIcon,
  CopyIcon,
  FactoryIcon,
  PencilIcon,
  PlusIcon,
  RulerIcon,
  UserIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { toast } from '@calibra-facil/ui/toast-facade'

import { formatLocale } from '@calibra-facil/shared/format'
import type { MassUnit } from '@calibra-facil/shared'
import {
  ASSET_STATUS,
  ASSET_STATUSES,
  type AssetStatus,
} from '@calibra-facil/schemas/machines'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import {
  CalibrationIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

import { NextActionCard } from '@/components/record/next-action-card'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import {
  PickerPropertyRow,
  PropertyRow,
  PropertyRows,
} from '@/components/record/property-rows'
import { RecordTitle } from '@/components/record/record-title'
import { RecordTopBar } from '@/components/record/record-top-bar'
import { SpecificationsDisplay } from '@/components/specifications-display'
import type { SpecFieldDefinition } from '@/components/dynamic-specs-form'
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
import { recordRouteId } from '@/lib/route-identifiers'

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

const ASSET_SHORTCUT = {
  status: 'record.asset.status',
} as const

export function assetRecordActions({
  asset,
  routeId,
  primary,
  secondary,
  extraActions = NO_ACTIONS,
  navigate,
}: {
  asset: AssetDetail
  routeId: string
  primary: AssetCommand | null
  secondary: ReadonlyArray<AssetCommand>
  extraActions?: ReadonlyArray<ActionPanelAction>
  navigate: ReturnType<typeof useNavigate>
}): ActionPanelAction[] {
  const customerRouteId = asset.customerPublicId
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

  return [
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
}

function assetDue(asset: AssetDetail) {
  const calibration = buildAssetCalibrationStatus(asset)
  return asset.status === 'ACTIVE' &&
    (calibration.level === 'overdue' || calibration.level === 'due_soon')
    ? calibration
    : null
}

export function AssetTopBar({
  asset,
  actions,
  primaryId,
}: {
  asset: AssetDetail
  actions: ReadonlyArray<ActionPanelAction>
  primaryId?: string
}) {
  const due = assetDue(asset)
  return (
    <RecordTopBar
      section={{
        label: t`Instrumentos`,
        render: <Link to="/dashboard/assets" />,
      }}
      code={asset.tag}
      status={{
        glyph: ASSET_STATUS.glyph(asset.status),
        tone: due ? due.tone : ASSET_STATUS.tone(asset.status),
        label: due ? due.label : ASSET_STATUS.label(asset.status),
      }}
      actions={actions}
      actionsLabel={t`Ações do instrumento`}
      primaryId={primaryId}
    />
  )
}

export function AssetTitle({ asset }: { asset: AssetDetail }) {
  const customerRouteId = asset.customerPublicId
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
    <RecordTitle
      label={t`Dados do instrumento`}
      title={asset.name}
      identity={identity}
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

export function AssetNextActionCard({
  asset,
  primary,
  secondary,
  openCalibration = null,
}: {
  asset: AssetDetail
  primary: AssetCommand | null
  secondary: ReadonlyArray<AssetCommand>
  openCalibration?: {
    jobId: string
    publicId: string
    statusLabel: string
  } | null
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
                params={{ id: recordRouteId(openCalibration) }}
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

export type AssetStatusEdit = {
  disabledReason?: string
  onChange: (status: AssetStatus) => void
}

function StatusRow({
  asset,
  edit,
}: {
  asset: AssetDetail
  edit: AssetStatusEdit | null
}) {
  const due = assetDue(asset)
  const icon = (
    <StatusGlyph
      glyph={ASSET_STATUS.glyph(asset.status)}
      tone={due ? due.tone : ASSET_STATUS.tone(asset.status)}
      label={ASSET_STATUS.label(asset.status)}
    />
  )
  const label = t`Situação`
  const sub = due ? due.label : null
  const subTone = due ? due.tone : undefined
  if (!edit) {
    return (
      <PropertyRow icon={icon} label={label} sub={sub} subTone={subTone}>
        {ASSET_STATUS.label(asset.status)}
      </PropertyRow>
    )
  }
  return (
    <PickerPropertyRow
      icon={icon}
      label={label}
      value={asset.status}
      sub={sub}
      subTone={subTone}
      unsetLabel={label}
      options={ASSET_STATUSES.map((status) => ({
        value: status,
        label: ASSET_STATUS.label(status),
      }))}
      shortcut={{
        id: ASSET_SHORTCUT.status,
        key: 's',
        label: t`Mudar a situação`,
      }}
      disabledReason={edit.disabledReason}
      onSelect={(value) => {
        const next = ASSET_STATUS.parse(value)
        if (next) edit.onChange(next)
      }}
    >
      {ASSET_STATUS.label(asset.status)}
    </PickerPropertyRow>
  )
}

export function AssetPropertyRows({
  asset,
  routeId,
  canEdit,
  statusEdit,
  children,
}: {
  asset: AssetDetail
  routeId: string
  canEdit: boolean
  statusEdit: AssetStatusEdit | null
  children?: ReactNode
}) {
  const legalVerificationDate = formatDate(asset.nextLegalVerificationDate)
  const baseUnit = asset.baseMeasurementUnit
  const lastCalibration = asset.lastCalibrationDate
    ? formatDate(asset.lastCalibrationDate)
    : null
  const installed = asset.installedAt ? formatDate(asset.installedAt) : null
  const regime = METROLOGY_REGIME_SHORT_LABELS[asset.metrologyRegime]
  return (
    <PropertyRows>
      <StatusRow asset={asset} edit={statusEdit} />
      <PropertyRow
        icon={<RulerIcon />}
        label={t`Tipo`}
        sub={baseUnit ? t`Unidade base ${baseUnit}` : null}
      >
        {assetTypeLabel(asset.assetTypeSlug, asset.assetTypeName)}
      </PropertyRow>
      <PropertyRow
        icon={<FactoryIcon />}
        label={t`Regime`}
        sub={
          asset.nextLegalVerificationDate
            ? t`Verificação legal até ${legalVerificationDate}`
            : null
        }
      >
        {regime}
      </PropertyRow>
      <PropertyRow
        icon={<CalendarCheckIcon />}
        label={t`Calibrado em`}
        unsetLabel={t`Nunca calibrado`}
      >
        {lastCalibration ? (
          <span className="tabular-nums">{t`Calibrado em ${lastCalibration}`}</span>
        ) : null}
      </PropertyRow>
      {installed ? (
        <PropertyRow icon={<CalendarPlusIcon />} label={t`Instalado em`}>
          <span className="tabular-nums">{t`Instalado em ${installed}`}</span>
        </PropertyRow>
      ) : canEdit ? (
        <li
          className="flex min-h-9 min-w-0 items-start gap-2.5 px-2 py-1.5"
          data-slot="property-row"
        >
          <CalendarPlusIcon
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          />
          <Link
            to="/dashboard/assets/$id/edit"
            params={{ id: routeId }}
            className="text-muted-foreground text-sm hover:text-foreground hover:underline"
          >
            {t`Definir data de instalação`}
          </Link>
        </li>
      ) : null}
      {children}
    </PropertyRows>
  )
}

export function AssetSpecificationRows({
  definition,
  specifications,
  activeMassUnit,
  edit,
}: {
  definition: SpecFieldDefinition[]
  specifications: Record<string, unknown> | null | undefined
  activeMassUnit: MassUnit | null
  edit: ReactNode
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-2 px-2"
      data-slot="asset-specifications"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={titleId} className="font-medium text-muted-foreground text-xs">
          {t`Especificações`}
        </h2>
        {edit}
      </div>
      <SpecificationsDisplay
        definition={definition}
        specifications={specifications}
        activeMassUnit={activeMassUnit}
        layout="rows"
      />
    </section>
  )
}
