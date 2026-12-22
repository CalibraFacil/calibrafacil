import { t } from '@lingui/core/macro'
import { z } from 'zod'

import type { MethodDraftInput } from './types'

export type PhaseBlock = { key: string; label: string }

export type ReportedPhase = 'before' | 'after'

export type PhaseAssignment = { block: string; phase: ReportedPhase | null }

export type PhasedItem = {
  metadata?: Record<string, string | number | boolean | null>
  reporting?: { phase?: ReportedPhase }
}

const SAFE_KEY = /^[a-zA-Z][a-zA-Z0-9_]*$/

function phaseBlockFormSchema(taken: readonly string[]) {
  return z.object({
    key: z
      .string()
      .trim()
      .min(1, t`Dê uma chave ao bloco de fases.`)
      .regex(
        SAFE_KEY,
        t`A chave do bloco começa com uma letra e tem só letras, números e sublinhado.`,
      )
      .refine(
        (key) => !taken.includes(key),
        t`Outra tabela já declara um bloco com esta chave; para juntar as duas tabelas no mesmo bloco, escolha-o na lista.`,
      ),
    label: z
      .string()
      .trim()
      .min(1, t`Dê ao bloco o nome que o técnico lê na execução.`),
  })
}

export function declaredPhaseBlocks(
  inputs: readonly MethodDraftInput[],
): PhaseBlock[] {
  const blocks: PhaseBlock[] = []
  for (const input of inputs) {
    const key = input.phaseBlockKey?.trim()
    if (!key || blocks.some((block) => block.key === key)) continue
    blocks.push({ key, label: input.phaseBlockLabel?.trim() || key })
  }
  return blocks
}

export function tablePhaseBlock(input: MethodDraftInput): PhaseBlock | null {
  const key = input.phaseBlockKey?.trim()
  if (!key) return null
  return { key, label: input.phaseBlockLabel?.trim() || key }
}

export function withTablePhaseBlock(
  input: MethodDraftInput,
  block: PhaseBlock | null,
): MethodDraftInput {
  const { phaseBlockKey: _key, phaseBlockLabel: _label, ...rest } = input
  return block === null
    ? rest
    : { ...rest, phaseBlockKey: block.key, phaseBlockLabel: block.label }
}

export type PhaseBlockFormResult =
  | { ok: true; block: PhaseBlock }
  | { ok: false; errors: string[] }

export function parsePhaseBlockForm(
  form: { key: string; label: string },
  inputs: readonly MethodDraftInput[],
  ownKey: string | null,
): PhaseBlockFormResult {
  const taken = declaredPhaseBlocks(inputs)
    .map((block) => block.key)
    .filter((key) => key !== ownKey)
  const parsed = phaseBlockFormSchema(taken).safeParse(form)
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => issue.message),
    }
  }
  return { ok: true, block: parsed.data }
}

export function phaseAssignmentOf(item: PhasedItem): PhaseAssignment | null {
  const block = item.metadata?.phaseBlock
  if (typeof block !== 'string' || block.trim() === '') return null
  const phase = item.metadata?.phase
  return {
    block: block.trim(),
    phase: phase === 'before' || phase === 'after' ? phase : null,
  }
}

export function withPhaseAssignment<T extends PhasedItem>(
  item: T,
  assignment: PhaseAssignment | null,
): T {
  const { phaseBlock: _block, phase: _phase, ...metadata } = item.metadata ?? {}
  if (assignment === null) {
    return {
      ...item,
      metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
    }
  }
  return {
    ...item,
    metadata: {
      ...metadata,
      phaseBlock: assignment.block,
      ...(assignment.phase ? { phase: assignment.phase } : {}),
    },
    reporting:
      item.reporting?.phase === undefined
        ? item.reporting
        : { ...item.reporting, phase: assignment.phase ?? undefined },
  }
}

export function withReportedPhase<T extends PhasedItem>(
  item: T,
  phase: ReportedPhase | null,
): T {
  const assignment = phaseAssignmentOf(item)
  const assigned =
    assignment === null
      ? item
      : withPhaseAssignment(item, { block: assignment.block, phase })
  return {
    ...assigned,
    reporting: { ...assigned.reporting, phase: phase ?? undefined },
  }
}
