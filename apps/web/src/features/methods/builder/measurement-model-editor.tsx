import { t } from '@lingui/core/macro'
import { PhaseAssignmentFields } from './phase-block-settings'
import { declaredPhaseBlocks } from './phase-blocks'
import { CircleAlertIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'

import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import { Label } from '@calibra-facil/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Field } from '@calibra-facil/ui/field'

import { MEASUREMENT_MODEL_REPORTING_ROLES } from '@calibra-facil/shared'
import { modelReportingRoleLabel } from '@/features/methods/reporting-roles'
import { useId } from 'react'
import { decimalFieldRefusalDetail } from '@/lib/number-input'
import { NumberRefusalNotice } from '@/components/number-refusal-notice'
import { CoverageChoice } from './coverage-choice'
import { CoverageRuleChoice } from './coverage-rule-choice'
import { firstNumericSource } from './draft-operations'
import {
  BOUND_MODES,
  RELATIONSHIP_KINDS,
  SHARED_MODES,
  STANDARD_MODES,
  TYPE_A_MODES,
  UNCERTAINTY_KINDS,
  boundModeLabel,
  boundModeOf,
  coverageOf,
  newRelationship,
  optionalValueFromText,
  parseBoundMode,
  parseRelationshipKind,
  parseSharedMode,
  parseStandardMode,
  parseTypeAMode,
  parseUncertaintyKind,
  relationshipKindLabel,
  sharedModeLabel,
  sharedModeOf,
  standardModeLabel,
  standardModeOf,
  switchCoverageMode,
  withClaimedProbability,
  withDegreesOfFreedomRule,
  withDominantContributionCoverage,
  typeAModeLabel,
  typeAModeOf,
  uncertaintyKindLabel,
  withBoundMode,
  withCoverageValue,
  withSharedMode,
  withStandardMode,
  withTypeAMode,
  withUncertaintyKind,
} from './measurement-model-forms'
import type {
  MethodDraftFormula,
  MethodDraftInput,
  MethodDraftMeasurementModel,
  MethodDraftMeasurementModelQuantity,
  MethodDraftMeasurementModelSource,
  MethodDraftPooledRepeatability,
  MethodDraftRelationship,
  MethodDraftUncertainty,
  MethodDraftValue,
} from './types'
import { FormulaExpression } from '@/features/methods/components/formula-expression'
import {
  variableDisplayName,
  type MethodVariableGlossary,
} from '@/features/methods/variable-glossary'

const measurementModelScopes = ['scalar', 'table_row'] as const

function modelScopeLabel(scope: (typeof measurementModelScopes)[number]) {
  return scope === 'table_row'
    ? t`Uma vez por linha de uma tabela`
    : t`Uma vez por calibração`
}

function parseMeasurementModelScope(
  value: string | null,
): (typeof measurementModelScopes)[number] {
  return value === 'table_row' ? 'table_row' : 'scalar'
}

function valueText(value: MethodDraftValue | undefined): string {
  return value === undefined ? '' : String(value)
}

export function MeasurementModelEditor({
  model,
  inputs,
  formulas,
  pooledRepeatabilities,
  linkableModels,
  coverageConflicts,
  glossary,
  onChange,
  onAlignCoverage,
  onRemove,
}: {
  model: MethodDraftMeasurementModel
  inputs: Array<MethodDraftInput>
  formulas: Array<MethodDraftFormula>
  pooledRepeatabilities: Array<MethodDraftPooledRepeatability>
  linkableModels: Array<LinkableModel>
  coverageConflicts: Array<LinkableModel>
  glossary: MethodVariableGlossary
  onChange: (model: MethodDraftMeasurementModel) => void
  onAlignCoverage: () => void
  onRemove: () => void
}) {
  const tableInputs = inputs.filter((input) => input.type === 'table')
  const scopeKind = model.scope?.kind ?? 'scalar'
  const selectedTableKey =
    model.scope?.kind === 'table_row'
      ? model.scope.tableKey
      : (tableInputs[0]?.key ?? '')
  const coverage = coverageOf(model)
  const relationships = model.relationships ?? []
  const conflicting = coverageConflicts
    .map((other) => other.label || other.key)
    .join(', ')

  function update(patch: {
    key?: string
    label?: string
    measurand?: string
    expression?: string
    scope?: MethodDraftMeasurementModel['scope']
    reporting?: MethodDraftMeasurementModel['reporting']
    metadata?: MethodDraftMeasurementModel['metadata']
    quantities?: MethodDraftMeasurementModelQuantity[]
    relationships?: MethodDraftRelationship[]
  }) {
    onChange({ ...model, ...patch })
  }

  function updateQuantity(
    index: number,
    next: MethodDraftMeasurementModelQuantity,
  ) {
    update({
      quantities: model.quantities.map((quantity, itemIndex) =>
        itemIndex === index ? next : quantity,
      ),
    })
  }

  function addQuantity() {
    const nextIndex = model.quantities.length + 1
    update({
      quantities: [
        ...model.quantities,
        {
          symbol: `x${nextIndex}`,
          source: firstNumericSource(inputs, formulas, selectedTableKey),
          uncertainty: { kind: 'standard', standardUncertainty: '0' },
        },
      ],
    })
  }

  function updateRelationship(index: number, next: MethodDraftRelationship) {
    update({
      relationships: relationships.map((relationship, itemIndex) =>
        itemIndex === index ? next : relationship,
      ),
    })
  }

  function changeScope(kind: (typeof measurementModelScopes)[number]) {
    if (kind === 'table_row') {
      update({ scope: { kind: 'table_row', tableKey: selectedTableKey } })
      return
    }
    update({ scope: { kind: 'scalar' } })
  }

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <Field label={t`Chave`}>
          <Input
            value={model.key}
            onChange={(event) => update({ key: event.target.value })}
          />
        </Field>
        <Field label={t`Rótulo`}>
          <Input
            value={model.label}
            onChange={(event) => update({ label: event.target.value })}
          />
        </Field>
        <div className="flex items-end justify-end">
          <RemoveButton label={t`Remover modelo`} onClick={onRemove} />
        </div>
      </div>
      <CoverageChoice
        mode={coverage.mode}
        value={valueText(coverage.value)}
        claim={coverage.mode === 'factor' ? valueText(coverage.claimed) : ''}
        onModeChange={(mode) => {
          if (mode) onChange(switchCoverageMode(model, mode))
        }}
        onValueChange={(text) => onChange(withCoverageValue(model, text))}
        onClaimChange={(text) => onChange(withClaimedProbability(model, text))}
      />
      {coverageConflicts.length > 0 ? (
        <Alert variant="warning">
          <CircleAlertIcon />
          <AlertDescription>
            <p>
              {t`Este modelo é avaliado junto com ${conflicting}, que declaram outra abrangência. Modelos ligados têm uma só abrangência: a mesma probabilidade e a mesma regra dos graus de liberdade, ou o mesmo fator fixo.`}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={onAlignCoverage}
            >
              {t`Usar a abrangência deste modelo nos modelos ligados`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {coverage.mode === 'probability' ? (
        <CoverageRuleChoice
          rule={coverage.rule}
          dominant={coverage.dominant}
          onRuleChange={(rule) =>
            onChange(withDegreesOfFreedomRule(model, rule))
          }
          onDominantChange={(dominant) =>
            onChange(withDominantContributionCoverage(model, dominant))
          }
        />
      ) : null}
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={t`Escopo`}>
          <Select
            value={scopeKind}
            onValueChange={(value) =>
              changeScope(parseMeasurementModelScope(value))
            }
          >
            <SelectTrigger>
              <span>{modelScopeLabel(scopeKind)}</span>
            </SelectTrigger>
            <SelectContent>
              {measurementModelScopes.map((scope) => (
                <SelectItem key={scope} value={scope}>
                  {modelScopeLabel(scope)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {scopeKind === 'table_row' && (
          <Field label={t`Tabela`}>
            <Select
              value={selectedTableKey}
              onValueChange={(tableKey) => {
                if (tableKey) {
                  update({ scope: { kind: 'table_row', tableKey } })
                }
              }}
            >
              <SelectTrigger>
                <span>
                  {tableInputs.find((input) => input.key === selectedTableKey)
                    ?.label ||
                    selectedTableKey ||
                    t`Tabela`}
                </span>
              </SelectTrigger>
              <SelectContent>
                {tableInputs.map((input) => (
                  <SelectItem key={input.key} value={input.key}>
                    {input.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        <Field label={t`Mensurando`}>
          <Input
            value={model.measurand}
            onChange={(event) => update({ measurand: event.target.value })}
          />
        </Field>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={t`O resultado do modelo é`}>
          <Select
            value={model.reporting?.role ?? 'auxiliary'}
            onValueChange={(value) => {
              const role = MEASUREMENT_MODEL_REPORTING_ROLES.find(
                (item) => item === value,
              )
              if (role) update({ reporting: { ...model.reporting, role } })
            }}
          >
            <SelectTrigger>
              <span>
                {modelReportingRoleLabel(model.reporting?.role ?? 'auxiliary')}
              </span>
            </SelectTrigger>
            <SelectContent>
              {MEASUREMENT_MODEL_REPORTING_ROLES.map((role) => (
                <SelectItem key={role} value={role}>
                  {modelReportingRoleLabel(role)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {scopeKind === 'table_row' && (
          <PhaseAssignmentFields
            item={model}
            blocks={declaredPhaseBlocks(inputs)}
            onChange={(next) =>
              update({ metadata: next.metadata, reporting: next.reporting })
            }
          />
        )}
      </div>
      <Field label={t`Expressão do modelo`}>
        <Input
          value={model.expression}
          onChange={(event) => update({ expression: event.target.value })}
        />
        {model.expression.trim() ? (
          <FormulaExpression
            expression={model.expression}
            glossary={glossary}
          />
        ) : null}
      </Field>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>{t`Quantidades`}</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addQuantity}
          >
            <PlusIcon size={14} />
            {t`Adicionar`}
          </Button>
        </div>
        {model.quantities.map((quantity, index) => (
          <MeasurementQuantityEditor
            key={index}
            quantity={quantity}
            inputs={inputs}
            formulas={formulas}
            tableKey={selectedTableKey}
            pooledRepeatabilities={pooledRepeatabilities}
            linkableModels={linkableModels}
            onChange={(next) => updateQuantity(index, next)}
            onRemove={() =>
              update({
                quantities: model.quantities.filter(
                  (_, itemIndex) => itemIndex !== index,
                ),
              })
            }
          />
        ))}
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label>{t`Correlações e covariâncias`}</Label>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              update({
                relationships: [
                  ...relationships,
                  newRelationship(model.quantities),
                ],
              })
            }
          >
            <PlusIcon size={14} />
            {t`Adicionar`}
          </Button>
        </div>
        {relationships.map((relationship, index) => (
          <div
            key={`relationship-${index}`}
            className="grid gap-3 rounded-md border p-3 md:grid-cols-[160px_1fr_1fr_140px_auto]"
          >
            <Field label={t`Tipo`}>
              <Select
                value={relationship.kind}
                onValueChange={(value) => {
                  const kind = parseRelationshipKind(value)
                  if (kind) updateRelationship(index, { ...relationship, kind })
                }}
              >
                <SelectTrigger>
                  <span>{relationshipKindLabel(relationship.kind)}</span>
                </SelectTrigger>
                <SelectContent>
                  {RELATIONSHIP_KINDS.map((kind) => (
                    <SelectItem key={kind} value={kind}>
                      {relationshipKindLabel(kind)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field
              label={t`Símbolo A`}
              description={symbolMeaning(relationship.between[0], glossary)}
            >
              <Input
                value={relationship.between[0]}
                onChange={(event) =>
                  updateRelationship(index, {
                    ...relationship,
                    between: [event.target.value, relationship.between[1]],
                  })
                }
              />
            </Field>
            <Field
              label={t`Símbolo B`}
              description={symbolMeaning(relationship.between[1], glossary)}
            >
              <Input
                value={relationship.between[1]}
                onChange={(event) =>
                  updateRelationship(index, {
                    ...relationship,
                    between: [relationship.between[0], event.target.value],
                  })
                }
              />
            </Field>
            <Field
              label={
                relationship.kind === 'covariance'
                  ? t`Covariância`
                  : t`Coeficiente`
              }
            >
              <Input
                inputMode="decimal"
                value={valueText(relationship.value)}
                onChange={(event) =>
                  updateRelationship(index, {
                    ...relationship,
                    value: event.target.value,
                  })
                }
              />
            </Field>
            <div className="flex items-end justify-end">
              <RemoveButton
                label={t`Remover relação`}
                onClick={() =>
                  update({
                    relationships: relationships.filter(
                      (_, itemIndex) => itemIndex !== index,
                    ),
                  })
                }
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ValueField({
  label,
  value,
  onChange,
}: {
  label: string
  value: MethodDraftValue | undefined
  onChange: (value: string) => void
}) {
  const text = valueText(value)
  const refusal = decimalFieldRefusalDetail(text)
  const noticeId = useId()
  return (
    <Field label={label}>
      <Input
        inputMode="decimal"
        value={text}
        aria-invalid={refusal ? true : undefined}
        aria-describedby={noticeId}
        onChange={(event) => onChange(event.target.value)}
      />
      <NumberRefusalNotice id={noticeId} refusal={refusal} onUse={onChange} />
    </Field>
  )
}

function BoundFields({
  uncertainty,
  onChange,
}: {
  uncertainty: Extract<
    MethodDraftUncertainty,
    {
      kind:
        | 'rectangular'
        | 'triangular'
        | 'uShaped'
        | 'custom'
        | 'trapezoidal'
        | 'curvilinearTrapezoid'
    }
  >
  onChange: (uncertainty: MethodDraftUncertainty) => void
}) {
  const mode = boundModeOf(uncertainty)
  const withBound = (
    bound:
      | { halfWidth: MethodDraftValue }
      | { limits: { lower: MethodDraftValue; upper: MethodDraftValue } },
  ): MethodDraftUncertainty => {
    switch (uncertainty.kind) {
      case 'custom':
        return { kind: 'custom', divisor: uncertainty.divisor, ...bound }
      case 'trapezoidal':
        return { kind: 'trapezoidal', beta: uncertainty.beta, ...bound }
      case 'curvilinearTrapezoid':
        return {
          kind: 'curvilinearTrapezoid',
          limitHalfWidth: uncertainty.limitHalfWidth,
          ...bound,
        }
      default:
        return { kind: uncertainty.kind, ...bound }
    }
  }
  return (
    <>
      <Field label={t`Como o intervalo é informado`}>
        <Select
          value={mode}
          onValueChange={(value) => {
            const next = parseBoundMode(value)
            if (next) onChange(withBoundMode(uncertainty, next))
          }}
        >
          <SelectTrigger>
            <span>{boundModeLabel(mode)}</span>
          </SelectTrigger>
          <SelectContent>
            {BOUND_MODES.map((item) => (
              <SelectItem key={item} value={item}>
                {boundModeLabel(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {uncertainty.limits !== undefined ? (
        <>
          <ValueField
            label={t`Limite inferior`}
            value={uncertainty.limits.lower}
            onChange={(lower) =>
              onChange(
                withBound({
                  limits: { lower, upper: uncertainty.limits?.upper ?? '' },
                }),
              )
            }
          />
          <ValueField
            label={t`Limite superior`}
            value={uncertainty.limits.upper}
            onChange={(upper) =>
              onChange(
                withBound({
                  limits: { lower: uncertainty.limits?.lower ?? '', upper },
                }),
              )
            }
          />
        </>
      ) : (
        <ValueField
          label={t`Semiamplitude`}
          value={uncertainty.halfWidth}
          onChange={(halfWidth) => onChange(withBound({ halfWidth }))}
        />
      )}
    </>
  )
}

function SourceHelp({ children }: { children: string }) {
  return <p className="text-muted-foreground text-xs">{children}</p>
}

type LinkableModel = { key: string; label: string }

function UncertaintyFields({
  uncertainty,
  inputs,
  formulas,
  tableKey,
  pooledRepeatabilities,
  linkableModels,
  onChange,
}: {
  uncertainty: MethodDraftUncertainty
  inputs: Array<MethodDraftInput>
  formulas: Array<MethodDraftFormula>
  tableKey: string
  pooledRepeatabilities: Array<MethodDraftPooledRepeatability>
  linkableModels: Array<LinkableModel>
  onChange: (uncertainty: MethodDraftUncertainty) => void
}) {
  const defaultSource = firstNumericSource(inputs, formulas, tableKey)
  switch (uncertainty.kind) {
    case 'standard': {
      const mode = standardModeOf(uncertainty)
      return (
        <div className="grid gap-3 md:grid-cols-3">
          <Field label={t`Como a incerteza é informada`}>
            <Select
              value={mode}
              onValueChange={(value) => {
                const next = parseStandardMode(value)
                if (next) onChange(withStandardMode(uncertainty, next))
              }}
            >
              <SelectTrigger>
                <span>{standardModeLabel(mode)}</span>
              </SelectTrigger>
              <SelectContent>
                {STANDARD_MODES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {standardModeLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {uncertainty.variance !== undefined ? (
            <ValueField
              label={t`Variância (u²)`}
              value={uncertainty.variance}
              onChange={(variance) => onChange({ kind: 'standard', variance })}
            />
          ) : (
            <ValueField
              label={t`Incerteza-padrão`}
              value={uncertainty.standardUncertainty}
              onChange={(standardUncertainty) =>
                onChange({ kind: 'standard', standardUncertainty })
              }
            />
          )}
        </div>
      )
    }
    case 'typeA': {
      const mode = typeAModeOf(uncertainty)
      const observations = uncertainty.observations
      return (
        <div className="space-y-2">
          <Field label={t`Como a repetibilidade é informada`}>
            <Select
              value={mode}
              onValueChange={(value) => {
                const next = parseTypeAMode(value)
                if (next) {
                  onChange(
                    withTypeAMode(uncertainty, next, {
                      source: defaultSource,
                      series: inputs[0]?.key ?? '',
                      pooled: pooledRepeatabilities[0]?.key ?? '',
                    }),
                  )
                }
              }}
            >
              <SelectTrigger>
                <span>{typeAModeLabel(mode)}</span>
              </SelectTrigger>
              <SelectContent>
                {TYPE_A_MODES.map((item) => (
                  <SelectItem key={item} value={item}>
                    {typeAModeLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {observations === undefined ? (
            <>
              <div className="grid gap-3 md:grid-cols-3">
                {uncertainty.pooled !== undefined ? (
                  <Field label={t`Repetibilidade combinada`}>
                    <Select
                      value={uncertainty.pooled}
                      onValueChange={(value) => {
                        if (typeof value === 'string') {
                          onChange({ ...uncertainty, pooled: value })
                        }
                      }}
                    >
                      <SelectTrigger>
                        <span>
                          {pooledRepeatabilities.find(
                            (item) => item.key === uncertainty.pooled,
                          )?.label || uncertainty.pooled}
                        </span>
                      </SelectTrigger>
                      <SelectContent>
                        {pooledRepeatabilities.map((item) => (
                          <SelectItem key={item.key} value={item.key}>
                            {item.label || item.key}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                ) : uncertainty.variance !== undefined ? (
                  <ValueField
                    label={t`Variância de uma leitura (s²)`}
                    value={uncertainty.variance}
                    onChange={(variance) =>
                      onChange({
                        kind: 'typeA',
                        variance,
                        averagedReadings: uncertainty.averagedReadings,
                      })
                    }
                  />
                ) : (
                  <ValueField
                    label={t`Desvio-padrão de uma leitura (s)`}
                    value={uncertainty.standardDeviation}
                    onChange={(standardDeviation) =>
                      onChange({
                        kind: 'typeA',
                        standardDeviation,
                        averagedReadings: uncertainty.averagedReadings,
                      })
                    }
                  />
                )}
                <ValueField
                  label={t`Leituras promediadas agora (m)`}
                  value={uncertainty.averagedReadings}
                  onChange={(averagedReadings) =>
                    onChange({ ...uncertainty, averagedReadings })
                  }
                />
              </div>
              <SourceHelp>
                {uncertainty.pooled !== undefined
                  ? t`A variância entra como s²/m, com os graus de liberdade da repetibilidade combinada: não informe outros.`
                  : t`A variância entra como s²/m. Informe os graus de liberdade de s: n − 1 para as n leituras do ensaio de onde ele vem.`}
              </SourceHelp>
            </>
          ) : observations.kind === 'series' ? (
            <Field label={t`Campo repetido`}>
              <Input
                value={observations.inputKey}
                onChange={(event) =>
                  onChange({
                    kind: 'typeA',
                    observations: {
                      kind: 'series',
                      inputKey: event.target.value,
                    },
                  })
                }
              />
            </Field>
          ) : (
            <>
              <Label>{t`Fontes das observações`}</Label>
              {observations.sources.map((source, index) => (
                <QuantitySourceSelect
                  key={index}
                  source={source}
                  inputs={inputs}
                  formulas={formulas}
                  tableKey={tableKey}
                  onChange={(nextSource) =>
                    onChange({
                      kind: 'typeA',
                      observations: {
                        kind: 'values',
                        sources: observations.sources.map((item, itemIndex) =>
                          itemIndex === index ? nextSource : item,
                        ),
                      },
                    })
                  }
                />
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  onChange({
                    kind: 'typeA',
                    observations: {
                      kind: 'values',
                      sources: [...observations.sources, defaultSource],
                    },
                  })
                }
              >
                <PlusIcon size={14} />
                {t`Observação`}
              </Button>
            </>
          )}
        </div>
      )
    }
    case 'normal':
      return (
        <div className="grid gap-3 md:grid-cols-3">
          <ValueField
            label={t`Incerteza expandida`}
            value={uncertainty.expandedUncertainty}
            onChange={(expandedUncertainty) =>
              onChange({ ...uncertainty, expandedUncertainty })
            }
          />
          <ValueField
            label={t`k do certificado`}
            value={uncertainty.coverageFactor}
            onChange={(coverageFactor) =>
              onChange({ ...uncertainty, coverageFactor })
            }
          />
        </div>
      )
    case 'trapezoidal':
      return (
        <div className="space-y-2">
          <div className="grid gap-3 md:grid-cols-4">
            <BoundFields uncertainty={uncertainty} onChange={onChange} />
            <ValueField
              label={t`β (topo ÷ base)`}
              value={uncertainty.beta}
              onChange={(beta) => onChange({ ...uncertainty, beta })}
            />
          </div>
          <SourceHelp>
            {t`Soma de duas contribuições retangulares: β é a razão entre as semiamplitudes do topo e da base, de 0 a 1. β = 1 é a retangular, β = 0 a triangular.`}
          </SourceHelp>
        </div>
      )
    case 'curvilinearTrapezoid':
      return (
        <div className="space-y-2">
          <div className="grid gap-3 md:grid-cols-4">
            <BoundFields uncertainty={uncertainty} onChange={onChange} />
            <ValueField
              label={t`Incerteza de cada limite (±d)`}
              value={uncertainty.limitHalfWidth}
              onChange={(limitHalfWidth) =>
                onChange({ ...uncertainty, limitHalfWidth })
              }
            />
          </div>
          <SourceHelp>
            {t`Uma retangular cujos limites só se conhecem a ±d, como um valor de certificado que já é arredondado: d vai de zero à semiamplitude.`}
          </SourceHelp>
        </div>
      )
    case 'rectangular':
    case 'triangular':
    case 'uShaped':
    case 'custom':
      return (
        <div className="grid gap-3 md:grid-cols-4">
          {uncertainty.kind === 'custom' ? (
            <ValueField
              label={t`Divisor`}
              value={uncertainty.divisor}
              onChange={(divisor) => onChange({ ...uncertainty, divisor })}
            />
          ) : null}
          <BoundFields uncertainty={uncertainty} onChange={onChange} />
        </div>
      )
    case 'measurementModel':
      return (
        <div className="space-y-2">
          <div className="grid gap-3 md:grid-cols-3">
            <Field label={t`Modelo lido`}>
              <Select
                value={uncertainty.key}
                onValueChange={(value) => {
                  if (typeof value === 'string') {
                    onChange({ kind: 'measurementModel', key: value })
                  }
                }}
              >
                <SelectTrigger>
                  <span>
                    {linkableModels.find((item) => item.key === uncertainty.key)
                      ?.label || uncertainty.key}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {linkableModels.map((item) => (
                    <SelectItem key={item.key} value={item.key}>
                      {item.label || item.key}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <SourceHelp>
            {t`A grandeza é o resultado de um modelo declarado acima deste, com a sua incerteza e os seus graus de liberdade. Os modelos ligados são avaliados juntos, numa só tabela de grandezas, e a covariância dos resultados fica registrada com a execução. Um modelo por ponto lê modelos do mesmo ponto ou avaliados uma vez; um modelo avaliado uma vez lê só modelos avaliados uma vez.`}
          </SourceHelp>
        </div>
      )
    default: {
      const unhandled: never = uncertainty
      return unhandled
    }
  }
}

function MeasurementQuantityEditor({
  quantity,
  inputs,
  formulas,
  tableKey,
  pooledRepeatabilities,
  linkableModels,
  onChange,
  onRemove,
}: {
  quantity: MethodDraftMeasurementModelQuantity
  inputs: Array<MethodDraftInput>
  formulas: Array<MethodDraftFormula>
  tableKey: string
  pooledRepeatabilities: Array<MethodDraftPooledRepeatability>
  linkableModels: Array<LinkableModel>
  onChange: (quantity: MethodDraftMeasurementModelQuantity) => void
  onRemove: () => void
}) {
  const uncertainty = quantity.uncertainty
  const linked = uncertainty.kind === 'measurementModel'
  const sharedMode = sharedModeOf(quantity)
  const {
    degreesOfFreedom: _dof,
    sensitivity: _sensitivity,
    ...required
  } = quantity

  return (
    <div className="space-y-3 rounded-md border bg-muted/20 p-3">
      <div className="grid gap-3 md:grid-cols-[120px_1fr_200px_auto]">
        <Field label={t`Símbolo`}>
          <Input
            value={quantity.symbol}
            onChange={(event) =>
              onChange({ ...quantity, symbol: event.target.value })
            }
          />
        </Field>
        <Field label={t`Fonte`}>
          {linked ? (
            <p className="py-2 text-muted-foreground text-sm">
              {t`O resultado do modelo lido`}
            </p>
          ) : (
            <QuantitySourceSelect
              source={quantity.source}
              inputs={inputs}
              formulas={formulas}
              tableKey={tableKey}
              onChange={(source) => onChange({ ...quantity, source })}
            />
          )}
        </Field>
        <Field label={t`Incerteza`}>
          <Select
            value={uncertainty.kind}
            onValueChange={(value) => {
              const kind = parseUncertaintyKind(value)
              if (kind) {
                onChange(
                  withUncertaintyKind(
                    quantity,
                    kind,
                    firstNumericSource(inputs, formulas, tableKey),
                    linkableModels[0]?.key ?? '',
                  ),
                )
              }
            }}
          >
            <SelectTrigger>
              <span>{uncertaintyKindLabel(uncertainty.kind)}</span>
            </SelectTrigger>
            <SelectContent>
              {UNCERTAINTY_KINDS.filter(
                (kind) =>
                  kind !== 'measurementModel' || linkableModels.length > 0,
              ).map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {uncertaintyKindLabel(kind)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="flex items-end justify-end">
          <RemoveButton label={t`Remover quantidade`} onClick={onRemove} />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <Field label={t({ message: 'Unidade', context: 'unit of measure' })}>
          <Input
            value={quantity.unit ?? ''}
            onChange={(event) =>
              onChange({ ...quantity, unit: event.target.value })
            }
          />
        </Field>
        {linked ? null : (
          <Field label={t`Nos modelos avaliados juntos`}>
            <Select
              value={sharedMode}
              onValueChange={(value) =>
                onChange(withSharedMode(quantity, parseSharedMode(value)))
              }
            >
              <SelectTrigger>
                <span>{sharedModeLabel(sharedMode)}</span>
              </SelectTrigger>
              <SelectContent>
                {SHARED_MODES.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {sharedModeLabel(mode)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {linked ? null : (
          <Field label={t`Sensibilidade`}>
            <Input
              inputMode="decimal"
              value={valueText(quantity.sensitivity)}
              onChange={(event) => {
                const sensitivity = optionalValueFromText(event.target.value)
                onChange(
                  sensitivity === undefined
                    ? { ...required, ...dofOf(quantity) }
                    : { ...quantity, sensitivity },
                )
              }}
            />
          </Field>
        )}
        {linked ? null : (
          <Field label={t`Graus de liberdade`}>
            <Input
              value={valueText(quantity.degreesOfFreedom)}
              placeholder={t`vazio: infinitos`}
              onChange={(event) => {
                const degreesOfFreedom = optionalValueFromText(
                  event.target.value,
                )
                onChange(
                  degreesOfFreedom === undefined
                    ? { ...required, ...sensitivityOf(quantity) }
                    : { ...quantity, degreesOfFreedom },
                )
              }}
            />
          </Field>
        )}
      </div>
      <UncertaintyFields
        uncertainty={uncertainty}
        inputs={inputs}
        formulas={formulas}
        tableKey={tableKey}
        pooledRepeatabilities={pooledRepeatabilities}
        linkableModels={linkableModels}
        onChange={(next) => onChange({ ...quantity, uncertainty: next })}
      />
    </div>
  )
}

function dofOf(
  quantity: MethodDraftMeasurementModelQuantity,
): Pick<MethodDraftMeasurementModelQuantity, 'degreesOfFreedom'> {
  return quantity.degreesOfFreedom === undefined
    ? {}
    : { degreesOfFreedom: quantity.degreesOfFreedom }
}

function sensitivityOf(
  quantity: MethodDraftMeasurementModelQuantity,
): Pick<MethodDraftMeasurementModelQuantity, 'sensitivity'> {
  return quantity.sensitivity === undefined
    ? {}
    : { sensitivity: quantity.sensitivity }
}

function QuantitySourceSelect({
  source,
  inputs,
  formulas,
  tableKey,
  onChange,
}: {
  source: MethodDraftMeasurementModelSource | undefined
  inputs: Array<MethodDraftInput>
  formulas: Array<MethodDraftFormula>
  tableKey: string
  onChange: (source: MethodDraftMeasurementModelSource) => void
}) {
  const baseOptions = numericSourceOptions(inputs, formulas, tableKey)
  const value = source ? sourceToOptionValue(source) : ''
  const options =
    !source || baseOptions.some((option) => option.value === value)
      ? baseOptions
      : [
          {
            value,
            label: sourceLabel(source, inputs, formulas),
          },
          ...baseOptions,
        ]
  return (
    <Select
      value={value}
      onValueChange={(nextValue) => {
        if (nextValue) {
          onChange(optionValueToSource(nextValue, inputs, formulas, tableKey))
        }
      }}
    >
      <SelectTrigger>
        <span>
          {source
            ? sourceLabel(source, inputs, formulas)
            : t`Média das observações`}
        </span>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function symbolMeaning(
  symbol: string,
  glossary: MethodVariableGlossary,
): string | undefined {
  return glossary.has(symbol)
    ? variableDisplayName(symbol, glossary)
    : undefined
}

function numericSourceOptions(
  inputs: Array<MethodDraftInput>,
  formulas: Array<MethodDraftFormula>,
  tableKey: string,
): Array<{ value: string; label: string }> {
  const scalarInputs = inputs
    .filter((input) => input.type === 'number')
    .map((input) => {
      const field = input.label || input.key
      return { value: `input:${input.key}`, label: t`Campo: ${field}` }
    })

  const tableInputs = inputs.filter((input) => input.type === 'table')
  const tableColumns = tableInputs.flatMap((input) =>
    (input.columns ?? [])
      .filter((column) => column.type === 'number')
      .filter(() => !tableKey || input.key === tableKey)
      .map((column) => {
        const table = input.label || input.key
        const columnName = column.label || column.key
        return {
          value: `table:${input.key}:${column.key}`,
          label: t`Coluna: ${table} / ${columnName}`,
        }
      }),
  )

  const formulaOptions = formulas
    .filter(
      (formula) =>
        !formula.scope ||
        formula.scope.kind === 'scalar' ||
        !tableKey ||
        (formula.scope.kind === 'table_row' &&
          formula.scope.tableKey === tableKey),
    )
    .map((formula) => {
      const formulaName = formula.label || formula.outputKey
      return {
        value: `formula:${formula.outputKey}`,
        label: t`Fórmula: ${formulaName}`,
      }
    })

  return [
    ...scalarInputs,
    ...tableColumns,
    ...formulaOptions,
    { value: 'constant:0', label: t`Constante: 0` },
  ]
}

function sourceToOptionValue(
  source: MethodDraftMeasurementModelSource,
): string {
  if (source.kind === 'table_column') {
    return `table:${source.tableKey}:${source.columnKey}`
  }
  if (source.kind === 'constant') return `constant:${String(source.value)}`
  return `${source.kind}:${source.key}`
}

function optionValueToSource(
  value: string,
  inputs: Array<MethodDraftInput>,
  formulas: Array<MethodDraftFormula>,
  tableKey: string,
): MethodDraftMeasurementModelSource {
  const [kind, first, second] = value.split(':')
  if (kind === 'table' && first && second) {
    return { kind: 'table_column', tableKey: first, columnKey: second }
  }
  if (kind === 'formula' && first) return { kind: 'formula', key: first }
  if (kind === 'input' && first) return { kind: 'input', key: first }
  if (kind === 'constant') {
    const rawValue = value.slice('constant:'.length)
    return { kind: 'constant', value: rawValue || '0' }
  }
  return firstNumericSource(inputs, formulas, tableKey)
}

function sourceLabel(
  source: MethodDraftMeasurementModelSource,
  inputs: Array<MethodDraftInput>,
  formulas: Array<MethodDraftFormula>,
): string {
  if (source.kind === 'constant') {
    const value = String(source.value)
    return t`Constante: ${value}`
  }
  if (source.kind === 'formula') {
    const formula = formulas.find((item) => item.outputKey === source.key)
    const formulaName = formula?.label || source.key
    return t`Fórmula: ${formulaName}`
  }
  if (source.kind === 'table_column') {
    const table = inputs.find((input) => input.key === source.tableKey)
    const column = table?.columns?.find((item) => item.key === source.columnKey)
    const tableName = table?.label || source.tableKey
    const columnName = column?.label || source.columnKey
    return t`Coluna: ${tableName} / ${columnName}`
  }
  const input = inputs.find((item) => item.key === source.key)
  const field = input?.label || source.key
  return t`Campo: ${field}`
}

function RemoveButton({
  label,
  onClick,
}: {
  label: string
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
      <Trash2Icon className="h-4 w-4" />
    </Button>
  )
}
