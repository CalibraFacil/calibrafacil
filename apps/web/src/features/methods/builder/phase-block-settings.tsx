import { t } from '@lingui/core/macro'
import { useState } from 'react'

import { Button } from '@calibra-facil/ui/button'
import { Field, FieldError } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import {
  declaredPhaseBlocks,
  parsePhaseBlockForm,
  phaseAssignmentOf,
  tablePhaseBlock,
  withPhaseAssignment,
  withReportedPhase,
  withTablePhaseBlock,
  type PhaseBlock,
  type PhasedItem,
  type ReportedPhase,
} from './phase-blocks'
import type { MethodDraftInput } from './types'

const NONE = 'none'
const NEW = 'new'

export function PhaseBlockSettings({
  input,
  inputs,
  onChange,
}: {
  input: MethodDraftInput
  inputs: readonly MethodDraftInput[]
  onChange: (next: MethodDraftInput) => void
}) {
  const current = tablePhaseBlock(input)
  const others = declaredPhaseBlocks(
    inputs.filter((other) => other !== input),
  ).filter((block) => block.key !== current?.key)
  const [form, setForm] = useState({
    key: current?.key ?? '',
    label: current?.label ?? '',
  })
  const [editing, setEditing] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  function apply() {
    const parsed = parsePhaseBlockForm(form, inputs, current?.key ?? null)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      return
    }
    setErrors([])
    setEditing(false)
    onChange(withTablePhaseBlock(input, parsed.block))
  }

  function choose(value: unknown) {
    setErrors([])
    if (value === NONE) {
      setEditing(false)
      onChange(withTablePhaseBlock(input, null))
      return
    }
    if (value === NEW) {
      setForm({ key: '', label: '' })
      setEditing(true)
      return
    }
    const joined = others.find((block) => block.key === value)
    if (joined) {
      setEditing(false)
      onChange(withTablePhaseBlock(input, joined))
    }
  }

  return (
    <div className="space-y-3 rounded-md border p-3">
      <Field
        label={t`Bloco de fases`}
        description={t`Tabelas do mesmo bloco são registradas antes do ajuste, após o ajuste ou nos dois momentos, como o técnico escolher na execução; cada coluna diz a sua fase.`}
      >
        <Select
          value={editing ? NEW : (current?.key ?? NONE)}
          onValueChange={choose}
        >
          <SelectTrigger>
            <span>
              {editing
                ? t`Novo bloco`
                : current
                  ? current.label
                  : t`Nenhum: registrada uma vez`}
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem
              value={NONE}
            >{t`Nenhum: registrada uma vez`}</SelectItem>
            {current && (
              <SelectItem value={current.key}>{current.label}</SelectItem>
            )}
            {others.map((block) => (
              <SelectItem key={block.key} value={block.key}>
                {block.label}
              </SelectItem>
            ))}
            <SelectItem value={NEW}>{t`Novo bloco`}</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      {(editing || current) && (
        <div className="grid gap-3 md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] md:items-end">
          <Field label={t`Chave do bloco`}>
            <Input
              value={form.key}
              onChange={(event) =>
                setForm({ ...form, key: event.target.value })
              }
              onFocus={() => setEditing(true)}
            />
          </Field>
          <Field label={t`Nome do bloco na execução`}>
            <Input
              value={form.label}
              onChange={(event) =>
                setForm({ ...form, label: event.target.value })
              }
              onFocus={() => setEditing(true)}
            />
          </Field>
          {editing && (
            <Button type="button" variant="outline" onClick={apply}>
              {t`Aplicar bloco`}
            </Button>
          )}
        </div>
      )}
      {errors.length > 0 && (
        <FieldError errors={errors.map((message) => ({ message }))} />
      )}
    </div>
  )
}

function reportedPhaseLabel(phase: ReportedPhase | null | undefined): string {
  return phase === 'before'
    ? t`Antes do ajuste`
    : phase === 'after'
      ? t`Após o ajuste`
      : t`Nas duas fases`
}

export function PhaseAssignmentFields<T extends PhasedItem>({
  item,
  blocks,
  onChange,
}: {
  item: T
  blocks: readonly PhaseBlock[]
  onChange: (next: T) => void
}) {
  const assignment = phaseAssignmentOf(item)
  const phase = assignment ? assignment.phase : item.reporting?.phase
  const block = blocks.find((entry) => entry.key === assignment?.block)
  return (
    <>
      {(blocks.length > 0 || assignment) && (
        <Field label={t`Bloco de fases`}>
          <Select
            value={assignment?.block ?? NONE}
            onValueChange={(value) =>
              onChange(
                value === NONE || typeof value !== 'string'
                  ? withPhaseAssignment(item, null)
                  : withPhaseAssignment(item, {
                      block: value,
                      phase: phase ?? null,
                    }),
              )
            }
          >
            <SelectTrigger>
              <span>
                {assignment
                  ? (block?.label ?? assignment.block)
                  : t`Nenhum: calculado sempre`}
              </span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem
                value={NONE}
              >{t`Nenhum: calculado sempre`}</SelectItem>
              {blocks.map((entry) => (
                <SelectItem key={entry.key} value={entry.key}>
                  {entry.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <Field label={t`Fase`}>
        <Select
          value={phase ?? NONE}
          onValueChange={(value) =>
            onChange(
              withReportedPhase(
                item,
                value === 'before' || value === 'after' ? value : null,
              ),
            )
          }
        >
          <SelectTrigger>
            <span>{reportedPhaseLabel(phase)}</span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>{reportedPhaseLabel(null)}</SelectItem>
            <SelectItem value="before">
              {reportedPhaseLabel('before')}
            </SelectItem>
            <SelectItem value="after">{reportedPhaseLabel('after')}</SelectItem>
          </SelectContent>
        </Select>
      </Field>
    </>
  )
}
