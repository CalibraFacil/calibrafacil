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
import { AccreditedScopeIcon } from '@calibra-facil/ui/metrology-icons'
import { formatNumber } from '@calibra-facil/shared/format'

import { useDashboardUnits } from '@/hooks/use-dashboard-units'
import {
  buildScopeLinePayload,
  canSaveScopeLine,
  emptyScopeLineForm,
  formatCmcExpression,
  formatVigencia,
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
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { useHasPermission } from '@/components/permission-gate'
import { Field } from '@calibra-facil/ui/field'
import { DateInput } from '@/components/ui/date-input'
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
import { settingsKeys } from '@/features/settings/keys'
import { numberExamplePlaceholder } from '@/lib/number-input'

import { settingsFocusTarget } from './focus'
import { StagedChoice } from './staged-choice'
import { useLabAccreditationUsesSeal } from './lab-accreditation'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = msg`Escopo acreditado (CMC)`
const PAGE_DESCRIPTION = msg`As linhas do escopo publicado pela Cgcre: grandeza, faixa e a menor incerteza que o laboratório pode declarar. Certificados acreditados são conferidos contra elas na submissão e na assinatura.`
// A laboratory accredited by another body (#416).
const PAGE_DESCRIPTION_OTHER_BODY = msg`As linhas do escopo publicado pelo organismo de acreditação: grandeza, faixa e a menor incerteza que o laboratório pode declarar. Certificados acreditados são conferidos contra elas na submissão e na assinatura.`

type EnforcementMode = 'warn' | 'enforce'

/** With Cgcre the certificate carries the seal; any other body, the accreditation as text. */
const ENFORCEMENT_OPTIONS = (
  usesSeal: boolean,
): ReadonlyArray<{
  value: EnforcementMode
  label: string
  hint: string
}> => [
  {
    value: 'enforce',
    label: t`Bloquear emissão acreditada`,
    hint: usesSeal
      ? t`A aprovação só passa com justificativa documentada e o certificado sai sem o selo de acreditação.`
      : t`A aprovação só passa com justificativa documentada e o certificado sai sem a acreditação.`,
  },
  {
    value: 'warn',
    label: t`Apenas avisar`,
    hint: usesSeal
      ? t`O sistema mostra o aviso e não impede a aprovação, mas o certificado que viola o escopo sai sem o selo. Use só durante uma transição.`
      : t`O sistema mostra o aviso e não impede a aprovação, mas o certificado que viola o escopo sai sem a acreditação. Use só durante uma transição.`,
  },
]

export function AccreditedScopeSettingsPage() {
  const usesSeal = useLabAccreditationUsesSeal()
  const pageDescription = usesSeal
    ? PAGE_DESCRIPTION
    : PAGE_DESCRIPTION_OTHER_BODY
  const queryClient = useQueryClient()
  // The issuance guard is organization-wide: unit admins edit scope lines only.
  const canSetEnforcement = useHasPermission({ settings: ['update'] })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [form, setForm] = useState<ScopeLineFormState>(emptyScopeLineForm)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [pendingMode, setPendingMode] = useState<EnforcementMode | null>(null)
  const [modeOpen, setModeOpen] = useState(false)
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

  const enforcementMutation = useMutation({
    mutationFn: async (mode: 'warn' | 'enforce') =>
      calibraApi.accreditedScope.setEnforcementMode({ body: { mode } }),
    onSuccess: (result) => {
      invalidate()
      setModeOpen(false)
      toast.success(result.message)
    },
    onError: () => {
      toast.error(t`Erro ao alterar o modo da guarda`)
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
          icon={AccreditedScopeIcon}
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

  // Never the "nenhuma linha" claim (or a guard mode) the page did not read.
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

  const enforcementMode: EnforcementMode =
    scopeData?.enforcementMode === 'warn' ? 'warn' : 'enforce'
  const guardTone = enforcementMode === 'enforce' ? 'ok' : 'warning'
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
                tone: guardTone,
                label:
                  enforcementMode === 'enforce'
                    ? t`Guarda: bloqueia emissão`
                    : t`Guarda: apenas avisa`,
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
          title={t`Guarda de emissão`}
          description={t`Como o sistema reage quando um certificado acreditado viola o escopo: ponto fora da faixa ou incerteza menor que a CMC.`}
        >
          {scopeData ? (
            <StagedChoice
              aria-label={t`Reação a violação do escopo`}
              value={enforcementMode}
              disabled={!canSetEnforcement}
              pending={enforcementMutation.isPending}
              options={ENFORCEMENT_OPTIONS(usesSeal)}
              onApply={(mode) => {
                // Tightening the guard needs no second look; loosening it does.
                if (mode === 'enforce') {
                  enforcementMutation.mutate(mode)
                  return
                }
                setPendingMode(mode)
                setModeOpen(true)
              }}
            />
          ) : (
            <Skeleton className="h-28 w-full rounded-xl" />
          )}
          <p className="text-muted-foreground text-sm">
            {usesSeal
              ? scopeData?.enforcementModeIsDefault
                ? t`Em qualquer modo, o selo só é aplicado quando todos os pontos foram comparados ao escopo e nenhum é adverso. Esta é a configuração padrão: laboratórios com acreditação ativa bloqueiam.`
                : t`Em qualquer modo, o selo só é aplicado quando todos os pontos foram comparados ao escopo e nenhum é adverso.`
              : scopeData?.enforcementModeIsDefault
                ? t`Em qualquer modo, a acreditação só é impressa quando todos os pontos foram comparados ao escopo e nenhum é adverso. Esta é a configuração padrão: laboratórios com acreditação ativa bloqueiam.`
                : t`Em qualquer modo, a acreditação só é impressa quando todos os pontos foram comparados ao escopo e nenhum é adverso.`}
          </p>
          {canSetEnforcement ? null : (
            <p className="text-muted-foreground text-sm">
              {t`Só o administrador da organização altera a guarda.`}
            </p>
          )}
        </SettingsSection>

        <SettingsSection
          title={t`Linhas de escopo`}
          description={t`Uma linha por grandeza e faixa, com a CMC declarada em k=2. Faixas com CMC em degraus entram como linhas separadas.`}
        >
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          ) : lines.length === 0 ? (
            <SettingsEmpty
              icon={AccreditedScopeIcon}
              title={t`Nenhuma linha de escopo`}
              description={t`Sem linhas cadastradas, os certificados acreditados são emitidos sem conferir escopo e CMC.`}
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
                      </>
                    }
                    subtitle={
                      <span className="flex flex-wrap gap-x-4 gap-y-0.5 font-mono">
                        <span>
                          {t`Faixa ${rangeMin} a ${rangeMax} ${rangeUnit}`}
                        </span>
                        <span>CMC {formatCmcExpression(line)}</span>
                        <span>k={formatNumber(line.coverageFactor)}</span>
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
        <DialogContent>
          <form
            className="flex flex-col gap-4"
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

            <div className="flex flex-col gap-5">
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
                  <Field label={t`Unidade`}>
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
                  <Field label={t`Unidade`}>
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
            </div>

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
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={modeOpen}
        onOpenChange={setModeOpen}
        destructive
        pending={enforcementMutation.isPending}
        title={t`Deixar a guarda só avisar?`}
        description={
          usesSeal
            ? t`Certificados acreditados que violem o escopo (ponto fora da faixa ou incerteza abaixo da CMC) deixam de ser bloqueados na aprovação: o sistema só mostra o aviso. Em qualquer modo, um certificado com ponto adverso sai sem o selo de acreditação. A mudança vale para toda a organização.`
            : t`Certificados acreditados que violem o escopo (ponto fora da faixa ou incerteza abaixo da CMC) deixam de ser bloqueados na aprovação: o sistema só mostra o aviso. Em qualquer modo, um certificado com ponto adverso sai sem a acreditação. A mudança vale para toda a organização.`
        }
        confirmLabel={t`Só avisar`}
        onConfirm={() => {
          if (pendingMode) enforcementMutation.mutate(pendingMode)
        }}
      />

      <ConfirmActionDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        destructive
        pending={deleteMutation.isPending}
        title={t`Remover a linha de ${deleteQuantity}?`}
        description={
          deleteTarget
            ? t`Faixa ${deleteRangeMin} a ${deleteRangeMax} ${deleteRangeUnit}, CMC ${deleteCmc}. Certificados acreditados nessa faixa deixam de ser conferidos contra ela e podem ser bloqueados.`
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
