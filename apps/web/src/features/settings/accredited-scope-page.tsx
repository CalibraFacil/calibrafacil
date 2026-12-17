import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { i18n } from '@lingui/core'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { AccreditedScopeLine } from '@calibra-facil/client-runtime'
import {
  unitsForKind,
  canonicalUnitFor,
  quantityKindLabelPt,
  QUANTITY_KIND_OPTIONS_PT,
  type QuantityKind,
} from '@calibra-facil/shared'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { msg, plural, t } from '@lingui/core/macro'
import { formatNumber } from '@calibra-facil/shared/format'

import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import {
  buildScopeLinePayload,
  canSaveScopeLine,
  emptyScopeLineForm,
  formatCmcExpression,
  formatVigencia,
  scopeLineCoversNoMethod,
  scopeLineToFormState,
  type ScopeLineFormState,
} from '@/features/settings/accredited-scope-forms'
import { calibraApi } from '@/utils/api'
import { useAccreditedScopeData } from '@/features/settings/queries'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Badge } from '@calibra-facil/ui/badge'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Field } from '@calibra-facil/ui/field'
import { DateInput } from '@/components/ui/date-input'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { FormRow } from '@calibra-facil/ui/form-section'
import { settingsKeys } from '@/features/settings/keys'
import { numberExamplePlaceholder } from '@/lib/number-input'

import { settingsFocusTarget } from './focus'
import {
  useLabAccreditationActive,
  useLabAccreditationUsesSeal,
} from './lab-accreditation'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = msg`Escopo da acreditação (CMC)`
const PAGE_DESCRIPTION = msg`As linhas do escopo publicado pela Cgcre: grandeza, faixa, tipo de instrumento, métodos e a menor incerteza que o laboratório pode declarar. Elas decidem, ponto a ponto, se cada calibração sai com o símbolo de acreditação.`
const PAGE_DESCRIPTION_OTHER_BODY = msg`As linhas do escopo publicado pelo organismo de acreditação: grandeza, faixa, tipo de instrumento, métodos e a menor incerteza que o laboratório pode declarar. Elas decidem, ponto a ponto, se cada calibração sai com a acreditação.`

function labelOfAssetType(
  type: { slug: string; name: string } | undefined,
): string | null {
  return type ? assetTypeLabel(type.slug, type.name) : null
}

