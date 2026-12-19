import { t } from '@lingui/core/macro'

import type { MethodVariableGlossary } from '@/features/methods/variable-glossary'

export type MethodNameOf = (name: string) => string | null | undefined

function isInternalName(name: string): boolean {
  return name === '' || name.startsWith('_') || name.includes('__')
}

export function namedItem(name: string, nameOf?: MethodNameOf): string {
  const label = nameOf?.(name)
  if (label) return `“${label}”`
  return isInternalName(name) ? t`um valor do método` : `“${name}”`
}

export function glossaryNames(glossary: MethodVariableGlossary): MethodNameOf {
  return (name) => glossary.get(name)?.label
}
