import { useId } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Building2Icon, TriangleAlertIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import type { IntegrationUnitCoverage } from '@calibra-facil/contracts'
import { formatCnpj } from '@calibra-facil/shared/cnpj'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'
import { calibraApi } from '@/utils/api'
import type { IntegrationSummary } from '@/features/settings/types'
import { SectionTitle } from './shared'
import {
  ALL_UNITS_VALUE,
  companyCheckUnavailableNote,
  companyCheckWarning,
  parseUnitScopeValue,
  unitScopeLabel,
  unitScopeValue,
  type UnitOption,
} from './unit-scope-model'

const PROVIDER_NAMES = {
  omie: 'Omie',
  conta_azul: 'Conta Azul',
  generic_http: 'HTTP',
} as const

function UnitScopeSelect({
  disabled = false,
  labelId,
  onChange,
  units,
  value,
}: {
  disabled?: boolean
  labelId: string
  onChange: (unitId: number | null) => void
  units: readonly UnitOption[]
  value: number | null
}) {
  const selected = units.find((unit) => unit.unitId === value) ?? null
  return (
    <Select
      value={unitScopeValue(value)}
      disabled={disabled}
      onValueChange={(next) => {
        const parsed = parseUnitScopeValue(next, units)
        if (parsed !== undefined && parsed !== value) onChange(parsed)
      }}
    >
      <SelectTrigger aria-labelledby={labelId} className="w-full @md:w-64">
        <span className="truncate">
          {unitScopeLabel(selected?.unitName ?? null)}
        </span>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_UNITS_VALUE}>{t`Todas as unidades`}</SelectItem>
        {units.map((unit) => (
          <SelectItem key={unit.unitId} value={String(unit.unitId)}>
            {unit.unitName}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ConnectUnitField({
  onChange,
  units,
  value,
}: {
  onChange: (unitId: number | null) => void
  units: readonly UnitOption[]
  value: number | null
}) {
  const labelId = useId()
  if (units.length < 2) return null
  return (
    <div className="flex flex-col gap-2 @md:flex-row @md:items-center @md:justify-between">
      <div className="space-y-0.5">
        <p id={labelId} className="font-medium text-sm">
          {t({ message: 'Unidade', context: 'organization unit' })}
        </p>
        <p className="text-pretty text-muted-foreground text-xs">
          {t`As cobranças desta unidade vão para esta conta. Use Todas as unidades só quando todas emitem pelo mesmo CNPJ.`}
        </p>
      </div>
      <UnitScopeSelect
        labelId={labelId}
        units={units}
        value={value}
        onChange={onChange}
      />
    </div>
  )
}

export function IntegrationScopeBar({
  bare = false,
  integration,
  onRefresh,
  units,
}: {
  bare?: boolean
  integration: IntegrationSummary
  onRefresh: () => Promise<void>
  units: readonly UnitOption[]
}) {
  const labelId = useId()
  const setUnit = useMutation({
    mutationFn: async (unitId: number | null) =>
      calibraApi.integrations.setUnit({
        params: { id: integration.id },
        body: { unitId },
      }),
    onSuccess: async (_data, unitId) => {
      const name =
        units.find((unit) => unit.unitId === unitId)?.unitName ?? null
      toast.success(t`Integração vale agora para ${unitScopeLabel(name)}`)
      await onRefresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao mudar a unidade da integração`,
      )
    },
  })
  const warning = companyCheckWarning(integration.companyCheck)
  const note = companyCheckUnavailableNote(integration.companyCheck)
  const showSelect = units.length > 1 || integration.unitId !== null

  if (!showSelect && !warning && !note) return null

  return (
    <div className={bare ? 'space-y-3' : 'space-y-3 border-t px-5 py-4'}>
      {showSelect ? (
        <div className="flex flex-col gap-2 @md:flex-row @md:items-center @md:justify-between">
          <div className="space-y-0.5">
            <p id={labelId} className="font-medium text-sm">
              {t({ message: 'Unidade', context: 'organization unit' })}
            </p>
            <p className="text-pretty text-muted-foreground text-xs">
              {integration.unitId === null
                ? t`As cobranças de todas as unidades vão para esta conta.`
                : t`Só as cobranças de ${integration.unitName ?? ''} vão para esta conta; as outras unidades não enviam nada para ela.`}
            </p>
          </div>
          <UnitScopeSelect
            labelId={labelId}
            units={units}
            value={integration.unitId}
            disabled={setUnit.isPending}
            onChange={(unitId) => setUnit.mutate(unitId)}
          />
        </div>
      ) : null}
      {warning ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription className="text-pretty">{warning}</AlertDescription>
        </Alert>
      ) : null}
      {note ? (
        <Alert>
          <AlertDescription className="text-pretty">{note}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}

export function UnitCoverageSection({
  units,
}: {
  units: readonly IntegrationUnitCoverage[]
}) {
  if (units.length < 2) return null
  return (
    <section className="space-y-3 rounded-xl border bg-card px-5 py-5">
      <SectionTitle
        icon={Building2Icon}
        title={t`ERP por unidade`}
        description={t`Cada unidade envia as cobranças para um único ERP. Uma unidade sem integração não envia nada.`}
      />
      <ul className="divide-y rounded-lg ring-1 ring-inset ring-border/60">
        {units.map((unit) => (
          <li
            key={unit.unitId}
            className="flex flex-col gap-2 px-3 py-2.5 @md:flex-row @md:items-center @md:justify-between"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="truncate font-medium text-sm">{unit.unitName}</p>
              <p className="text-muted-foreground text-xs tabular-nums">
                {unit.cnpj ? t`CNPJ ${formatCnpj(unit.cnpj)}` : t`Sem CNPJ`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {unit.provider ? (
                <StatusBadge tone="ok">
                  {unit.scope === 'all_units'
                    ? t`${unit.integrationName ?? PROVIDER_NAMES[unit.provider]} (todas as unidades)`
                    : (unit.integrationName ?? PROVIDER_NAMES[unit.provider])}
                </StatusBadge>
              ) : (
                <StatusBadge tone="neutral">{t`Sem ERP`}</StatusBadge>
              )}
              <StatusBadge tone={unit.nfseIssuedByErp ? 'info' : 'neutral'}>
                {unit.nfseIssuedByErp
                  ? t`NFS-e emitida no ERP`
                  : t`NFS-e pelo CalibraFácil`}
              </StatusBadge>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
