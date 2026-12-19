import { t } from '@lingui/core/macro'
import { Trash2Icon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Field } from '@calibra-facil/ui/field'

import { TABLE_STATISTICS } from '@calibra-facil/shared'

import type { MethodDraftInput, MethodDraftVariableBinding } from './types'
import { pickOption } from './vocabulary'
import { enumLabel } from './enum-labels'

function parseTableStatistic(
  statistic: string | null,
): Extract<
  MethodDraftVariableBinding,
  { source: 'table_statistic' }
>['statistic'] {
  return pickOption(TABLE_STATISTICS, statistic, 'mean')
}

function parseEnvironmentField(
  field: string | null,
): Extract<MethodDraftVariableBinding, { source: 'environment' }>['field'] {
  switch (field) {
    case 'humidity':
    case 'pressure':
      return field
    default:
      return 'temperature'
  }
}

export function VariableEditor({
  variable,
  inputs,
  onChange,
  onRemove,
}: {
  variable: MethodDraftVariableBinding
  inputs: Array<MethodDraftInput>
  onChange: (binding: MethodDraftVariableBinding) => void
  onRemove: () => void
}) {
  const tableInputs = inputs.filter((input) => input.type === 'table')
  const numericInputs = inputs.filter((input) => input.type === 'number')
  const selectedTable =
    'fieldKey' in variable
      ? tableInputs.find((input) => input.key === variable.fieldKey)
      : undefined
  const selectedColumns = selectedTable?.columns ?? []

  function changeSource(source: MethodDraftVariableBinding['source']) {
    if (source === 'environment') {
      onChange({
        key: variable.key,
        label: variable.label,
        source,
        field: 'temperature',
      })
      return
    }

    if (source === 'standard') {
      onChange({
        key: variable.key,
        label: variable.label,
        source,
        valueKey: 'uncertainty',
      })
      return
    }

    if (source === 'standard_channel') {
      onChange({
        key: variable.key,
        label: variable.label,
        source,
        channelKey: 'temperature',
        property: 'value',
      })
      return
    }

    if (source === 'table_column' || source === 'table_statistic') {
      const fieldKey = tableInputs[0]?.key ?? ''
      const columnKey = tableInputs[0]?.columns?.[0]?.key ?? ''
      if (source === 'table_statistic') {
        onChange({
          key: variable.key,
          label: variable.label,
          source,
          fieldKey,
          columnKey,
          statistic: 'mean',
        })
        return
      }

      onChange({
        key: variable.key,
        label: variable.label,
        source,
        fieldKey,
        columnKey,
      })
      return
    }

    onChange({
      key: variable.key,
      label: variable.label,
      source,
      fieldKey: numericInputs[0]?.key ?? '',
    })
  }

  return (
    <div className="rounded-md border p-3">
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_160px_auto]">
        <Field label={t`Chave`}>
          <Input
            value={variable.key}
            onChange={(event) =>
              onChange({ ...variable, key: event.target.value })
            }
          />
        </Field>
        <Field label={t`Rótulo`}>
          <Input
            value={variable.label ?? ''}
            onChange={(event) =>
              onChange({ ...variable, label: event.target.value })
            }
          />
        </Field>
        <Field label={t`Origem`}>
          <Select
            value={variable.source}
            onValueChange={(source) => {
              if (source) changeSource(source)
            }}
          >
            <SelectTrigger>
              <span>{enumLabel(variable.source)}</span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="data_field">
                {enumLabel('data_field')}
              </SelectItem>
              <SelectItem value="table_column">
                {enumLabel('table_column')}
              </SelectItem>
              <SelectItem value="table_statistic">
                {enumLabel('table_statistic')}
              </SelectItem>
              <SelectItem value="environment">
                {enumLabel('environment')}
              </SelectItem>
              <SelectItem value="standard">{enumLabel('standard')}</SelectItem>
              <SelectItem value="standard_channel">
                {enumLabel('standard_channel')}
              </SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <div className="flex items-end justify-end">
          <RemoveButton label={t`Remover variável`} onClick={onRemove} />
        </div>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        {'fieldKey' in variable && (
          <Field label={t`Campo`}>
            <Select
              value={variable.fieldKey}
              onValueChange={(fieldKey) => {
                if (fieldKey) onChange({ ...variable, fieldKey })
              }}
            >
              <SelectTrigger>
                <span>{variable.fieldKey || t`Campo`}</span>
              </SelectTrigger>
              <SelectContent>
                {(variable.source === 'data_field'
                  ? numericInputs
                  : tableInputs
                ).map((input) => (
                  <SelectItem key={input.key} value={input.key}>
                    {input.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {'columnKey' in variable && (
          <Field label={t`Coluna`}>
            <Select
              value={variable.columnKey}
              onValueChange={(columnKey) => {
                if (columnKey) onChange({ ...variable, columnKey })
              }}
            >
              <SelectTrigger>
                <span>{variable.columnKey || t`Coluna`}</span>
              </SelectTrigger>
              <SelectContent>
                {selectedColumns.map((column) => (
                  <SelectItem key={column.key} value={column.key}>
                    {column.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {variable.source === 'table_statistic' && (
          <Field label={t`Estatística`}>
            <Select
              value={variable.statistic}
              onValueChange={(statistic) =>
                onChange({
                  ...variable,
                  statistic: parseTableStatistic(statistic),
                })
              }
            >
              <SelectTrigger>
                <span>{enumLabel(variable.statistic)}</span>
              </SelectTrigger>
              <SelectContent>
                {TABLE_STATISTICS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {enumLabel(item)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {variable.source === 'environment' && (
          <Field label={t`Ambiente`}>
            <Select
              value={variable.field}
              onValueChange={(field) =>
                onChange({
                  ...variable,
                  field: parseEnvironmentField(field),
                })
              }
            >
              <SelectTrigger>
                <span>{enumLabel(variable.field)}</span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="temperature">
                  {enumLabel('temperature')}
                </SelectItem>
                <SelectItem value="humidity">
                  {enumLabel('humidity')}
                </SelectItem>
                <SelectItem value="pressure">
                  {enumLabel('pressure')}
                </SelectItem>
              </SelectContent>
            </Select>
          </Field>
        )}
        {variable.source === 'standard' && (
          <Field label={t`Valor do padrão`}>
            <Input
              value={variable.valueKey}
              onChange={(event) =>
                onChange({ ...variable, valueKey: event.target.value })
              }
            />
          </Field>
        )}
        {variable.source === 'standard_channel' && (
          <>
            <Field label={t`Canal`}>
              <Input
                value={variable.channelKey}
                onChange={(event) =>
                  onChange({ ...variable, channelKey: event.target.value })
                }
              />
            </Field>
            <Field label={t`Propriedade`}>
              <Select
                value={variable.property}
                onValueChange={(property) => {
                  if (
                    property === 'value' ||
                    property === 'correction' ||
                    property === 'uncertainty' ||
                    property === 'coverageFactor' ||
                    property === 'drift'
                  ) {
                    onChange({ ...variable, property })
                  }
                }}
              >
                <SelectTrigger>
                  <span>{enumLabel(variable.property)}</span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="value">{enumLabel('value')}</SelectItem>
                  <SelectItem value="correction">
                    {enumLabel('correction')}
                  </SelectItem>
                  <SelectItem value="uncertainty">
                    {enumLabel('uncertainty')}
                  </SelectItem>
                  <SelectItem value="coverageFactor">
                    {enumLabel('coverageFactor')}
                  </SelectItem>
                  <SelectItem value="drift">{enumLabel('drift')}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </>
        )}
      </div>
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
