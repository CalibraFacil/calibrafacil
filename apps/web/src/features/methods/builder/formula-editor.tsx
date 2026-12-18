import { t } from '@lingui/core/macro'
import { Trash2Icon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Field } from '@calibra-facil/ui/field'

import {
  FORMULA_REPORTING_GROUPS,
  FORMULA_REPORTING_ROLES,
} from '@calibra-facil/shared'

import { reportingRoleLabel } from '@/features/methods/reporting-roles'
import type { MethodDraftFormula, MethodDraftInput } from './types'
import { FormulaExpression } from '@/features/methods/components/formula-expression'
import type { MethodVariableGlossary } from '@/features/methods/variable-glossary'

const reportingGroups = FORMULA_REPORTING_GROUPS
const reportingRoles = FORMULA_REPORTING_ROLES

const formulaScopes = ['scalar', 'table_row'] as const

function parseFormulaScope(
  value: string | null,
): (typeof formulaScopes)[number] {
  return value === 'table_row' ? 'table_row' : 'scalar'
}

function parseReportingGroup(
  value: string | null,
): NonNullable<MethodDraftFormula['reporting']>['group'] {
  switch (value) {
    case 'uncertainty_budget':
    case 'raw_calculation':
      return value
    default:
      return 'calibration_result'
  }
}

function parseReportingPhase(
  value: string | null,
): NonNullable<MethodDraftFormula['reporting']>['phase'] {
  return value === 'before' || value === 'after' ? value : undefined
}

function parseReportingRole(
  value: string | null,
): NonNullable<MethodDraftFormula['reporting']>['role'] {
  return reportingRoles.find((role) => role === value) ?? 'auxiliary'
}

function scopeLabel(scope: (typeof formulaScopes)[number]): string {
  return scope === 'table_row'
    ? t`Uma vez por linha de uma tabela`
    : t`Uma vez por calibração`
}

function groupLabel(group: (typeof reportingGroups)[number]): string {
  switch (group) {
    case 'calibration_result':
      return t`Resultado da calibração`
    case 'uncertainty_budget':
      return t`Orçamento de incerteza`
    case 'raw_calculation':
      return t`Cálculo intermediário`
  }
}

function phaseLabel(phase: 'before' | 'after' | undefined): string {
  return phase === 'before'
    ? t`Antes do ajuste`
    : phase === 'after'
      ? t`Após o ajuste`
      : t`Sem fase (tabela única)`
}

export function FormulaEditor({
  formula,
  inputs,
  glossary,
  onChange,
  onRemove,
}: {
  formula: MethodDraftFormula
  inputs: Array<MethodDraftInput>
  glossary: MethodVariableGlossary
  onChange: (patch: Partial<MethodDraftFormula>) => void
  onRemove: () => void
}) {
  const tableInputs = inputs.filter((input) => input.type === 'table')
  const scopeKind = formula.scope?.kind ?? 'scalar'
  const selectedTableKey =
    formula.scope?.kind === 'table_row'
      ? formula.scope.tableKey
      : (tableInputs[0]?.key ?? '')

  function changeScope(kind: (typeof formulaScopes)[number]) {
    if (kind === 'table_row') {
      onChange({ scope: { kind: 'table_row', tableKey: selectedTableKey } })
      return
    }

    onChange({ scope: { kind: 'scalar' } })
  }

  return (
    <div className="rounded-md border p-3">
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_100px_auto]">
        <Field label={t`Saída`}>
          <Input
            value={formula.outputKey}
            onChange={(event) => onChange({ outputKey: event.target.value })}
          />
        </Field>
        <Field label={t`Rótulo`}>
          <Input
            value={formula.label ?? ''}
            onChange={(event) => onChange({ label: event.target.value })}
          />
        </Field>
        <Field label={t({ message: 'Unidade', context: 'unit of measure' })}>
          <Input
            value={formula.unit ?? ''}
            onChange={(event) => onChange({ unit: event.target.value })}
          />
        </Field>
        <div className="flex items-end justify-end">
          <RemoveButton label={t`Remover fórmula`} onClick={onRemove} />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t`Escopo`}>
          <Select
            value={scopeKind}
            onValueChange={(value) => changeScope(parseFormulaScope(value))}
          >
            <SelectTrigger>
              <span>{scopeLabel(scopeKind)}</span>
            </SelectTrigger>
            <SelectContent>
              {formulaScopes.map((scope) => (
                <SelectItem key={scope} value={scope}>
                  {scopeLabel(scope)}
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
                if (tableKey)
                  onChange({ scope: { kind: 'table_row', tableKey } })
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
      </div>
      <Field label={t`Expressão`}>
        <Textarea
          value={formula.expression}
          onChange={(event) => onChange({ expression: event.target.value })}
          rows={2}
        />
        {formula.expression.trim() ? (
          <FormulaExpression
            expression={formula.expression}
            glossary={glossary}
          />
        ) : null}
      </Field>
      <div className="mt-3 flex items-center gap-2">
        <Checkbox
          checked={Boolean(formula.reporting?.includeInCertificate)}
          onCheckedChange={(checked) =>
            onChange({
              reporting: {
                ...formula.reporting,
                includeInCertificate: checked === true,
              },
            })
          }
        />
        <span className="text-sm text-muted-foreground">
          {t`Incluir no certificado`}
        </span>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <Field label={t`Papel`}>
          <Select
            value={formula.reporting?.role ?? 'auxiliary'}
            onValueChange={(value) =>
              onChange({
                reporting: {
                  ...formula.reporting,
                  role: parseReportingRole(value),
                },
              })
            }
          >
            <SelectTrigger>
              <span>
                {reportingRoleLabel(formula.reporting?.role ?? 'auxiliary')}
              </span>
            </SelectTrigger>
            <SelectContent>
              {reportingRoles.map((role) => (
                <SelectItem key={role} value={role}>
                  {reportingRoleLabel(role)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t`Grupo`}>
          <Select
            value={formula.reporting?.group ?? 'calibration_result'}
            onValueChange={(value) =>
              onChange({
                reporting: {
                  ...formula.reporting,
                  group: parseReportingGroup(value),
                },
              })
            }
          >
            <SelectTrigger>
              <span>
                {groupLabel(formula.reporting?.group ?? 'calibration_result')}
              </span>
            </SelectTrigger>
            <SelectContent>
              {reportingGroups.map((group) => (
                <SelectItem key={group} value={group}>
                  {groupLabel(group)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {formula.scope?.kind === 'table_row' && (
          <Field label={t`Fase`}>
            <Select
              value={formula.reporting?.phase ?? 'none'}
              onValueChange={(value) =>
                onChange({
                  reporting: {
                    ...formula.reporting,
                    phase: parseReportingPhase(value),
                  },
                })
              }
            >
              <SelectTrigger>
                <span>{phaseLabel(formula.reporting?.phase)}</span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{phaseLabel(undefined)}</SelectItem>
                <SelectItem value="before">{phaseLabel('before')}</SelectItem>
                <SelectItem value="after">{phaseLabel('after')}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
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
