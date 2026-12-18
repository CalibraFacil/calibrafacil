import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import type { MethodDiagnostic } from './types'

export interface DiagnosticView {
  message: string
  detail?: string
}

interface ShapeIssue {
  path: string
  message: string
}

const MAX_NAMED_FIELDS = 3

const FIELD_LABELS: Record<string, MessageDescriptor> = {
  name: msg`Nome`,
  description: msg`Descrição`,
  version: msg`Versão`,
  assetTypeId: msg`Tipo de instrumento`,
  discipline: msg`Grandeza`,
  inputs: msg`Entradas`,
  formulas: msg`Fórmulas`,
  measurementModels: msg`Modelos de medição`,
  acceptanceCriteria: msg`Critérios de aceitação`,
  previewScenarios: msg`Cenários de preview`,
  metadata: msg`Metadados`,
  key: msg`chave`,
  label: msg`rótulo`,
  unit: msg`unidade`,
  expression: msg`expressão`,
}

function labelPath(segments: string[]): string {
  return segments
    .map((segment) => {
      if (/^\d+$/.test(segment)) return String(Number(segment) + 1)
      const label = FIELD_LABELS[segment]
      return label ? i18n._(label) : segment
    })
    .join(' › ')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readShapeIssues(message: string): ShapeIssue[] | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(message)
  } catch {
    return null
  }
  if (!Array.isArray(parsed)) return null
  const issues: ShapeIssue[] = []
  for (const item of parsed) {
    if (!isRecord(item)) return null
    const path = Array.isArray(item.path)
      ? labelPath(item.path.map((segment) => String(segment)))
      : ''
    issues.push({
      path,
      message: typeof item.message === 'string' ? item.message : '',
    })
  }
  return issues
}

export function describeDiagnostic(
  diagnostic: Pick<MethodDiagnostic, 'code' | 'message' | 'explanation'>,
): DiagnosticView {
  if (diagnostic.explanation) {
    return { message: diagnostic.explanation, detail: diagnostic.message }
  }
  if (diagnostic.code !== 'METHOD_SHAPE_INVALID') {
    return { message: diagnostic.message }
  }
  const issues = readShapeIssues(diagnostic.message)
  if (!issues || issues.length === 0) {
    return {
      message: t`O rascunho do método está incompleto ou fora do formato esperado. Revise os campos e compile de novo.`,
      detail: diagnostic.message,
    }
  }
  const places = [...new Set(issues.map((issue) => issue.path).filter(Boolean))]
  const named = places.slice(0, MAX_NAMED_FIELDS).join(', ')
  const rest = places.length - MAX_NAMED_FIELDS
  const where =
    places.length === 0
      ? null
      : rest > 0
        ? t`Onde: ${named} e mais ${rest}.`
        : t`Onde: ${named}.`
  const issueCount = issues.length
  const fields = plural(issueCount, {
    0: 'O rascunho tem 0 campos inválidos ou ausentes.',
    one: 'O rascunho tem # campo inválido ou ausente.',
    other: 'O rascunho tem # campos inválidos ou ausentes.',
  })
  return {
    message: where
      ? t`${fields} ${where} Corrija e compile de novo.`
      : t`${fields} Corrija e compile de novo.`,
    detail: diagnostic.message,
  }
}
