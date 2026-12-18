import { t } from '@lingui/core/macro'
import { z } from 'zod'

export type MethodVariable = {
  label: string
  symbol: string | null
}

export type MethodVariableGlossary = ReadonlyMap<string, MethodVariable>

type GlossaryColumn = { key: string; label: string; type?: string | null }

export type GlossarySource = {
  dataFields: ReadonlyArray<{
    key: string
    label: string
    type: string
    columns?: ReadonlyArray<GlossaryColumn> | null
  }>
  formulas: ReadonlyArray<{ outputKey: string; label?: string | null }>
  measurementModels?: ReadonlyArray<{
    key?: string | null
    label?: string | null
    measurand?: string | null
    quantities?: unknown
  }> | null
  variableBindings?: ReadonlyArray<{
    key: string
    label?: string | null
  }> | null
  standards?: ReadonlyArray<GlossaryStandard> | null
}

export type GlossaryStandard = {
  id: number
  name: string
  certifiedValues?: ReadonlyArray<{ nominal: string }> | null
  metrologyData?: {
    channels?: ReadonlyArray<{ key: string }> | null
  } | null
}

function addStandardVariables(
  add: (key: string, variable: MethodVariable) => void,
  standard: GlossaryStandard,
) {
  const name = standard.name
  const prefix = `std_${standard.id}`
  const plain = (label: string): MethodVariable => ({ label, symbol: null })
  add(`${prefix}_uncertainty`, plain(t`${name}: incerteza expandida`))
  add(`${prefix}_k`, plain(t`${name}: fator de abrangência`))
  add(`${prefix}_coverageFactor`, plain(t`${name}: fator de abrangência`))
  add(`${prefix}_drift`, plain(t`${name}: deriva`))
  for (const certified of standard.certifiedValues ?? []) {
    const nominal = certified.nominal
    const key = `${prefix}_${nominal.replace(/\s+/g, '')}`
    add(key, plain(t`${name}: valor certificado de ${nominal}`))
    add(
      `${key}_u`,
      plain(t`${name}: incerteza do valor certificado de ${nominal}`),
    )
  }
  for (const channel of standard.metrologyData?.channels ?? []) {
    const channelKey = channel.key
    const key = `${prefix}_${channelKey}`
    add(key, plain(t`${name}: valor do canal ${channelKey}`))
    add(`${key}_correction`, plain(t`${name}: correção do canal ${channelKey}`))
    add(`${key}_u`, plain(t`${name}: incerteza do canal ${channelKey}`))
    add(
      `${key}_k`,
      plain(t`${name}: fator de abrangência do canal ${channelKey}`),
    )
  }
}

