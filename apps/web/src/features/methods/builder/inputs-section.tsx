import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { PlusIcon, Trash2Icon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Input } from '@calibra-facil/ui/input'
import { Label } from '@calibra-facil/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectGroupLabel,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Field } from '@calibra-facil/ui/field'

import {
  MASS_COMPOSITION_OPTION_SOURCES,
  MASS_COMPOSITION_QUANTITY_MODES,
  MASS_COMPOSITION_REFERENCE_BASES,
  MASS_COMPOSITION_UNCERTAINTY_MODES,
  MASS_UNITS,
  METHOD_COLUMN_PHASES,
  METHOD_INPUT_FIELD_TYPES,
  METHOD_TABLE_COLUMN_ROLES,
  METHOD_TABLE_ROLES,
  type MethodTableRole,
} from '@calibra-facil/shared'
import { columnRoleLabel, tableRoleLabel } from '../reporting-roles'

import { PhaseBlockSettings } from './phase-block-settings'
import { SectionCard } from './section-card'
import {
  methodDraftQuantityKinds,
  type MethodDraftInput,
  type MethodDraftInputType,
  type MethodDraftQuantityKind,
  type MethodDraftTableColumn,
} from './types'
import { enumLabel } from './enum-labels'

const inputTypes = METHOD_INPUT_FIELD_TYPES
const tableColumnRoles = METHOD_TABLE_COLUMN_ROLES
const tableRoles = METHOD_TABLE_ROLES
const columnPhases = METHOD_COLUMN_PHASES

const COLUMN_PHASE_LABELS: Record<
  (typeof columnPhases)[number],
  MessageDescriptor
> = {
  before: msg`Antes do ajuste`,
  after: msg`Após o ajuste`,
  always: msg`Antes e após o ajuste`,
}

const ECCENTRICITY_VARIANT_LABELS: Record<
  NonNullable<
    NonNullable<MethodDraftInput['eccentricityIndicator']>['variant']
  >,
  MessageDescriptor
> = {
  circular_platform: msg`Plataforma circular (pontos A a E)`,
  road_scale: msg`Balança rodoviária (pontos 1 a 4)`,
}

const absoluteQuantityKinds: Array<MethodDraftQuantityKind> = [
  'indication',
  'reference',
  'environment',
  'other',
]
const deltaQuantityKinds: Array<MethodDraftQuantityKind> = [
  'correction',
  'tolerance',
  'uncertainty',
  'resolution',
]
const quantityKindLabels: Record<MethodDraftQuantityKind, MessageDescriptor> = {
  indication: msg`Indicação`,
  reference: msg`Referência`,
  environment: msg`Ambiente`,
  correction: msg`Correção`,
  tolerance: msg`Tolerância`,
  uncertainty: msg`Incerteza`,
  resolution: msg`Resolução`,
  other: msg`Outro`,
}

const massCompositionOptionSources = MASS_COMPOSITION_OPTION_SOURCES

const massCompositionQuantityModes = MASS_COMPOSITION_QUANTITY_MODES

const massCompositionUncertaintyModes = MASS_COMPOSITION_UNCERTAINTY_MODES

const massUnits = MASS_UNITS

type MassUnit = (typeof massUnits)[number]
type TableColumnRole = (typeof tableColumnRoles)[number]
type MassCompositionOptionSource = (typeof massCompositionOptionSources)[number]
type MassCompositionQuantityMode = (typeof massCompositionQuantityModes)[number]
type MassCompositionUncertaintyMode =
  (typeof massCompositionUncertaintyModes)[number]
type MassCompositionReferenceBasis =
  (typeof MASS_COMPOSITION_REFERENCE_BASES)[number]

const REFERENCE_BASIS_LABELS = {
  certificate: msg`Valor do certificado de cada peso, com U/k`,
  nominal_tolerance: msg`Valor nominal de cada peso, com o erro máximo como limite retangular`,
} as const satisfies Record<MassCompositionReferenceBasis, MessageDescriptor>