export function AccreditedScopeSettingsPage() {
  const usesSeal = useLabAccreditationUsesSeal()
  const pageDescription = usesSeal
    ? PAGE_DESCRIPTION
    : PAGE_DESCRIPTION_OTHER_BODY
  const queryClient = useQueryClient()
  const accreditationActive = useLabAccreditationActive()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<ScopeLineFormState>(emptyScopeLineForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AccreditedScopeLine | null>(
    null,
  )
  const [deleteOpen, setDeleteOpen] = useState(false)

  const { isCheckingAccess, isConsolidated, selectedUnit } = useDashboardUnits()

  const {
    data: scopeData,
    isLoading,
    error: scopeError,
    refetch: refetchScope,
    isRefetching: isRefetchingScope,
  } = useAccreditedScopeData({
    enabled: Boolean(selectedUnit),
    unitId: typeof selectedUnit?.id === 'number' ? selectedUnit.id : null,
  })

  const lines = scopeData?.lines ?? []

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: settingsKeys.accreditedScope(selectedUnit?.id),
    })

  const saveMutation = useMutation({
    mutationFn: async (data: ScopeLineFormState) => {
      const built = buildScopeLinePayload(data, editingId)
      if (!built.ok) throw new Error(built.error)
      return calibraApi.accreditedScope.save({ body: built.payload })
    },
    onSuccess: () => {
      invalidate()
      toast.success(t`Linha de escopo salva`)
      setDialogOpen(false)
      setForm(emptyScopeLineForm)
      setEditingId(null)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Erro ao salvar a linha`,
      )
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: number) =>
      calibraApi.accreditedScope.delete({ params: { id } }),
    onSuccess: () => {
      invalidate()
      setDeleteOpen(false)
      toast.success(t`Linha de escopo removida`)
    },
    onError: () => {
      toast.error(t`Erro ao remover a linha`)
    },
  })

  function openNewDialog() {
    setForm(emptyScopeLineForm)
    setEditingId(null)
    setDialogOpen(true)
  }

  function openEditDialog(line: AccreditedScopeLine) {
    setForm(scopeLineToFormState(line))
    setEditingId(line.id)
    setDialogOpen(true)
  }

  function changeQuantityKind(kind: QuantityKind) {
    const canonical = canonicalUnitFor(kind)
    setForm((f) => ({
      ...f,
      quantityKind: kind,
      rangeUnit: canonical,
      cmcUnit: canonical,
    }))
  }

  const kindUnits = unitsForKind(form.quantityKind)
  const canSave = canSaveScopeLine(form)

  const unitBadge =
    selectedUnit && !isConsolidated ? (
      <Badge variant="outline">{selectedUnit.name}</Badge>
    ) : null

  if (isCheckingAccess) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(pageDescription)}
      >
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </SettingsPage>
    )
  }

  if (isConsolidated || !selectedUnit) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        description={i18n._(pageDescription)}
      >
        <SettingsEmpty
          title={
            isConsolidated
              ? t`Escolha uma unidade`
              : t`Nenhuma unidade ativa encontrada`
          }
          description={
            isConsolidated
              ? t`A visão consolidada está ativa. Selecione uma unidade no seletor da barra lateral para editar o escopo acreditado dela.`
              : t`Esta organização ainda não tem uma unidade ativa para configurar.`
          }
        />
      </SettingsPage>
    )
  }

  if (scopeError && !scopeData) {
    return (
      <SettingsPage
        title={i18n._(PAGE_TITLE)}
        titleAdornment={unitBadge}
        description={i18n._(pageDescription)}
      >
        <SettingsLoadError
          error={scopeError}
          what={t`o escopo acreditado`}
          onRetry={() => void refetchScope()}
          retrying={isRefetchingScope}
        />
      </SettingsPage>
    )
  }

  const assetTypes = scopeData?.assetTypes ?? []
  const accreditationOptions = scopeData?.accreditations ?? []
  const accreditationLabel = (id: number | null) =>
    (id === null
      ? accreditationOptions[0]
      : accreditationOptions.find((option) => option.id === id)
    )?.label ?? null
  const methods = scopeData?.methods ?? []
  const assetTypeName = (id: number | null) =>
    id === null
      ? null
      : (labelOfAssetType(assetTypes.find((type) => type.id === id)) ??
        `#${id}`)
  const methodNames = (ids: ReadonlyArray<number>) =>
    ids.map(
      (id) => methods.find((method) => method.rootId === id)?.name ?? `#${id}`,
    )
  const formRangeUnit = form.rangeUnit
  const formCmcUnit = form.cmcUnit
  const linearHint = `${t`CMC(x) = a + b·x, com x em ${formRangeUnit} e o resultado em ${formCmcUnit}, ou seja, b em ${formCmcUnit} por ${formRangeUnit}.`} ${
    form.cmcUnit === form.rangeUnit
      ? t`Para CMC percentual da leitura, use a = 0 e b igual à fração (0,02% = 0,0002).`
      : t`Com unidades diferentes, converta a fração percentual para essas unidades antes de preencher b.`
  }`
  const deleteQuantity = deleteTarget
    ? quantityKindLabelPt(deleteTarget.quantityKind)
    : t`escopo`
  const deleteRangeMin = deleteTarget ? formatNumber(deleteTarget.rangeMin) : ''
  const deleteRangeMax = deleteTarget ? formatNumber(deleteTarget.rangeMax) : ''
  const deleteRangeUnit = deleteTarget?.rangeUnit ?? ''
  const deleteCmc = deleteTarget ? formatCmcExpression(deleteTarget) : ''

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      titleAdornment={unitBadge}
      description={i18n._(pageDescription)}
      meta={
        isLoading
          ? undefined
          : [
              {
                label: plural(
                  { lineCount: lines.length },
                  {
                    0: '# linhas de escopo',
                    one: '# linha de escopo',
                    other: '# linhas de escopo',
                  },
                ),
              },
              {
                tone: accreditationActive ? 'ok' : 'neutral',
                label: accreditationActive
                  ? t`Acreditação ativa`
                  : t`Sem acreditação`,
              },
            ]
      }
      primaryAction={
        lines.length > 0 ? (
          <Button onClick={openNewDialog}>
            <PlusIcon />
            {t`Nova linha`}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col">
        <SettingsSection
          id="o-que-decide"
          title={t`O que decide o símbolo`}
          description={t`Não há chave por método: cada calibração é comparada com estas linhas na submissão e na aprovação, e quem aprova vê o resultado antes de aprovar.`}
        >
          <ul className="flex flex-col gap-2 text-sm">
            <li>
              <StatusBadge tone="ok">{t`Dentro do escopo da acreditação`}</StatusBadge>{' '}
              {t`Todos os pontos caem numa linha (grandeza, faixa, tipo de instrumento e método) e a incerteza não é menor que a CMC: o certificado sai com a acreditação.`}
            </li>
            <li>
              <StatusBadge tone="warning">{t`Fora do escopo da acreditação`}</StatusBadge>{' '}
              {t`Nenhum ponto está no escopo, ou a incerteza é menor que a CMC: o certificado sai sem o símbolo e sem menção à acreditação. Quem aprova confirma.`}
            </li>
            <li>
              <StatusBadge tone="warning">{t`Parte dos pontos fora do escopo`}</StatusBadge>{' '}
              {usesSeal
                ? t`Com a Cgcre, o certificado sai sem o símbolo: um certificado com o símbolo só pode ter resultados dentro do escopo. Quem aprova confirma.`
                : t`Segue a regra do organismo: alguns mantêm a acreditação e marcam os pontos fora do escopo, outros exigem o certificado sem a acreditação. Quem aprova confirma.`}
            </li>
            <li>
              <StatusBadge tone="neutral">{t`Sem acreditação`}</StatusBadge>{' '}
              {t`Sem acreditação ativa em Configurações → Geral, todo certificado sai sem o símbolo e sem menção à acreditação.`}
            </li>
          </ul>
        </SettingsSection>

        <SettingsSection
          id="linhas-de-escopo"
          title={t`Linhas de escopo`}
          description={t`Uma linha por grandeza, faixa, tipo de instrumento e método, com a CMC declarada em k=2. Faixas com CMC em degraus entram como linhas separadas.`}
        >
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          ) : lines.length === 0 ? (
            <SettingsEmpty
              title={t`Nenhuma linha de escopo`}
              description={t`Sem linhas cadastradas, nenhuma calibração desta unidade está dentro do escopo: os certificados saem sem o símbolo de acreditação.`}
              actions={
                <Button onClick={openNewDialog}>{t`Adicionar linha`}</Button>
              }
            />
          ) : (
            <RowList aria-label={t`Linhas do escopo acreditado`}>
              {lines.map((line) => {
                const vigencia = formatVigencia(line)
                const rangeMin = formatNumber(line.rangeMin)
                const rangeMax = formatNumber(line.rangeMax)
                const rangeUnit = line.rangeUnit
                const typeName = assetTypeName(line.assetTypeId)
                const lineMethods =
                  line.methodRootIds === null
                    ? null
                    : methodNames(line.methodRootIds)
                return (
                  <SettingsRow
                    key={line.id}
                    title={quantityKindLabelPt(line.quantityKind)}
                    badges={
                      <>
                        {line.description ? (
                          <span className="text-muted-foreground text-sm">
                            {line.description}
                          </span>
                        ) : null}
                        {vigencia ? (
                          <StatusBadge tone="info">{vigencia}</StatusBadge>
                        ) : null}
                        {scopeLineCoversNoMethod(line) ? (
                          <StatusBadge tone="warning">
                            {t`Não cobre nenhum método`}
                          </StatusBadge>
                        ) : null}
                      </>
                    }
                    subtitle={
                      <span className="flex flex-wrap gap-x-4 gap-y-0.5 font-mono">
                        <span>
                          {t`Faixa ${rangeMin} a ${rangeMax} ${rangeUnit}`}
                        </span>
                        <span>CMC {formatCmcExpression(line)}</span>
                        <span>k={formatNumber(line.coverageFactor)}</span>
                        {accreditationOptions.length > 1 ? (
                          <span className="font-sans">
                            {accreditationLabel(line.accreditationId)}
                          </span>
                        ) : null}
                        <span className="font-sans">
                          {typeName ?? t`Qualquer tipo de instrumento`}
                        </span>
                        <span className="font-sans">
                          {lineMethods === null
                            ? t`Qualquer método`
                            : lineMethods.join(', ') || t`Nenhum método`}
                        </span>
                      </span>
                    }
                    actions={
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditDialog(line)}
                        >
                          {t`Editar`}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t`Remover linha de ${{ quantity: quantityKindLabelPt(line.quantityKind) }}`}
                          onClick={() => {
                            setDeleteTarget(line)
                            setDeleteOpen(true)
                          }}
                        >
                          <Trash2Icon className="text-destructive-foreground" />
                        </Button>
                      </>
                    }
                  />
                )
              })}
            </RowList>
          )}
        </SettingsSection>
      </div>

      <Dialog
        open={dialogOpen}
        onOpenChange={(next) => {
          if (!next && saveMutation.isPending) return
          setDialogOpen(next)
        }}
      >
        <DialogPopup>
          <form
            className="flex min-h-0 flex-col"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              if (canSave) saveMutation.mutate(form)
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {editingId
                  ? t`Editar linha de escopo`
                  : t`Nova linha de escopo`}
              </DialogTitle>
              <DialogDescription>
                {usesSeal
                  ? t`Copie os valores da linha correspondente do escopo publicado pela Cgcre. A CMC vale para k=2.`
                  : t`Copie os valores da linha correspondente do escopo publicado pelo organismo de acreditação. A CMC vale para k=2.`}
              </DialogDescription>
            </DialogHeader>

            <DialogPanel className="flex flex-col gap-5">
              <FormRow>
                <Field label={t`Grandeza`}>
                  <Select
                    value={form.quantityKind}
                    onValueChange={(value) => {
                      const match = QUANTITY_KIND_OPTIONS_PT.find(
                        (option) => option.value === value,
                      )
                      if (match) changeQuantityKind(match.value)
                    }}
                  >
                    <SelectTrigger>
                      {quantityKindLabelPt(form.quantityKind)}
                    </SelectTrigger>
                    <SelectContent>
                      {QUANTITY_KIND_OPTIONS_PT.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t`Descrição (opcional)`}>
                  <Input
                    placeholder={t`Ex.: Balanças classe II`}
                    value={form.description}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, description: e.target.value }))
                    }
                  />
                </Field>
              </FormRow>

              {accreditationOptions.length > 1 ? (
                <Field
                  label={t`Acreditação`}
                  description={t`O número que o certificado imprime quando o resultado cai nesta linha.`}
                >
                  <Select
                    value={
                      form.accreditationId === null
                        ? 'primary'
                        : String(form.accreditationId)
                    }
                    onValueChange={(value) =>
                      setForm((f) => ({
                        ...f,
                        accreditationId:
                          value === 'primary' || value === null
                            ? null
                            : Number(value),
                      }))
                    }
                  >
                    <SelectTrigger>
                      {form.accreditationId === null
                        ? t`A principal (${accreditationLabel(null) ?? ''})`
                        : accreditationLabel(form.accreditationId)}
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="primary">
                        {t`A principal (${accreditationLabel(null) ?? ''})`}
                      </SelectItem>
                      {accreditationOptions.map((option) => (
                        <SelectItem key={option.id} value={String(option.id)}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              ) : null}

              <FormRow>
                <Field label={t`Tipo de instrumento`}>
                  <Select
                    value={
                      form.assetTypeId === null
                        ? 'any'
                        : String(form.assetTypeId)
                    }
                    onValueChange={(value) =>
                      setForm((f) => ({
                        ...f,
                        assetTypeId:
                          value === 'any' || value === null
                            ? null
                            : Number(value),
                      }))
                    }
                  >
                    <SelectTrigger>
                      {assetTypeName(form.assetTypeId) ??
                        t`Qualquer tipo de instrumento`}
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="any">
                        {t`Qualquer tipo de instrumento`}
                      </SelectItem>
                      {assetTypes.map((type) => (
                        <SelectItem key={type.id} value={String(type.id)}>
                          {assetTypeLabel(type.slug, type.name)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t`Métodos`}>
                  <Select
                    value={form.methodMode}
                    onValueChange={(value) =>
                      setForm((f) => ({
                        ...f,
                        methodMode: value === 'some' ? 'some' : 'all',
                      }))
                    }
                  >
                    <SelectTrigger>
                      {form.methodMode === 'all'
                        ? t`Qualquer método`
                        : t`Só os métodos escolhidos`}
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t`Qualquer método`}</SelectItem>
                      <SelectItem value="some">
                        {t`Só os métodos escolhidos`}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </FormRow>
              {form.methodMode === 'some' ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 font-medium text-sm">
                    {t`Métodos cobertos por esta linha`}
                  </legend>
                  {methods.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                      {t`O laboratório ainda não tem métodos.`}
                    </p>
                  ) : (
                    methods.map((method) => (
                      <label
                        key={method.rootId}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={form.methodRootIds.includes(method.rootId)}
                          onCheckedChange={(checked) =>
                            setForm((f) => ({
                              ...f,
                              methodRootIds: checked
                                ? [...f.methodRootIds, method.rootId]
                                : f.methodRootIds.filter(
                                    (id) => id !== method.rootId,
                                  ),
                            }))
                          }
                        />
                        {method.name}
                      </label>
                    ))
                  )}
                  {form.methodRootIds.length === 0 ? (
                    <p className="text-sm text-warning-foreground">
                      {t`Sem método escolhido, a linha não cobre nenhuma calibração.`}
                    </p>
                  ) : null}
                </fieldset>
              ) : null}

              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2 font-medium text-sm">{t`Faixa`}</legend>
                <FormRow columns={3}>
                  <Field label={t`De`}>
                    <Input
                      type="number"
                      inputMode="decimal"
                      className="tabular-nums"
                      placeholder={t`Ex.: 0`}
                      value={form.rangeMin}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, rangeMin: e.target.value }))
                      }
                    />
                  </Field>
                  <Field label={t`Até`}>
                    <Input
                      type="number"
                      inputMode="decimal"
                      className="tabular-nums"
                      placeholder={t`Ex.: 500`}
                      value={form.rangeMax}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, rangeMax: e.target.value }))
                      }
                    />
                  </Field>
                  <Field
                    label={t({
                      message: 'Unidade',
                      context: 'unit of measure',
                    })}
                  >
                    <Select
                      value={form.rangeUnit}
                      onValueChange={(value) =>
                        setForm((f) => ({
                          ...f,
                          rangeUnit: value ?? f.rangeUnit,
                        }))
                      }
                    >
                      <SelectTrigger>{form.rangeUnit}</SelectTrigger>
                      <SelectContent>
                        {kindUnits.map((unit) => (
                          <SelectItem key={unit} value={unit}>
                            {unit}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </FormRow>
              </fieldset>

              <fieldset className="flex flex-col gap-3">
                <legend className="mb-2 font-medium text-sm">
                  {t`Menor incerteza declarada (CMC)`}
                </legend>
                <FormRow columns={3}>
                  <Field label={t`Tipo`}>
                    <Select
                      value={form.cmcType}
                      onValueChange={(value) =>
                        setForm((f) => ({
                          ...f,
                          cmcType: value === 'linear' ? 'linear' : 'fixed',
                        }))
                      }
                    >
                      <SelectTrigger>
                        {form.cmcType === 'linear'
                          ? t`Fórmula (a + b·x)`
                          : t`Valor fixo`}
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fixed">{t`Valor fixo`}</SelectItem>
                        <SelectItem value="linear">
                          {t`Fórmula (a + b·x)`}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field
                    label={
                      form.cmcType === 'linear' ? t`Termo fixo (a)` : t`CMC`
                    }
                  >
                    <Input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      className="tabular-nums"
                      placeholder={numberExamplePlaceholder(0.01, 2)}
                      value={form.cmcA}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, cmcA: e.target.value }))
                      }
                    />
                  </Field>
                  <Field
                    label={t({
                      message: 'Unidade',
                      context: 'unit of measure',
                    })}
                  >
                    <Select
                      value={form.cmcUnit}
                      onValueChange={(value) =>
                        setForm((f) => ({ ...f, cmcUnit: value ?? f.cmcUnit }))
                      }
                    >
                      <SelectTrigger>{form.cmcUnit}</SelectTrigger>
                      <SelectContent>
                        {kindUnits.map((unit) => (
                          <SelectItem key={unit} value={unit}>
                            {unit}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </FormRow>
                {form.cmcType === 'linear' ? (
                  <Field
                    label={t`Coeficiente por unidade de leitura (b)`}
                    description={linearHint}
                  >
                    <Input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      className="tabular-nums"
                      placeholder={numberExamplePlaceholder(0.0001, 4)}
                      value={form.cmcB}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, cmcB: e.target.value }))
                      }
                    />
                  </Field>
                ) : null}
              </fieldset>

              <FormRow>
                <Field label={t`Vigente de (opcional)`}>
                  <DateInput
                    value={form.validFrom}
                    onChange={(date) =>
                      setForm((f) => ({ ...f, validFrom: date }))
                    }
                  />
                </Field>
                <Field label={t`Vigente até (opcional)`}>
                  <DateInput
                    value={form.validUntil}
                    onChange={(date) =>
                      setForm((f) => ({ ...f, validUntil: date }))
                    }
                  />
                </Field>
              </FormRow>
            </DialogPanel>

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={saveMutation.isPending}
                onClick={() => setDialogOpen(false)}
              >
                {t`Cancelar`}
              </Button>
              <Button
                type="submit"
                loading={saveMutation.isPending}
                disabled={!canSave}
              >
                {t`Salvar linha`}
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>

      <ConfirmActionDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        destructive
        pending={deleteMutation.isPending}
        title={t`Remover a linha de ${deleteQuantity}?`}
        description={
          deleteTarget
            ? t`Faixa ${deleteRangeMin} a ${deleteRangeMax} ${deleteRangeUnit}, CMC ${deleteCmc}. Calibrações nessa faixa deixam de estar dentro do escopo e passam a sair sem o símbolo de acreditação.`
            : ''
        }
        confirmLabel={t`Remover linha`}
        finalFocus={settingsFocusTarget}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
    </SettingsPage>
  )
}
