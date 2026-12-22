import { CurveFitSection } from './curve-fit-section'
import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { i18n } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { useMemo, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  EllipsisIcon,
  PlayIcon,
  SaveIcon,
  SendIcon,
  Trash2Icon,
} from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@calibra-facil/ui/menu'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Textarea } from '@calibra-facil/ui/textarea'
import { useAssetTypesData } from '@/features/assets/queries'
import { Field } from '@calibra-facil/ui/field'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { Panel, PanelHeader } from '@calibra-facil/ui/instrument-panel'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { RevisionStamp } from '@calibra-facil/ui/revision-stamp'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { cn } from '@calibra-facil/ui/utils'
import {
  METHOD_VALIDATION_OPERATORS,
  METHOD_VALIDATION_SEVERITIES,
  UNCERTAINTY_DISTRIBUTIONS,
} from '@calibra-facil/shared'
import { pickOption } from './vocabulary'

import { cloneMethodDraft } from './adapters'
import {
  compileMethodDraft,
  previewMethodDraft,
  publishMethodDraft,
  requestMethodApproval,
} from './api'
import { CertificateContentSection } from './certificate-content-section'
import { COMPILE_PANEL_ID, CompilePreviewPanel } from './compile-preview-panel'
import {
  addDraftCertificateSection,
  addDraftFormula,
  addDraftInput,
  addDraftMeasurementModel,
  addDraftUncertainty,
  addDraftValidation,
  addDraftVariable,
  applyDraftPatch,
  removeDraftCertificateSection,
  setDraftInputType,
  updateDraftCertificate,
  updateDraftCertificateSection,
  updateDraftFormula,
  updateDraftInput,
  updateDraftMeasurementModel,
  updateDraftUncertainty,
  updateDraftValidation,
  updateDraftVariable,
} from './draft-operations'
import { FormulaEditor } from './formula-editor'
import { InputsSection } from './inputs-section'
import { MeasurementModelEditor } from './measurement-model-editor'
import { PooledRepeatabilitySection } from './pooled-repeatability-section'
import { buildInitialSampleData, parseJsonObject } from './sample-data'
import { CoverageChoice } from './coverage-choice'
import { CoverageRuleChoice } from './coverage-rule-choice'
import {
  methodCoverageValue,
  methodCoverageWithMode,
  methodCoverageWithValue,
  methodCoverageClaim,
  methodCoverageWithClaim,
  methodCoverageWithRule,
  alignLinkedCoverage,
  linkedCoverageConflicts,
} from './measurement-model-forms'
import { SectionCard } from './section-card'
import type {
  MethodCompileResult,
  MethodDraftCertificateContent,
  MethodDraft,
  MethodDraftCoverage,
  MethodDraftFormula,
  MethodDraftInput,
  MethodDraftInputType,
  MethodDraftMeasurementModel,
  MethodDraftUncertaintyComponent,
  MethodDraftValidation,
  MethodDraftVariableBinding,
  MethodPreviewResult,
} from './types'
import { VariableEditor } from './variable-editor'
import { enumLabel } from './enum-labels'
import { methodVariableGlossary } from '@/features/methods/variable-glossary'

interface MethodBuilderProps {
  initialDraft: MethodDraft
  onSave: (draft: MethodDraft) => void | Promise<unknown>
  onCancel: () => void
  onPublished?: () => void
  isSaving?: boolean
  isNew?: boolean
}

const validationOperators = METHOD_VALIDATION_OPERATORS

const distributionOptions = UNCERTAINTY_DISTRIBUTIONS

const SECTION_NAV = [
  { id: 'mb-identificacao', label: msg`Identificação` },
  { id: 'mb-campos', label: msg`Campos` },
  { id: 'mb-variaveis', label: msg`Variáveis` },
  { id: 'mb-formulas', label: msg`Fórmulas` },
  { id: 'mb-validacoes', label: msg`Validações` },
  { id: 'mb-repetibilidade', label: msg`Repetibilidade` },
  { id: 'mb-modelos', label: msg`Modelos GUM` },
  { id: 'mb-incerteza', label: msg`Incerteza` },
  { id: 'mb-certificado', label: msg`Certificado` },
]

const INSET_ROW = 'rounded-lg border bg-muted/32 p-3'

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth'
}

function jumpToSection(id: string) {
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
}

