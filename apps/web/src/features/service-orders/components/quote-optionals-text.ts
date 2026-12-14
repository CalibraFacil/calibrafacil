import { plural, t } from '@lingui/core/macro'

export function optionalsCountLabel(count: number): string {
  return plural(count, {
    0: 'sem opcionais',
    one: 'com # opcional',
    other: 'com # opcionais',
  })
}

export function approvedTotalLabel(total: string, count: number): string {
  const optionals = optionalsCountLabel(count)
  return t`Total aprovado: ${total} (${optionals})`
}

export function approvalQuestion(
  total: string,
  chosen: ReadonlyArray<{ description: string }>,
): string {
  const [only] = chosen
  if (chosen.length === 1 && only) {
    const optional = only.description
    return t`Aprovar o orçamento de ${total}, com o opcional ${optional}?`
  }
  const optionals = optionalsCountLabel(chosen.length)
  return t`Aprovar o orçamento de ${total}, ${optionals}?`
}