const UNCERTAINTY_MODE_LABELS = {
  expanded_arithmetic: msg`Soma aritmética das incertezas expandidas`,
  standard_arithmetic: msg`Soma aritmética das incertezas-padrão (U/k de cada peso)`,
} as const satisfies Record<MassCompositionUncertaintyMode, MessageDescriptor>

const massCompositionTargetFields = [
  ['certifiedValue', msg`Valor certificado`],
  ['compositionLabel', msg`Rótulo da composição`],
  ['expandedUncertainty', msg`Incerteza expandida`],
  ['standardUncertainty', msg`Soma das incertezas-padrão (U/k de cada peso)`],
  ['maxError', msg`Erro máximo`],
  ['drift', msg`Deriva`],
  ['buoyancy', msg`Empuxo`],
] as const

const weighingRangeTargetFields = [
  ['rangeLabel', msg`Rótulo da faixa`],
  ['rangeMin', msg`Mínimo da faixa`],
  ['rangeMax', msg`Máximo da faixa`],
  ['rangeUnit', msg`Unidade da faixa`],
  ['resolution', msg`Resolução`],
  ['resolutionUnit', msg`Unidade da resolução`],
] as const

export function InputsSection({
  inputs,
  onAddInput,
  onInputChange,
  onInputTypeChange,
  onInputsChange,
}: {
  inputs: Array<MethodDraftInput>
  onAddInput: () => void
  onInputChange: (index: number, patch: Partial<MethodDraftInput>) => void
  onInputTypeChange: (index: number, type: MethodDraftInputType) => void
  onInputsChange: (inputs: Array<MethodDraftInput>) => void
}) {
  return (
    <SectionCard
      title={t`Entradas`}
      description={t`Campos recebidos durante a execução da calibração.`}
      actionLabel={t`Adicionar entrada`}
      onAction={onAddInput}
    >
      {inputs.map((input, index) => (
        <InputEditor
          key={index}
          input={input}
          inputs={inputs}
          onChange={(patch) => onInputChange(index, patch)}
          onTypeChange={(type) => onInputTypeChange(index, type)}
          onRemove={() =>
            onInputsChange(inputs.filter((_, itemIndex) => itemIndex !== index))
          }
        />
      ))}
    </SectionCard>
  )
}

function QuantityKindField({
  value,
  onChange,
}: {
  value: MethodDraftQuantityKind | undefined
  onChange: (quantityKind: MethodDraftQuantityKind | undefined) => void
}) {
  return (
    <Field label={t`Papel da grandeza`}>
      <Select
        value={value ?? 'none'}
        onValueChange={(next) =>
          onChange(next === 'none' ? undefined : toQuantityKind(next))
        }
      >
        <SelectTrigger>
          <span>
            {value
              ? i18n._(quantityKindLabels[value])
              : t`Não definido (valor absoluto)`}
          </span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{t`Não definido (valor absoluto)`}</SelectItem>
          <SelectGroup>
            <SelectGroupLabel>{t`Valores absolutos`}</SelectGroupLabel>
            {absoluteQuantityKinds.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {i18n._(quantityKindLabels[kind])}
              </SelectItem>
            ))}
          </SelectGroup>
          <SelectGroup>
            <SelectGroupLabel>{t`Deltas (convertem sem offset)`}</SelectGroupLabel>
            {deltaQuantityKinds.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {i18n._(quantityKindLabels[kind])}
              </SelectItem>
            ))}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Field>
  )
}