function jumpToDiagnostics() {
  const target = document.getElementById(COMPILE_PANEL_ID)
  if (!target) return
  target.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
  target.focus({ preventScroll: true })
}

function parseValidationOperator(
  value: string | null,
): MethodDraftValidation['operator'] {
  return pickOption(validationOperators, value, '<')
}

function parseValidationSeverity(
  value: string | null,
): MethodDraftValidation['severity'] {
  return pickOption(METHOD_VALIDATION_SEVERITIES, value, 'error')
}

function parseUncertaintyDistribution(
  value: string | null,
): MethodDraftUncertaintyComponent['distribution'] {
  return pickOption(distributionOptions, value, 'normal')
}

export function MethodBuilder({
  initialDraft,
  onSave,
  onCancel,
  onPublished,
  isSaving = false,
  isNew = false,
}: MethodBuilderProps) {
  const [draft, setDraft] = useState(() => cloneMethodDraft(initialDraft))
  const glossary = methodVariableGlossary({
    dataFields: draft.inputs,
    formulas: draft.formulas,
    measurementModels: draft.measurementModels,
  })
  const [sampleDataText, setSampleDataText] = useState(() =>
    JSON.stringify(buildInitialSampleData(initialDraft), null, 2),
  )
  const [compileResult, setCompileResult] =
    useState<MethodCompileResult | null>(null)
  const [compileFailed, setCompileFailed] = useState(false)
  const [previewResult, setPreviewResult] =
    useState<MethodPreviewResult | null>(null)

  const jumpAfterMenu = useRef(false)

  const { data: assetTypesData } = useAssetTypesData()

  const compileMutation = useMutation({
    mutationFn: compileMethodDraft,
    onSuccess: (result) => {
      setCompileFailed(false)
      setCompileResult(result)
      setPreviewResult(null)
      const errors = result.diagnostics.filter(
        (diagnostic) => diagnostic.severity === 'error',
      ).length
      const warnings = result.diagnostics.filter(
        (diagnostic) => diagnostic.severity === 'warning',
      ).length
      if (errors > 0) {
        toast.error(
          plural(errors, {
            0: 'Compilação com 0 erros',
            one: 'Compilação com # erro',
            other: 'Compilação com # erros',
          }),
          { description: t`Veja os diagnósticos e corrija antes de publicar.` },
        )
      } else if (warnings > 0) {
        toast.warning(
          plural(warnings, {
            0: 'Compilação concluída com 0 avisos',
            one: 'Compilação concluída com # aviso',
            other: 'Compilação concluída com # avisos',
          }),
        )
      } else {
        toast.success(t`Compilação concluída`)
      }
    },
    onError: (error) => {
      toast.error(error.message)
      setCompileFailed(true)
      const reason = error.message
      setCompileResult({
        diagnostics: [
          {
            severity: 'warning',
            message: t`Endpoint de compilação ainda não respondeu: ${reason}`,
          },
        ],
        normalForms: [],
      })
    },
  })

  const previewMutation = useMutation({
    mutationFn: async () => {
      const sampleData = parseJsonObject(sampleDataText)
      return previewMethodDraft({ draft, sampleData })
    },
    onSuccess: (result) => {
      setPreviewResult(result)
      const errors = result.diagnostics.filter(
        (diagnostic) => diagnostic.severity === 'error',
      ).length
      const warnings = result.diagnostics.filter(
        (diagnostic) => diagnostic.severity === 'warning',
      ).length
      if (errors > 0) {
        toast.error(
          plural(errors, {
            0: 'Preview com 0 erros',
            one: 'Preview com # erro',
            other: 'Preview com # erros',
          }),
          {
            description: t`Veja os diagnósticos antes de confiar nos resultados.`,
          },
        )
      } else if (warnings > 0) {
        toast.warning(
          plural(warnings, {
            0: 'Preview calculado com 0 avisos',
            one: 'Preview calculado com # aviso',
            other: 'Preview calculado com # avisos',
          }),
        )
      } else {
        toast.success(t`Preview calculado`)
      }
    },
    onError: (error) => {
      toast.error(error.message)
      const reason = error.message
      setPreviewResult({
        diagnostics: [
          {
            severity: 'warning',
            message: t`Endpoint de preview ainda não respondeu: ${reason}`,
          },
        ],
        results: {},
      })
    },
  })

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!draft.id) {
        throw new Error(t`Salve o método antes de enviar para revisão`)
      }

      if (draft.status === 'DRAFT') {
        await onSave(draft)
        const sampleData = parseJsonObject(sampleDataText)
        return requestMethodApproval(draft.id, sampleData)
      }

      const sampleData = parseJsonObject(sampleDataText)
      return publishMethodDraft({
        methodId: draft.id,
        sampleData,
        reasonForChange: 'Publicação pelo Method Builder',
      })
    },
    onSuccess: () => {
      toast.success(
        draft.status === 'DRAFT'
          ? t`Método enviado para revisão`
          : t`Método publicado`,
      )
      onPublished?.()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const diagnostics = useMemo(() => {
    return [
      ...(compileResult?.diagnostics ?? []),
      ...(previewResult?.diagnostics ?? []),
    ]
  }, [compileResult, previewResult])

  const hasCompileErrors = diagnostics.some(
    (diagnostic) => diagnostic.severity === 'error',
  )

  function replaceDraft(nextDraft: MethodDraft) {
    setCompileResult(null)
    setCompileFailed(false)
    setPreviewResult(null)
    setDraft(nextDraft)
  }

  function setCoverage(coverage: MethodDraftCoverage | undefined) {
    const { coverage: _previous, ...rest } = draft
    replaceDraft(coverage ? { ...rest, coverage } : rest)
  }

  function updateDraft(patch: Partial<MethodDraft>) {
    replaceDraft(applyDraftPatch(draft, patch))
  }

  function addInput() {
    replaceDraft(addDraftInput(draft))
  }

  function updateInput(index: number, patch: Partial<MethodDraftInput>) {
    replaceDraft(updateDraftInput(draft, index, patch))
  }

  function updateInputType(index: number, type: MethodDraftInputType) {
    replaceDraft(setDraftInputType(draft, index, type))
  }

  function addFormula() {
    replaceDraft(addDraftFormula(draft))
  }

  function updateFormula(index: number, patch: Partial<MethodDraftFormula>) {
    replaceDraft(updateDraftFormula(draft, index, patch))
  }

  function addMeasurementModel() {
    replaceDraft(addDraftMeasurementModel(draft))
  }

  function updateMeasurementModel(
    index: number,
    next: MethodDraftMeasurementModel,
  ) {
    replaceDraft(updateDraftMeasurementModel(draft, index, next))
  }

  function addValidation() {
    replaceDraft(addDraftValidation(draft))
  }

  function updateValidation(
    index: number,
    patch: Partial<MethodDraftValidation>,
  ) {
    replaceDraft(updateDraftValidation(draft, index, patch))
  }

  function addUncertainty() {
    replaceDraft(addDraftUncertainty(draft))
  }

  function updateUncertainty(
    index: number,
    patch: Partial<MethodDraftUncertaintyComponent>,
  ) {
    replaceDraft(updateDraftUncertainty(draft, index, patch))
  }

  function addVariable() {
    replaceDraft(addDraftVariable(draft))
  }

  function updateVariable(index: number, binding: MethodDraftVariableBinding) {
    replaceDraft(updateDraftVariable(draft, index, binding))
  }

  function updateCertificate(patch: Partial<MethodDraftCertificateContent>) {
    replaceDraft(updateDraftCertificate(draft, patch))
  }

  function addCertificateSection() {
    replaceDraft(addDraftCertificateSection(draft))
  }

  function updateCertificateSection(
    index: number,
    section: NonNullable<MethodDraftCertificateContent['sections']>[number],
  ) {
    replaceDraft(updateDraftCertificateSection(draft, index, section))
  }

  function removeCertificateSection(index: number) {
    replaceDraft(removeDraftCertificateSection(draft, index))
  }

  function handleSave() {
    onSave(draft)
  }

  const errorCount = diagnostics.filter(
    (diagnostic) => diagnostic.severity === 'error',
  ).length

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{
          label: t`Métodos de calibração`,
          render: <button type="button" onClick={onCancel} />,
        }}
        title={isNew ? t`Novo método` : draft.name.trim() || t`Método sem nome`}
        titleAdornment={
          isNew ? null : (
            <>
              <MethodStatusBadge status={draft.status} />
              <RevisionStamp revision={draft.version} />
            </>
          )
        }
        meta={
          isNew || !draft.assetTypeId
            ? undefined
            : [
                {
                  label:
                    assetTypesData?.data.find(
                      (type) => type.id === draft.assetTypeId,
                    )?.name ?? t`Tipo de instrumento`,
                },
              ]
        }
        description={t`Monte o rascunho por seções, compile as fórmulas e confira o resultado no preview antes de enviar para revisão.`}
      />

      <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <nav
            aria-label={t`Seções do método`}
            className="sticky top-0 z-10 -mx-1 flex gap-1 overflow-x-auto bg-background/88 px-1 py-2 backdrop-blur"
          >
            {SECTION_NAV.map((section) => (
              <button
                key={section.id}
                type="button"
                onClick={() => jumpToSection(section.id)}
                className="shrink-0 rounded-lg px-2.5 py-1 font-medium text-muted-foreground text-xs transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {i18n._(section.label)}
              </button>
            ))}
          </nav>
          <div className="space-y-4">
            <Panel id="mb-identificacao" className="scroll-mt-16 p-4 sm:p-5">
              <PanelHeader
                title={t`Dados do método`}
                description={t`Dados persistidos no rascunho.`}
              />
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Field label={t`Nome`}>
                  <Input
                    value={draft.name}
                    onChange={(event) =>
                      updateDraft({ name: event.target.value })
                    }
                    placeholder={t`Ex.: Calibração de balança`}
                  />
                </Field>
                <Field label={t`Tipo de instrumento`}>
                  <Select
                    value={
                      draft.assetTypeId ? String(draft.assetTypeId) : 'none'
                    }
                    onValueChange={(value) =>
                      updateDraft({
                        assetTypeId:
                          value === 'none' ? undefined : Number(value),
                      })
                    }
                  >
                    <SelectTrigger>
                      <span>
                        {draft.assetTypeId
                          ? (assetTypesData?.data.find(
                              (type) => type.id === draft.assetTypeId,
                            )?.name ?? t`Tipo selecionado`)
                          : t`Sem vínculo`}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t`Sem vínculo`}</SelectItem>
                      {assetTypesData?.data.map((type) => (
                        <SelectItem key={type.id} value={String(type.id)}>
                          {assetTypeLabel(type.slug, type.name)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <div className="md:col-span-2">
                  <Field label={t`Descrição`}>
                    <Textarea
                      value={draft.description ?? ''}
                      onChange={(event) =>
                        updateDraft({ description: event.target.value })
                      }
                      rows={3}
                    />
                  </Field>
                </div>
                <p className="md:col-span-2 text-muted-foreground text-xs">
                  {t`O símbolo de acreditação não depende do método: o escopo da acreditação cadastrado em Configurações decide, ponto a ponto, se cada calibração está dentro ou fora do escopo.`}
                </p>
              </div>
            </Panel>

            <div id="mb-campos" className="scroll-mt-16">
              <InputsSection
                inputs={draft.inputs}
                onAddInput={addInput}
                onInputChange={updateInput}
                onInputTypeChange={updateInputType}
                onInputsChange={(inputs) => updateDraft({ inputs })}
              />
            </div>

            <SectionCard
              id="mb-variaveis"
              title={t`Variáveis`}
              description={t`Bindings usados pelas fórmulas compiladas.`}
              actionLabel={t`Adicionar variável`}
              onAction={addVariable}
              count={draft.variables.length}
              emptyText={t`Sem variáveis: as fórmulas usam os campos de entrada diretamente.`}
            >
              {draft.variables.map((variable, index) => (
                <VariableEditor
                  key={index}
                  variable={variable}
                  inputs={draft.inputs}
                  onChange={(binding) => updateVariable(index, binding)}
                  onRemove={() =>
                    updateDraft({
                      variables: draft.variables.filter(
                        (_, itemIndex) => itemIndex !== index,
                      ),
                    })
                  }
                />
              ))}
            </SectionCard>

            <SectionCard
              id="mb-formulas"
              title={t`Fórmulas`}
              description={t`Expressões que serão normalizadas pelo compilador.`}
              actionLabel={t`Adicionar fórmula`}
              onAction={addFormula}
              count={draft.formulas.length}
              emptyText={t`Nenhuma fórmula ainda. Adicione a primeira para calcular o resultado.`}
            >
              <div className={INSET_ROW}>
                <p className="mb-2 text-pretty text-muted-foreground text-xs">
                  {t`A abrangência que as fórmulas leem como coverage_probability ou coverage_factor. O certificado declara esta mesma abrangência.`}
                </p>
                <CoverageChoice
                  allowUndeclared
                  mode={draft.coverage?.kind ?? null}
                  value={
                    draft.coverage ? methodCoverageValue(draft.coverage) : ''
                  }
                  claim={
                    draft.coverage ? methodCoverageClaim(draft.coverage) : ''
                  }
                  onModeChange={(mode) =>
                    setCoverage(methodCoverageWithMode(draft.coverage, mode))
                  }
                  onValueChange={(text) => {
                    if (draft.coverage) {
                      setCoverage(methodCoverageWithValue(draft.coverage, text))
                    }
                  }}
                  onClaimChange={(text) => {
                    if (draft.coverage) {
                      setCoverage(methodCoverageWithClaim(draft.coverage, text))
                    }
                  }}
                />
                {draft.coverage?.kind === 'probability' ? (
                  <div className="mt-3">
                    <CoverageRuleChoice
                      rule={draft.coverage.degreesOfFreedomRule}
                      onRuleChange={(rule) => {
                        if (draft.coverage) {
                          setCoverage(
                            methodCoverageWithRule(draft.coverage, rule),
                          )
                        }
                      }}
                    />
                  </div>
                ) : null}
              </div>
              {draft.formulas.map((formula, index) => (
                <FormulaEditor
                  key={index}
                  formula={formula}
                  inputs={draft.inputs}
                  glossary={glossary}
                  onChange={(patch) => updateFormula(index, patch)}
                  onRemove={() =>
                    updateDraft({
                      formulas: draft.formulas.filter(
                        (_, itemIndex) => itemIndex !== index,
                      ),
                    })
                  }
                />
              ))}
            </SectionCard>

            <SectionCard
              id="mb-validacoes"
              title={t`Validações`}
              description={t`Critérios avaliados pelo servidor.`}
              actionLabel={t`Adicionar validação`}
              onAction={addValidation}
              count={draft.validations.length}
              emptyText={t`Nenhum critério de aceitação. Adicione um para o servidor validar o resultado.`}
            >
              {draft.validations.map((validation, index) => (
                <div key={index} className={INSET_ROW}>
                  <div className="grid gap-3 md:grid-cols-[1fr_90px_1fr_120px_auto]">
                    <Field label={t`Esquerda`}>
                      <Input
                        value={validation.leftExpression}
                        onChange={(event) =>
                          updateValidation(index, {
                            leftExpression: event.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field label={t`Operador`}>
                      <Select
                        value={validation.operator}
                        onValueChange={(value) =>
                          updateValidation(index, {
                            operator: parseValidationOperator(value),
                          })
                        }
                      >
                        <SelectTrigger>
                          <span>{validation.operator}</span>
                        </SelectTrigger>
                        <SelectContent>
                          {validationOperators.map((operator) => (
                            <SelectItem key={operator} value={operator}>
                              {operator}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label={t`Direita`}>
                      <Input
                        value={validation.rightExpression}
                        onChange={(event) =>
                          updateValidation(index, {
                            rightExpression: event.target.value,
                          })
                        }
                      />
                    </Field>
                    <Field label={t`Severidade`}>
                      <Select
                        value={validation.severity}
                        onValueChange={(value) =>
                          updateValidation(index, {
                            severity: parseValidationSeverity(value),
                          })
                        }
                      >
                        <SelectTrigger>
                          <span>{enumLabel(validation.severity)}</span>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="error">
                            {enumLabel('error')}
                          </SelectItem>
                          <SelectItem value="warning">
                            {enumLabel('warning')}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <div className="flex items-end justify-end">
                      <IconButton
                        label={t`Remover validação`}
                        icon={Trash2Icon}
                        onClick={() =>
                          updateDraft({
                            validations: draft.validations.filter(
                              (_, itemIndex) => itemIndex !== index,
                            ),
                          })
                        }
                      />
                    </div>
                  </div>
                  <Field label={t`Mensagem`}>
                    <Input
                      value={validation.message}
                      onChange={(event) =>
                        updateValidation(index, { message: event.target.value })
                      }
                    />
                  </Field>
                </div>
              ))}
            </SectionCard>

            <PooledRepeatabilitySection
              pooledRepeatabilities={draft.pooledRepeatabilities}
              onChange={(pooledRepeatabilities) =>
                updateDraft({ pooledRepeatabilities })
              }
            />

            <CurveFitSection
              curveFits={draft.curveFits}
              inputs={draft.inputs}
              formulas={draft.formulas}
              measurementModels={draft.measurementModels}
              onChange={(curveFits) => updateDraft({ curveFits })}
            />

            <SectionCard
              id="mb-modelos"
              title={t`Modelos GUM`}
              description={t`Modelos explícitos de mensurando, fontes de incerteza, fator de abrangência e orçamento.`}
              actionLabel={t`Adicionar modelo`}
              onAction={addMeasurementModel}
              count={draft.measurementModels.length}
              emptyText={t`Sem modelo GUM. Adicione um para declarar mensurando, fontes de incerteza e orçamento.`}
            >
              {draft.measurementModels.map((model, index) => (
                <MeasurementModelEditor
                  key={index}
                  model={model}
                  inputs={draft.inputs}
                  formulas={draft.formulas}
                  pooledRepeatabilities={draft.pooledRepeatabilities}
                  linkableModels={draft.measurementModels
                    .slice(0, index)
                    .map((item) => ({ key: item.key, label: item.label }))}
                  coverageConflicts={linkedCoverageConflicts(
                    draft.measurementModels,
                    index,
                  )}
                  glossary={glossary}
                  onChange={(next) => updateMeasurementModel(index, next)}
                  onAlignCoverage={() =>
                    updateDraft({
                      measurementModels: alignLinkedCoverage(
                        draft.measurementModels,
                        index,
                      ),
                    })
                  }
                  onRemove={() =>
                    updateDraft({
                      measurementModels: draft.measurementModels.filter(
                        (_, itemIndex) => itemIndex !== index,
                      ),
                    })
                  }
                />
              ))}
            </SectionCard>

            <SectionCard
              id="mb-incerteza"
              title={t`Incerteza Tipo B`}
              description={t`Componentes padrão do orçamento de incerteza.`}
              actionLabel={t`Adicionar componente`}
              onAction={addUncertainty}
              count={draft.uncertainty.length}
              emptyText={t`Sem componentes tipo B. Prefira declarar as fontes de incerteza em um modelo GUM.`}
            >
              {draft.uncertainty.length > 0 ? (
                <Alert variant="warning">
                  <CircleAlertIcon />
                  <AlertDescription>
                    {t`Componentes Type B legados exigem modelo GUM explícito antes da publicação regulada.`}
                  </AlertDescription>
                </Alert>
              ) : null}
              {draft.uncertainty.map((component, index) => (
                <div
                  key={index}
                  className={cn(
                    'grid gap-3 md:grid-cols-[1fr_120px_160px_120px_auto]',
                    INSET_ROW,
                  )}
                >
                  <Field label={t`Nome`}>
                    <Input
                      value={component.name}
                      onChange={(event) =>
                        updateUncertainty(index, { name: event.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label={t({ message: 'Valor', context: 'measured value' })}
                  >
                    <Input
                      type="number"
                      value={component.value}
                      onChange={(event) =>
                        updateUncertainty(index, {
                          value: Number(event.target.value),
                        })
                      }
                    />
                  </Field>
                  <Field label={t`Distribuição`}>
                    <Select
                      value={component.distribution}
                      onValueChange={(value) =>
                        updateUncertainty(index, {
                          distribution: parseUncertaintyDistribution(value),
                        })
                      }
                    >
                      <SelectTrigger>
                        <span>{enumLabel(component.distribution)}</span>
                      </SelectTrigger>
                      <SelectContent>
                        {distributionOptions.map((distribution) => (
                          <SelectItem key={distribution} value={distribution}>
                            {enumLabel(distribution)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label={t`Graus`}>
                    <Input
                      type="number"
                      value={component.degreesOfFreedom ?? 50}
                      onChange={(event) =>
                        updateUncertainty(index, {
                          degreesOfFreedom: Number(event.target.value),
                        })
                      }
                    />
                  </Field>
                  <div className="flex items-end justify-end">
                    <IconButton
                      label={t`Remover componente`}
                      icon={Trash2Icon}
                      onClick={() =>
                        updateDraft({
                          uncertainty: draft.uncertainty.filter(
                            (_, itemIndex) => itemIndex !== index,
                          ),
                        })
                      }
                    />
                  </div>
                </div>
              ))}
            </SectionCard>

            <div id="mb-certificado" className="scroll-mt-16">
              <CertificateContentSection
                certificate={draft.certificate}
                hasToleranceLimits={draft.formulas.some(
                  (formula) =>
                    formula.reporting?.role === 'tolerance_lower_limit' ||
                    formula.reporting?.role === 'tolerance_upper_limit',
                )}
                onCertificateChange={updateCertificate}
                onAddSection={addCertificateSection}
                onSectionChange={updateCertificateSection}
                onSectionRemove={removeCertificateSection}
              />
            </div>
          </div>
        </div>

        <CompilePreviewPanel
          glossary={glossary}
          compileResult={compileResult}
          compileFailed={compileFailed}
          diagnostics={diagnostics}
          previewResult={previewResult}
          sampleDataText={sampleDataText}
          onSampleDataTextChange={setSampleDataText}
        />
      </div>

      <FormActions
        status={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {errorCount > 0 ? (
              <StatusBadge tone="critical">
                {plural(errorCount, {
                  0: '0 erros na compilação',
                  one: '# erro na compilação',
                  other: '# erros na compilação',
                })}
              </StatusBadge>
            ) : compileFailed ? (
              <StatusBadge tone="warning">{t`Compilação não concluída`}</StatusBadge>
            ) : compileResult ? (
              <StatusBadge tone="ok">{t`Compilado sem erros`}</StatusBadge>
            ) : (
              <span className="max-sm:hidden">{t`Ainda não compilado`}</span>
            )}
            {compileResult ? (
              <Button
                type="button"
                variant="link"
                size="xs"
                className="max-sm:hidden xl:hidden"
                onClick={jumpToDiagnostics}
              >
                {t`Ver diagnósticos`}
              </Button>
            ) : null}
          </span>
        }
      >
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          className="max-sm:hidden"
        >
          {t`Cancelar`}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => compileMutation.mutate(draft)}
          loading={compileMutation.isPending}
          className="max-sm:hidden"
        >
          <CircleCheckIcon />
          {t`Compilar`}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => previewMutation.mutate()}
          loading={previewMutation.isPending}
          className="max-sm:hidden"
        >
          <PlayIcon />
          {t`Preview`}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => publishMutation.mutate()}
          disabled={!draft.id || hasCompileErrors}
          loading={publishMutation.isPending}
          className="max-sm:hidden"
        >
          {draft.status === 'DRAFT' ? t`Enviar para revisão` : t`Publicar`}
        </Button>
        <Menu
          onOpenChangeComplete={(open) => {
            if (!open && jumpAfterMenu.current) {
              jumpAfterMenu.current = false
              jumpToDiagnostics()
            }
          }}
        >
          <MenuTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t`Mais ações do método`}
                className="sm:hidden"
              />
            }
          >
            <EllipsisIcon />
          </MenuTrigger>
          <MenuPopup align="end" side="top">
            {compileResult ? (
              <MenuItem
                onClick={() => {
                  jumpAfterMenu.current = true
                }}
                className="xl:hidden"
              >
                <CircleAlertIcon className="mr-2 size-4" />
                {t`Ver diagnósticos`}
              </MenuItem>
            ) : null}
            <MenuItem
              onClick={() => compileMutation.mutate(draft)}
              disabled={compileMutation.isPending}
            >
              <CircleCheckIcon className="mr-2 size-4" />
              {t`Compilar`}
            </MenuItem>
            <MenuItem
              onClick={() => previewMutation.mutate()}
              disabled={previewMutation.isPending}
            >
              <PlayIcon className="mr-2 size-4" />
              {t`Preview`}
            </MenuItem>
            <MenuItem
              onClick={() => publishMutation.mutate()}
              disabled={
                !draft.id || hasCompileErrors || publishMutation.isPending
              }
            >
              <SendIcon className="mr-2 size-4" />
              {draft.status === 'DRAFT' ? t`Enviar para revisão` : t`Publicar`}
            </MenuItem>
            <MenuItem onClick={onCancel}>{t`Cancelar`}</MenuItem>
          </MenuPopup>
        </Menu>
        <Button type="button" onClick={handleSave} loading={isSaving}>
          <SaveIcon />
          {t`Salvar`}
        </Button>
      </FormActions>
    </PageContainer>
  )
}

function IconButton({
  label,
  icon: Icon,
  onClick,
}: {
  label: string
  icon: typeof Trash2Icon
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      onClick={onClick}
    >
      <Icon className="h-4 w-4" />
    </Button>
  )
}
