import { useId, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { EnvironmentalLimit } from '@calibra-facil/client-runtime'
import {
  ThermometerIcon,
  Add01Icon,
  Delete02Icon,
  DropletIcon,
  CompassIcon,
  PencilEdit02Icon,
} from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { EnvironmentalConditionsIcon } from '@calibra-facil/ui/metrology-icons'
import { formatNumber } from '@calibra-facil/shared/format'

import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import { calibraApi } from '@/utils/api'
import {
  useEnvironmentalLimitsData,
  useSettingsAssetTypesData,
} from '@/features/settings/queries'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Badge } from '@calibra-facil/ui/badge'
import { Field } from '@calibra-facil/ui/field'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { FormRow } from '@calibra-facil/ui/form-section'
import { environmentalLimitKeys } from '@/features/settings/keys'

import {
  emptyLimitForm,
  evaluateLimitForm,
  type LimitDialogMode,
  type LimitFormState,
} from './environment-form'
import { settingsFocusTarget } from './focus'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
  keepFocusWhenDisabled,
} from './settings-page'

const PAGE_TITLE = 'Condições ambientais'
const PAGE_DESCRIPTION =
  'Faixas aceitáveis de temperatura, umidade e pressão na hora de calibrar. Fora da faixa, a execução sinaliza.'

type DeleteTarget = { id: number; name: string } | null

/** The inclusive range of one pair of limits, or `null` when neither is set. */
function formatRange(
  min: number | null,
  max: number | null,
  unit: string,
): string | null {
  if (min == null && max == null) return null
  if (min != null && max != null) {
    return `${formatNumber(min)} a ${formatNumber(max)} ${unit}`
  }
  return min != null
    ? `a partir de ${formatNumber(min)} ${unit}`
    : `até ${formatNumber(max ?? 0)} ${unit}`
}