function InputEditor({
  input,
  inputs,
  onChange,
  onTypeChange,
  onRemove,
}: {
  input: MethodDraftInput
  inputs: readonly MethodDraftInput[]
  onChange: (patch: Partial<MethodDraftInput>) => void
  onTypeChange: (type: MethodDraftInputType) => void
  onRemove: () => void
}) {
  return (
    <div className="rounded-md border p-3">
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,8rem)_minmax(0,6rem)_auto]">
        <Field label={t`Chave`}>
          <Input
            value={input.key}
            onChange={(event) => onChange({ key: event.target.value })}
          />
        </Field>
        <Field label={t`Rótulo`}>
          <Input
            value={input.label}
            onChange={(event) => onChange({ label: event.target.value })}
          />
        </Field>
        <Field label={t`Tipo`}>
          <Select
            value={input.type}
            onValueChange={(value) => onTypeChange(toInputType(value))}
          >
            <SelectTrigger>
              <span>{enumLabel(input.type)}</span>
            </SelectTrigger>
            <SelectContent>
              {inputTypes.map((type) => (
                <SelectItem key={type} value={type}>
                  {enumLabel(type)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t({ message: 'Unidade', context: 'unit of measure' })}>
          <Input
            value={input.unit ?? ''}
            onChange={(event) => onChange({ unit: event.target.value })}
          />
        </Field>
        <div className="flex items-end justify-end">
          <RemoveButton label={t`Remover entrada`} onClick={onRemove} />
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Checkbox
          checked={Boolean(input.required)}
          onCheckedChange={(checked) =>
            onChange({ required: checked === true })
          }
        />
        <span className="text-sm text-muted-foreground">{t`Obrigatório`}</span>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <Field label={t`Origem`}>
          <Select
            value={
              input.type === 'table' ? 'manual' : (input.source ?? 'manual')
            }
            onValueChange={(source) =>
              onChange(
                source === 'asset_spec'
                  ? {
                      source: 'asset_spec',
                      assetSpecKey: input.assetSpecKey ?? '',
                      allowOverride: Boolean(input.allowOverride),
                      columns: undefined,
                    }
                  : {
                      source: 'manual',
                      assetSpecKey: undefined,
                      allowOverride: undefined,
                    },
              )
            }
          >
            {/* oxlint-disable calibra/no-unlocalized-strings */}
            <SelectTrigger>
              <span>
                {input.type === 'table' ? 'manual' : (input.source ?? 'manual')}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="manual">manual</SelectItem>
              {input.type !== 'table' && (
                <SelectItem value="asset_spec">asset_spec</SelectItem>
              )}
            </SelectContent>
            {/* oxlint-enable calibra/no-unlocalized-strings */}
          </Select>
        </Field>
        {input.type !== 'table' && input.source === 'asset_spec' && (
          <>
            <Field label={t`Especificação`}>
              <Input
                value={input.assetSpecKey ?? ''}
                onChange={(event) =>
                  onChange({ assetSpecKey: event.target.value })
                }
              />
            </Field>
            <div className="flex items-end gap-2 pb-2">
              <Checkbox
                checked={Boolean(input.allowOverride)}
                onCheckedChange={(checked) =>
                  onChange({ allowOverride: checked === true })
                }
              />
              <span className="text-sm text-muted-foreground">
                {t`Permitir override`}
              </span>
            </div>
          </>
        )}
      </div>
      {input.type === 'number' && input.source !== 'asset_spec' && (
        <div className="mt-3 space-y-1">
          <div className="md:max-w-xs">
            <QuantityKindField
              value={input.quantityKind}
              onChange={(quantityKind) => onChange({ quantityKind })}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {t`Deltas (incerteza, resolução, correção, tolerância) convertem sem o offset da escala entre °C, °F e K.`}
          </p>
        </div>
      )}
      {input.type === 'select' && (
        <Field label={t`Opções`}>
          <Textarea
            value={(input.options ?? []).join('\n')}
            onChange={(event) =>
              onChange({
                options: event.target.value
                  .split('\n')
                  .map((item) => item.trim())
                  .filter(Boolean),
              })
            }
            rows={3}
          />
        </Field>
      )}
      {input.type === 'table' && (
        <TableInputSettings input={input} inputs={inputs} onChange={onChange} />
      )}
    </div>
  )
}

function TableInputSettings({
  input,
  inputs,
  onChange,
}: {
  input: MethodDraftInput
  inputs: readonly MethodDraftInput[]
  onChange: (patch: Partial<MethodDraftInput>) => void
}) {
  const columns = input.columns ?? []
  return (
    <div className="mt-3 space-y-3">
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t`O que a tabela registra`}>
          <Select
            value={input.tableRole ?? 'none'}
            onValueChange={(value) =>
              onChange({ tableRole: toTableRole(value) })
            }
          >
            <SelectTrigger>
              <span>
                {input.tableRole
                  ? tableRoleLabel(input.tableRole)
                  : t`Outros dados`}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t`Outros dados`}</SelectItem>
              {tableRoles.map((role) => (
                <SelectItem key={role} value={role}>
                  {tableRoleLabel(role)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t`Coluna que identifica o ponto`}>
          <Select
            value={input.pointColumn ?? 'none'}
            onValueChange={(value) =>
              onChange({
                pointColumn: columns.some((column) => column.key === value)
                  ? String(value)
                  : undefined,
              })
            }
          >
            <SelectTrigger>
              <span>
                {columns.find((column) => column.key === input.pointColumn)
                  ?.label ?? t`Nenhuma`}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t`Nenhuma`}</SelectItem>
              {columns.map((column) => (
                <SelectItem key={column.key} value={column.key}>
                  {column.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <PhaseBlockSettings
        key={`${input.key}:${input.phaseBlockKey ?? ''}`}
        input={input}
        inputs={inputs}
        onChange={(next) =>
          onChange({
            phaseBlockKey: next.phaseBlockKey,
            phaseBlockLabel: next.phaseBlockLabel,
          })
        }
      />
      <TableColumnsEditor
        columns={columns}
        onChange={(next) => onChange({ columns: next })}
      />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-md border p-3">
          <div className="flex items-center gap-2">
            <Checkbox
              checked={Boolean(input.weighingRangeResolver?.enabled)}
              onCheckedChange={(checked) =>
                onChange({
                  weighingRangeResolver: {
                    ...input.weighingRangeResolver,
                    enabled: checked === true,
                  },
                })
              }
            />
            <span className="text-sm text-muted-foreground">
              {t`Resolver faixas por especificação`}
            </span>
          </div>
          {input.weighingRangeResolver?.enabled && (
            <div className="mt-3 grid gap-2">
              <Input
                value={input.weighingRangeResolver.assetSpecKey ?? ''}
                onChange={(event) =>
                  onChange({
                    weighingRangeResolver: {
                      ...input.weighingRangeResolver,
                      enabled: true,
                      assetSpecKey: event.target.value,
                    },
                  })
                }
                placeholder={t`Chave das faixas no cadastro do ativo`}
              />
              <Select
                value={input.weighingRangeResolver.pointUnit ?? 'g'}
                onValueChange={(pointUnit) =>
                  onChange({
                    weighingRangeResolver: {
                      ...input.weighingRangeResolver,
                      enabled: true,
                      pointUnit: toMassUnit(pointUnit),
                    },
                  })
                }
              >
                <SelectTrigger>
                  <span>{input.weighingRangeResolver.pointUnit ?? 'g'}</span>
                </SelectTrigger>
                <SelectContent>
                  {massUnits.map((unit) => (
                    <SelectItem key={unit} value={unit}>
                      {unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="grid gap-2 md:grid-cols-2">
                {weighingRangeTargetFields.map(([targetName, label]) => (
                  <Input
                    key={targetName}
                    value={
                      input.weighingRangeResolver?.targetColumns?.[
                        targetName
                      ] ?? ''
                    }
                    onChange={(event) =>
                      onChange({
                        weighingRangeResolver: {
                          ...input.weighingRangeResolver,
                          enabled: true,
                          targetColumns: {
                            ...input.weighingRangeResolver?.targetColumns,
                            [targetName]: event.target.value,
                          },
                        },
                      })
                    }
                    placeholder={i18n._(label)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="rounded-md border p-3">
          <div className="flex items-center gap-2">
            <Checkbox
              checked={Boolean(input.eccentricityIndicator?.enabled)}
              onCheckedChange={(checked) =>
                onChange({
                  eccentricityIndicator: {
                    ...input.eccentricityIndicator,
                    enabled: checked === true,
                    variant:
                      input.eccentricityIndicator?.variant ??
                      'circular_platform',
                  },
                })
              }
            />
            <span className="text-sm text-muted-foreground">
              {t`Indicador de excentricidade`}
            </span>
          </div>
          {input.eccentricityIndicator?.enabled && (
            <div className="mt-3 grid gap-3">
              <Select
                value={
                  input.eccentricityIndicator.variant ?? 'circular_platform'
                }
                onValueChange={(variant) => {
                  const nextVariant = toEccentricityVariant(variant)
                  onChange({
                    eccentricityIndicator: {
                      ...input.eccentricityIndicator,
                      enabled: true,
                      variant: nextVariant,
                    },
                  })
                }}
              >
                <SelectTrigger>
                  <span>
                    {i18n._(
                      ECCENTRICITY_VARIANT_LABELS[
                        input.eccentricityIndicator.variant ??
                          'circular_platform'
                      ],
                    )}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {(['circular_platform', 'road_scale'] as const).map(
                    (variant) => (
                      <SelectItem key={variant} value={variant}>
                        {i18n._(ECCENTRICITY_VARIANT_LABELS[variant])}
                      </SelectItem>
                    ),
                  )}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function TableColumnsEditor({
  columns,
  onChange,
}: {
  columns: Array<MethodDraftTableColumn>
  onChange: (columns: Array<MethodDraftTableColumn>) => void
}) {
  function updateColumn(index: number, patch: Partial<MethodDraftTableColumn>) {
    onChange(
      columns.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item,
      ),
    )
  }

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center justify-between">
        <Label>{t`Colunas`}</Label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            onChange([
              ...columns,
              {
                key: `column_${columns.length + 1}`,
                label: t`Coluna`,
                type: 'number',
              },
            ])
          }
        >
          <PlusIcon className="mr-2 h-4 w-4" />
          {t`Coluna`}
        </Button>
      </div>
      {columns.map((column, index) => (
        <div key={index} className="space-y-2 rounded-md border p-2">
          <div className="grid gap-2 grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,7rem)_minmax(0,6rem)_minmax(0,10rem)_auto]">
            <Input
              value={column.key}
              onChange={(event) =>
                updateColumn(index, { key: event.target.value })
              }
              placeholder={t`Chave`}
            />
            <Input
              value={column.label}
              onChange={(event) =>
                updateColumn(index, { label: event.target.value })
              }
              placeholder={t`Rótulo`}
            />
            <Select
              value={column.type}
              onValueChange={(value) =>
                updateColumn(index, {
                  type: toTableColumnType(value),
                })
              }
            >
              <SelectTrigger>
                <span>{enumLabel(column.type)}</span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="number">{enumLabel('number')}</SelectItem>
                <SelectItem value="text">{enumLabel('text')}</SelectItem>
              </SelectContent>
            </Select>
            <Input
              value={column.unit ?? ''}
              onChange={(event) =>
                updateColumn(index, { unit: event.target.value })
              }
              placeholder={t({
                message: 'Unidade',
                context: 'unit of measure',
              })}
            />
            <Select
              value={column.role ?? 'none'}
              onValueChange={(value) =>
                updateColumn(
                  index,
                  value === 'none'
                    ? { role: undefined, massComposition: undefined }
                    : {
                        role: toTableColumnRole(value),
                        massComposition:
                          value === 'mass_standard_composition'
                            ? {
                                targetUnit:
                                  column.massComposition?.targetUnit ?? 'g',
                                optionSource:
                                  column.massComposition?.optionSource ??
                                  'certified_values',
                                targetColumns:
                                  column.massComposition?.targetColumns ?? {},
                                uncertaintyMode:
                                  column.massComposition?.uncertaintyMode,
                                quantityMode:
                                  column.massComposition?.quantityMode,
                              }
                            : undefined,
                      },
                )
              }
            >
              <SelectTrigger>
                <span>
                  {column.role ? columnRoleLabel(column.role) : t`sem papel`}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t`sem papel`}</SelectItem>
                {tableColumnRoles.map((role) => (
                  <SelectItem key={role} value={role}>
                    {columnRoleLabel(role)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <RemoveButton
              label={t`Remover coluna`}
              onClick={() =>
                onChange(columns.filter((_, itemIndex) => itemIndex !== index))
              }
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={column.includeInCertificate !== false}
              onCheckedChange={(checked) =>
                updateColumn(index, {
                  includeInCertificate: checked === true ? undefined : false,
                })
              }
            />
            {t`Incluir no certificado (desmarque colunas de cálculo interno)`}
          </label>
          <div className="md:max-w-xs">
            <Field label={t`Fase do ajuste`}>
              <Select
                value={column.phase ?? 'none'}
                onValueChange={(value) =>
                  updateColumn(index, { phase: toColumnPhase(value) })
                }
              >
                <SelectTrigger>
                  <span>
                    {column.phase
                      ? i18n._(COLUMN_PHASE_LABELS[column.phase])
                      : t`Sem fase`}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t`Sem fase`}</SelectItem>
                  {columnPhases.map((phase) => (
                    <SelectItem key={phase} value={phase}>
                      {i18n._(COLUMN_PHASE_LABELS[phase])}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          {column.type === 'number' && (
            <div className="md:max-w-xs">
              <QuantityKindField
                value={column.quantityKind}
                onChange={(quantityKind) =>
                  updateColumn(index, { quantityKind })
                }
              />
            </div>
          )}
          {column.role === 'mass_standard_composition' && (
            <MassCompositionColumnEditor
              column={column}
              onChange={(patch) => updateColumn(index, patch)}
            />
          )}
        </div>
      ))}
    </div>
  )
}

function MassCompositionColumnEditor({
  column,
  onChange,
}: {
  column: MethodDraftTableColumn
  onChange: (patch: Partial<MethodDraftTableColumn>) => void
}) {
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <Select
        value={column.massComposition?.targetUnit ?? 'g'}
        onValueChange={(targetUnit) =>
          onChange({
            massComposition: {
              ...column.massComposition,
              targetUnit: toMassUnit(targetUnit),
            },
          })
        }
      >
        <SelectTrigger>
          <span>{column.massComposition?.targetUnit ?? 'g'}</span>
        </SelectTrigger>
        <SelectContent>
          {massUnits.map((unit) => (
            <SelectItem key={unit} value={unit}>
              {unit}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={column.massComposition?.optionSource ?? 'certified_values'}
        onValueChange={(optionSource) =>
          onChange({
            massComposition: {
              ...column.massComposition,
              optionSource: toMassCompositionOptionSource(optionSource),
            },
          })
        }
      >
        <SelectTrigger>
          <span>
            {/* oxlint-disable-next-line calibra/no-unlocalized-strings */}
            {column.massComposition?.optionSource ?? 'certified_values'}
          </span>
        </SelectTrigger>
        <SelectContent>
          {massCompositionOptionSources.map((source) => (
            <SelectItem key={source} value={source}>
              {source}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={column.massComposition?.uncertaintyMode ?? 'none'}
        onValueChange={(uncertaintyMode) =>
          onChange({
            massComposition: {
              ...column.massComposition,
              uncertaintyMode:
                uncertaintyMode === 'none'
                  ? undefined
                  : toMassCompositionUncertaintyMode(uncertaintyMode),
            },
          })
        }
      >
        <SelectTrigger>
          <span>
            {column.massComposition?.uncertaintyMode
              ? i18n._(
                  UNCERTAINTY_MODE_LABELS[
                    column.massComposition.uncertaintyMode
                  ],
                )
              : t`sem modo`}
          </span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{t`sem modo`}</SelectItem>
          {massCompositionUncertaintyModes.map((mode) => (
            <SelectItem key={mode} value={mode}>
              {i18n._(UNCERTAINTY_MODE_LABELS[mode])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={column.massComposition?.quantityMode ?? 'none'}
        onValueChange={(quantityMode) =>
          onChange({
            massComposition: {
              ...column.massComposition,
              quantityMode:
                quantityMode === 'none'
                  ? undefined
                  : toMassCompositionQuantityMode(quantityMode),
            },
          })
        }
      >
        <SelectTrigger>
          <span>{column.massComposition?.quantityMode ?? t`sem modo`}</span>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="none">{t`sem modo`}</SelectItem>
          {massCompositionQuantityModes.map((mode) => (
            <SelectItem key={mode} value={mode}>
              {mode}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select
        value={column.massComposition?.referenceBasis ?? 'certificate'}
        onValueChange={(referenceBasis) =>
          onChange({
            massComposition: {
              ...column.massComposition,
              referenceBasis: toMassCompositionReferenceBasis(referenceBasis),
            },
          })
        }
      >
        <SelectTrigger>
          <span>
            {i18n._(
              REFERENCE_BASIS_LABELS[
                column.massComposition?.referenceBasis ?? 'certificate'
              ],
            )}
          </span>
        </SelectTrigger>
        <SelectContent>
          {MASS_COMPOSITION_REFERENCE_BASES.map((basis) => (
            <SelectItem key={basis} value={basis}>
              {i18n._(REFERENCE_BASIS_LABELS[basis])}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {massCompositionTargetFields.map(([targetName, label]) => (
        <Input
          key={targetName}
          value={column.massComposition?.targetColumns?.[targetName] ?? ''}
          onChange={(event) =>
            onChange({
              massComposition: {
                ...column.massComposition,
                targetColumns: {
                  ...column.massComposition?.targetColumns,
                  [targetName]: event.target.value,
                },
              },
            })
          }
          placeholder={i18n._(label)}
        />
      ))}
    </div>
  )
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

function toInputType(value: unknown): MethodDraftInputType {
  switch (value) {
    case 'number':
    case 'select':
    case 'table':
    case 'text':
      return value
    default:
      return 'text'
  }
}

function toMassUnit(value: unknown): MassUnit {
  switch (value) {
    case 'mg':
    case 'kg':
    case 'g':
      return value
    default:
      return 'g'
  }
}

function toEccentricityVariant(
  value: unknown,
): NonNullable<MethodDraftInput['eccentricityIndicator']>['variant'] {
  switch (value) {
    case 'road_scale':
    case 'circular_platform':
      return value
    default:
      return 'circular_platform'
  }
}

function toTableColumnType(value: unknown): MethodDraftTableColumn['type'] {
  switch (value) {
    case 'text':
    case 'number':
      return value
    default:
      return 'number'
  }
}

function toTableColumnRole(value: unknown): TableColumnRole {
  return tableColumnRoles.find((role) => role === value) ?? 'standard_value'
}

function toTableRole(value: unknown): MethodTableRole | undefined {
  return tableRoles.find((role) => role === value)
}

function toColumnPhase(
  value: unknown,
): MethodDraftTableColumn['phase'] | undefined {
  return columnPhases.find((phase) => phase === value)
}

function toQuantityKind(value: unknown): MethodDraftQuantityKind {
  return methodDraftQuantityKinds.find((kind) => kind === value) ?? 'other'
}

function toMassCompositionOptionSource(
  value: unknown,
): MassCompositionOptionSource {
  switch (value) {
    case 'composition_profiles':
    case 'certified_values':
      return value
    default:
      return 'certified_values'
  }
}

function toMassCompositionQuantityMode(
  value: unknown,
): MassCompositionQuantityMode {
  switch (value) {
    case 'profile_linear':
    case 'linear_per_item_then_rss':
      return value
    default:
      return 'linear_per_item_then_rss'
  }
}

function toMassCompositionReferenceBasis(
  value: unknown,
): MassCompositionReferenceBasis {
  return value === 'nominal_tolerance' ? 'nominal_tolerance' : 'certificate'
}

function toMassCompositionUncertaintyMode(
  value: unknown,
): MassCompositionUncertaintyMode {
  switch (value) {
    case 'expanded_arithmetic':
    case 'standard_arithmetic':
      return value
    default:
      return 'standard_arithmetic'
  }
}