const SYMBOL_IN_LABEL =
  /^(.*\S)\s+\(([\p{L}][\p{L}\p{N}_'′]*(?:\([\p{L}\p{N}_,]*\))?)\)$/u

function looksLikeSymbol(text: string): boolean {
  return text.length <= 3 || /[_\p{N}\u0370-\u03ff]/u.test(text)
}

export function methodVariable(label: string): MethodVariable {
  const match = SYMBOL_IN_LABEL.exec(label.trim())
  const symbol = match?.[2]
  if (match?.[1] && symbol && looksLikeSymbol(symbol)) {
    return { label: match[1], symbol }
  }
  return { label: label.trim(), symbol: null }
}

const quantitySchema = z.object({
  symbol: z.string(),
  source: z
    .union([
      z.object({ kind: z.literal('input'), key: z.string() }),
      z.object({ kind: z.literal('formula'), key: z.string() }),
      z.object({
        kind: z.literal('table_column'),
        tableKey: z.string(),
        columnKey: z.string(),
      }),
      z.object({ kind: z.literal('constant') }),
    ])
    .optional(),
})

function statisticLabel(statistic: string, column: string): string | null {
  switch (statistic) {
    case 'mean':
      return t`média de ${column}`
    case 'sample_stddev':
      return t`desvio-padrão de ${column}`
    case 'count':
      return t`número de leituras de ${column}`
    case 'min':
      return t`mínimo de ${column}`
    case 'max':
      return t`máximo de ${column}`
    default:
      return null
  }
}

const STATISTICS = ['mean', 'sample_stddev', 'count', 'min', 'max'] as const

function environmentLabel(key: string): string | null {
  switch (key) {
    case 'env_temperature':
      return t`Temperatura ambiente`
    case 'env_humidity':
      return t`Umidade ambiente`
    case 'env_pressure':
      return t`Pressão ambiente`
    default:
      return null
  }
}

export function methodVariableGlossary(
  source: GlossarySource,
): MethodVariableGlossary {
  const glossary = new Map<string, MethodVariable>()
  const add = (key: string, variable: MethodVariable) => {
    if (!glossary.has(key)) glossary.set(key, variable)
  }

  for (const formula of source.formulas) {
    if (formula.label) add(formula.outputKey, methodVariable(formula.label))
  }

  for (const field of source.dataFields) {
    if (field.type !== 'table') {
      add(field.key, methodVariable(field.label))
      continue
    }
    for (const column of field.columns ?? []) {
      const variable = methodVariable(column.label)
      add(`${field.key}_${column.key}`, variable)
      add(column.key, variable)
      for (const statistic of STATISTICS) {
        const label = statisticLabel(statistic, variable.label)
        if (label) {
          add(`${field.key}_${column.key}_${statistic}`, {
            label,
            symbol: null,
          })
        }
      }
    }
  }

  for (const model of source.measurementModels ?? []) {
    if (model.key && model.label) {
      const variable = methodVariable(model.label)
      add(model.key, {
        label: variable.label,
        symbol: variable.symbol ?? model.measurand ?? null,
      })
    }
    const quantities = z.array(z.unknown()).safeParse(model.quantities)
    for (const raw of quantities.success ? quantities.data : []) {
      const parsed = quantitySchema.safeParse(raw)
      if (!parsed.success) continue
      const { symbol, source: quantitySource } = parsed.data
      if (glossary.has(symbol)) continue
      const sourceKey =
        quantitySource?.kind === 'table_column'
          ? `${quantitySource.tableKey}_${quantitySource.columnKey}`
          : quantitySource?.kind === 'input' ||
              quantitySource?.kind === 'formula'
            ? quantitySource.key
            : null
      const known = sourceKey ? glossary.get(sourceKey) : undefined
      if (known) add(symbol, known)
    }
  }

  for (const binding of source.variableBindings ?? []) {
    const builtIn = environmentLabel(binding.key)
    if (builtIn) add(binding.key, { label: builtIn, symbol: null })
    else if (binding.label) add(binding.key, methodVariable(binding.label))
  }

  for (const standard of source.standards ?? []) {
    addStandardVariables(add, standard)
  }

  for (const key of ['env_temperature', 'env_humidity', 'env_pressure']) {
    const label = environmentLabel(key)
    if (label) add(key, { label, symbol: null })
  }

  return glossary
}

export type ExpressionPart =
  | { kind: 'text'; text: string }
  | { kind: 'variable'; key: string; variable: MethodVariable }

const IDENTIFIER = /[A-Za-z_][A-Za-z0-9_]*/g
const OPERATORS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\*/g, '·'],
  [/<=/g, '≤'],
  [/>=/g, '≥'],
  [/!=/g, '≠'],
]

function prettyOperators(text: string): string {
  return OPERATORS.reduce(
    (current, [pattern, replacement]) => current.replace(pattern, replacement),
    text,
  )
}

export function expressionParts(
  expression: string,
  glossary: MethodVariableGlossary,
): ExpressionPart[] {
  const parts: ExpressionPart[] = []
  let text = ''
  let last = 0
  for (const match of expression.matchAll(IDENTIFIER)) {
    const start = match.index ?? 0
    const name = match[0]
    text += prettyOperators(expression.slice(last, start))
    last = start + name.length
    const isCall = /^\s*\(/.test(expression.slice(last))
    const variable = isCall ? undefined : glossary.get(name)
    if (!variable) {
      text += name
      continue
    }
    if (text) parts.push({ kind: 'text', text })
    text = ''
    parts.push({ kind: 'variable', key: name, variable })
  }
  text += prettyOperators(expression.slice(last))
  if (text) parts.push({ kind: 'text', text })
  return parts
}

export function textParts(
  text: string,
  glossary: MethodVariableGlossary,
): ExpressionPart[] {
  const parts: ExpressionPart[] = []
  let last = 0
  for (const match of text.matchAll(IDENTIFIER)) {
    const name = match[0]
    const variable = glossary.get(name)
    if (!variable || (name.length < 4 && !name.includes('_'))) continue
    const start = match.index ?? 0
    if (start > last)
      parts.push({ kind: 'text', text: text.slice(last, start) })
    parts.push({ kind: 'variable', key: name, variable })
    last = start + name.length
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) })
  return parts
}

export function expressionSymbols(
  expression: string,
  glossary: MethodVariableGlossary,
): MethodVariable[] {
  const seen = new Set<string>()
  const symbols: MethodVariable[] = []
  for (const part of expressionParts(expression, glossary)) {
    if (part.kind !== 'variable' || !part.variable.symbol) continue
    if (seen.has(part.variable.symbol)) continue
    seen.add(part.variable.symbol)
    symbols.push(part.variable)
  }
  return symbols
}

export function variableDisplayName(
  key: string,
  glossary: MethodVariableGlossary,
): string {
  return glossary.get(key)?.label ?? key
}