export function EnvironmentSettingsPage() {
  const queryClient = useQueryClient()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<LimitFormState>(emptyLimitForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [dialogMode, setDialogMode] = useState<LimitDialogMode>('default')
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const { isCheckingAccess, isConsolidated, selectedUnit } = useDashboardUnits()

  const {
    data: limitsData,
    isLoading,
    error: limitsError,
    refetch: refetchLimits,
    isRefetching: isRefetchingLimits,
  } = useEnvironmentalLimitsData({
    enabled: Boolean(selectedUnit),
    unitId: typeof selectedUnit?.id === 'number' ? selectedUnit.id : null,
  })

  const { data: assetTypesData, isError: assetTypesFailed } =
    useSettingsAssetTypesData()

  const limits = limitsData?.limits ?? []
  const assetTypes = assetTypesData?.data ?? []

  const unitDefault = limits.find((l) => l.assetTypeId === null)
  const overrides = limits.filter((l) => l.assetTypeId !== null)

  const upsertMutation = useMutation({
    mutationFn: async (data: LimitFormState) => {
      return calibraApi.environmentalLimits.save({
        body: {
          assetTypeId: data.assetTypeId,
          temperatureMin: data.temperatureMin
            ? Number(data.temperatureMin)
            : null,
          temperatureMax: data.temperatureMax
            ? Number(data.temperatureMax)
            : null,
          humidityMin: data.humidityMin ? Number(data.humidityMin) : null,
          humidityMax: data.humidityMax ? Number(data.humidityMax) : null,
          pressureMin: data.pressureMin ? Number(data.pressureMin) : null,
          pressureMax: data.pressureMax ? Number(data.pressureMax) : null,
        },
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: environmentalLimitKeys.all,
      })
      toast.success('Limites ambientais salvos')
      setDialogOpen(false)
      setForm(emptyLimitForm)
      setEditingId(null)
    },
    onError: () => {
      toast.error('Erro ao salvar limites')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      return calibraApi.environmentalLimits.delete({ params: { id } })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: environmentalLimitKeys.all,
      })
      setDeleteOpen(false)
      toast.success('Limites removidos')
    },
    onError: () => {
      toast.error('Erro ao remover limites')
    },
  })

  function openEditDialog(limit: EnvironmentalLimit) {
    setForm({
      assetTypeId: limit.assetTypeId,
      temperatureMin: limit.temperatureMin?.toString() ?? '',
      temperatureMax: limit.temperatureMax?.toString() ?? '',
      humidityMin: limit.humidityMin?.toString() ?? '',
      humidityMax: limit.humidityMax?.toString() ?? '',
      pressureMin: limit.pressureMin?.toString() ?? '',
      pressureMax: limit.pressureMax?.toString() ?? '',
    })
    setEditingId(limit.id)
    setDialogMode(limit.assetTypeId == null ? 'default' : 'override')
    setDialogOpen(true)
  }

  function openNewOverrideDialog() {
    // One type left: nothing to choose, so it is already the one.
    const [onlyType] = availableAssetTypes
    setForm({
      ...emptyLimitForm,
      assetTypeId:
        availableAssetTypes.length === 1 && onlyType ? onlyType.id : null,
    })
    setEditingId(null)
    setDialogMode('override')
    setDialogOpen(true)
  }

  function openDefaultDialog() {
    if (unitDefault) {
      openEditDialog(unitDefault)
    } else {
      setForm(emptyLimitForm)
      setEditingId(null)
      setDialogMode('default')
      setDialogOpen(true)
    }
  }

  const usedAssetTypeIds = new Set(overrides.map((o) => o.assetTypeId))
  const availableAssetTypes = assetTypes.filter(
    (at) => !usedAssetTypeIds.has(at.id),
  )
  // Why "Adicionar exceção" is off, said next to the button instead of leaving
  // it dimmed without a word.
  const addOverrideBlockedReason =
    availableAssetTypes.length > 0
      ? null
      : assetTypesFailed
        ? 'Não foi possível carregar os tipos de equipamento.'
        : assetTypesData === undefined
          ? 'Carregando os tipos de equipamento…'
          : assetTypes.length === 0
            ? 'Cadastre um tipo de equipamento para criar uma exceção.'
            : 'Todos os tipos de equipamento já têm exceção.'

  if (isCheckingAccess) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </SettingsPage>
    )
  }

  const unitBadge =
    selectedUnit && !isConsolidated ? (
      <Badge variant="outline">{selectedUnit.name}</Badge>
    ) : null

  if (isConsolidated || !selectedUnit) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <SettingsEmpty
          icon={EnvironmentalConditionsIcon}
          title={
            isConsolidated
              ? 'Escolha uma unidade'
              : 'Nenhuma unidade ativa encontrada'
          }
          description={
            isConsolidated
              ? 'A visão consolidada está ativa. Selecione uma unidade no seletor da barra lateral para revisar ou editar os limites ambientais dela.'
              : 'Esta organização ainda não tem uma unidade ativa para configurar.'
          }
        />
      </SettingsPage>
    )
  }

  // Without the unit's limits the page cannot say what applies: never the
  // "sem limites" claim, and no buttons that would save over unseen values.
  if (limitsError && !limitsData) {
    return (
      <SettingsPage
        title={PAGE_TITLE}
        titleAdornment={unitBadge}
        description={PAGE_DESCRIPTION}
      >
        <SettingsLoadError
          error={limitsError}
          what="os limites ambientais"
          onRetry={() => void refetchLimits()}
          retrying={isRefetchingLimits}
        />
      </SettingsPage>
    )
  }

  const limitForm = evaluateLimitForm(form, dialogMode, editingId !== null)
  const { isNewOverride, clearsDefault, emptyOverride, blocked } = limitForm
  const { temperature: tempError, humidity: humidityError } = limitForm.errors
  const pressureError = limitForm.errors.pressure

  const dialogTitle = editingId
    ? 'Editar limites ambientais'
    : dialogMode === 'override'
      ? 'Nova exceção por tipo de equipamento'
      : 'Limites padrão da unidade'

  return (
    <SettingsPage
      title={PAGE_TITLE}
      titleAdornment={unitBadge}
      description={PAGE_DESCRIPTION}
    >
      <div className="flex flex-col">
        <SettingsSection
          title="Limites padrão"
          description="Valem para todas as calibrações da unidade, exceto os tipos de equipamento com exceção."
        >
          {isLoading ? (
            <Skeleton className="h-24 w-full rounded-xl" />
          ) : unitDefault ? (
            <>
              <StatStrip columns={3} aria-label="Limites padrão da unidade">
                <LimitTile
                  icon={ThermometerIcon}
                  label="Temperatura"
                  min={unitDefault.temperatureMin}
                  max={unitDefault.temperatureMax}
                  unit="°C"
                />
                <LimitTile
                  icon={DropletIcon}
                  label="Umidade"
                  min={unitDefault.humidityMin}
                  max={unitDefault.humidityMax}
                  unit="%UR"
                />
                <LimitTile
                  icon={CompassIcon}
                  label="Pressão"
                  min={unitDefault.pressureMin}
                  max={unitDefault.pressureMax}
                  unit="hPa"
                />
              </StatStrip>
              <div>
                <Button variant="outline" onClick={openDefaultDialog}>
                  <HugeiconsIcon icon={PencilEdit02Icon} />
                  Editar limites padrão
                </Button>
              </div>
            </>
          ) : (
            <SettingsEmpty
              icon={EnvironmentalConditionsIcon}
              title="Sem limites padrão"
              description="Sem limites, as calibrações desta unidade são feitas sem verificar as condições ambientais."
              actions={
                <Button onClick={openDefaultDialog}>
                  Configurar limites padrão
                </Button>
              }
            />
          )}
        </SettingsSection>

        <SettingsSection
          title="Exceções por tipo"
          description="Um tipo de instrumento que precisa de uma faixa própria substitui o padrão da unidade."
        >
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          ) : overrides.length === 0 ? (
            <SettingsEmpty
              icon={ThermometerIcon}
              title="Nenhuma exceção"
              description="Todos os tipos de equipamento seguem os limites padrão da unidade."
              actions={
                <AddOverrideButton
                  onClick={openNewOverrideDialog}
                  blockedReason={addOverrideBlockedReason}
                />
              }
            />
          ) : (
            <>
              <RowList aria-label="Exceções por tipo de equipamento">
                {overrides.map((override) => (
                  <SettingsRow
                    key={override.id}
                    title={override.assetTypeName}
                    badges={<Badge variant="outline">Exceção</Badge>}
                    subtitle={
                      <span className="flex flex-wrap gap-x-4 gap-y-0.5 font-mono">
                        {[
                          formatRange(
                            override.temperatureMin,
                            override.temperatureMax,
                            '°C',
                          ),
                          formatRange(
                            override.humidityMin,
                            override.humidityMax,
                            '%UR',
                          ),
                          formatRange(
                            override.pressureMin,
                            override.pressureMax,
                            'hPa',
                          ),
                        ]
                          .filter((range) => range !== null)
                          .map((range) => (
                            <span key={range}>{range}</span>
                          ))}
                      </span>
                    }
                    actions={
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(override)}
                        >
                          Editar
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remover exceção de ${override.assetTypeName}`}
                          onClick={() => {
                            setDeleteTarget({
                              id: override.id,
                              name: override.assetTypeName ?? 'este tipo',
                            })
                            setDeleteOpen(true)
                          }}
                        >
                          <HugeiconsIcon
                            icon={Delete02Icon}
                            className="text-destructive-foreground"
                          />
                        </Button>
                      </>
                    }
                  />
                ))}
              </RowList>
              <AddOverrideButton
                onClick={openNewOverrideDialog}
                blockedReason={addOverrideBlockedReason}
              />
            </>
          )}
        </SettingsSection>
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(next) => {
          if (!next && upsertMutation.isPending) return
          setDialogOpen(next)
        }}
      >
        <DialogContent>
          <form
            className="flex flex-col gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              if (blocked) return
              upsertMutation.mutate(form)
            }}
          >
            <DialogHeader>
              <DialogTitle>{dialogTitle}</DialogTitle>
              <DialogDescription>
                Defina o mínimo e o máximo aceitáveis durante a calibração.
                Campos em branco não são verificados.
              </DialogDescription>
            </DialogHeader>

            <div className="flex flex-col gap-5">
              {isNewOverride && (
                <Field
                  label="Tipo de equipamento"
                  description={
                    form.assetTypeId == null
                      ? 'Escolha o tipo para poder salvar.'
                      : undefined
                  }
                >
                  <Select
                    value={form.assetTypeId?.toString() ?? ''}
                    onValueChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        assetTypeId: v ? Number(v) : null,
                      }))
                    }
                  >
                    <SelectTrigger>
                      {form.assetTypeId == null ? (
                        <span className="text-muted-foreground">
                          Escolha o tipo
                        </span>
                      ) : (
                        (assetTypes.find((at) => at.id === form.assetTypeId)
                          ?.name ?? 'Escolha o tipo')
                      )}
                    </SelectTrigger>
                    <SelectContent>
                      {availableAssetTypes.map((at) => (
                        <SelectItem key={at.id} value={at.id.toString()}>
                          {at.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}

              <LimitField
                icon={ThermometerIcon}
                label="Temperatura (°C)"
                minValue={form.temperatureMin}
                maxValue={form.temperatureMax}
                minPlaceholder="Ex.: 18"
                maxPlaceholder="Ex.: 25"
                error={tempError}
                onMin={(value) =>
                  setForm((f) => ({ ...f, temperatureMin: value }))
                }
                onMax={(value) =>
                  setForm((f) => ({ ...f, temperatureMax: value }))
                }
              />
              <LimitField
                icon={DropletIcon}
                label="Umidade relativa (%UR)"
                minValue={form.humidityMin}
                maxValue={form.humidityMax}
                minPlaceholder="Ex.: 30"
                maxPlaceholder="Ex.: 70"
                error={humidityError}
                onMin={(value) =>
                  setForm((f) => ({ ...f, humidityMin: value }))
                }
                onMax={(value) =>
                  setForm((f) => ({ ...f, humidityMax: value }))
                }
              />
              <LimitField
                icon={CompassIcon}
                label="Pressão atmosférica (hPa)"
                minValue={form.pressureMin}
                maxValue={form.pressureMax}
                minPlaceholder="Ex.: 960"
                maxPlaceholder="Ex.: 1060"
                error={pressureError}
                onMin={(value) =>
                  setForm((f) => ({ ...f, pressureMin: value }))
                }
                onMax={(value) =>
                  setForm((f) => ({ ...f, pressureMax: value }))
                }
              />
            </div>

            {clearsDefault ? (
              <p
                role="status"
                className="rounded-lg border bg-muted/48 px-3 py-2 text-muted-foreground text-sm"
              >
                Sem nenhum limite, as calibrações desta unidade ficam sem
                verificação ambiental
                {overrides.length > 0
                  ? ' (exceto os tipos com exceção própria).'
                  : '.'}
              </p>
            ) : null}
            {emptyOverride ? (
              <p className="text-muted-foreground text-sm">
                Informe ao menos um limite. Para voltar ao padrão da unidade,
                remova a exceção.
              </p>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={upsertMutation.isPending}
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                loading={upsertMutation.isPending}
                disabled={blocked}
              >
                Salvar limites
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        destructive
        pending={deleteMutation.isPending}
        title={`Remover a exceção de ${deleteTarget?.name ?? 'este tipo'}?`}
        description="A partir da próxima execução, esse tipo de equipamento volta a usar os limites padrão da unidade. Calibrações já feitas não mudam."
        confirmLabel="Remover exceção"
        finalFocus={settingsFocusTarget}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
    </SettingsPage>
  )
}

/**
 * "Adicionar exceção", which stays focusable and says why when it cannot be
 * used (`blockedReason`): there is no type left to give a range of its own.
 */
function AddOverrideButton({
  onClick,
  blockedReason,
}: {
  onClick: () => void
  blockedReason: string | null
}) {
  const reasonId = useId()
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <Button
        variant="outline"
        onClick={blockedReason ? undefined : onClick}
        {...keepFocusWhenDisabled(blockedReason !== null)}
        aria-describedby={blockedReason ? reasonId : undefined}
      >
        <HugeiconsIcon icon={Add01Icon} />
        Adicionar exceção
      </Button>
      {blockedReason ? (
        <p id={reasonId} className="text-muted-foreground text-xs">
          {blockedReason}
        </p>
      ) : null}
    </div>
  )
}

function LimitTile({
  icon,
  label,
  min,
  max,
  unit,
}: {
  icon: IconSvgElement
  label: string
  min: number | null
  max: number | null
  unit: string
}) {
  const range = formatRange(min, max, unit)
  return (
    <SignalTile
      label={label}
      icon={icon}
      value={
        range ? (
          <span className="text-base sm:text-lg">{range}</span>
        ) : (
          <span className="font-normal text-base text-muted-foreground">
            Sem limite
          </span>
        )
      }
    />
  )
}

function LimitField({
  icon,
  label,
  minValue,
  maxValue,
  minPlaceholder,
  maxPlaceholder,
  error,
  onMin,
  onMax,
}: {
  icon: IconSvgElement
  label: string
  minValue: string
  maxValue: string
  minPlaceholder: string
  maxPlaceholder: string
  error?: string
  onMin: (value: string) => void
  onMax: (value: string) => void
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 flex items-center gap-1.5 font-medium text-sm">
        <HugeiconsIcon
          icon={icon}
          aria-hidden
          className="size-4 text-muted-foreground"
        />
        {label}
      </legend>
      <FormRow>
        <Field label="Mínimo" error={error}>
          <Input
            type="number"
            step="0.1"
            inputMode="decimal"
            className="tabular-nums"
            placeholder={minPlaceholder}
            value={minValue}
            onChange={(e) => onMin(e.target.value)}
          />
        </Field>
        <Field label="Máximo">
          <Input
            type="number"
            step="0.1"
            inputMode="decimal"
            className="tabular-nums"
            placeholder={maxPlaceholder}
            value={maxValue}
            onChange={(e) => onMax(e.target.value)}
          />
        </Field>
      </FormRow>
    </fieldset>
  )
}
