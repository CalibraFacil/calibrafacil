import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { ReactNode } from 'react'

import { normalizeText } from '@/features/search/ranking'

export type PaletteSection =
  | 'record'
  | 'context'
  | 'create'
  | 'go'
  | 'preferences'
  | 'account'

export type PaletteCommand = {
  id: string
  section: PaletteSection
  label: string
  hint?: string
  icon: ReactNode
  keywords: readonly string[]
  featured: boolean
  keepOpen?: boolean
  shortcutId?: string
  run: () => void
}

const PALETTE_SECTION_HEADINGS: Record<PaletteSection, MessageDescriptor> = {
  record: msg`Este registro`,
  context: msg`Ações desta página`,
  create: msg`Criar`,
  go: msg`Ir para`,
  preferences: msg`Preferências`,
  account: msg`Conta`,
}

export function paletteSectionHeading(section: PaletteSection): string {
  return i18n._(PALETTE_SECTION_HEADINGS[section])
}

const SECTION_ORDER: readonly PaletteSection[] = [
  'record',
  'context',
  'create',
  'go',
  'preferences',
  'account',
]

function commandScore(command: PaletteCommand, query: string): number | null {
  const label = normalizeText(command.label)
  if (label.startsWith(query)) return 0
  if (label.split(' ').some((word) => word.startsWith(query))) return 1
  if (label.includes(query)) return 2
  const extras = [command.hint ?? '', ...command.keywords].map(normalizeText)
  if (extras.some((text) => text.split(' ').some((w) => w.startsWith(query)))) {
    return 3
  }
  if (extras.some((text) => text.includes(query))) return 4
  return null
}

export const COMMANDS_WHEN_SEARCHING = 5

export function matchCommands(
  commands: readonly PaletteCommand[],
  query: string,
): PaletteCommand[] {
  const text = normalizeText(query)
  if (text === '') return commands.filter((command) => command.featured)
  return commands
    .map((command, index) => ({
      command,
      index,
      score: commandScore(command, text),
    }))
    .filter(
      (entry): entry is typeof entry & { score: number } =>
        entry.score !== null,
    )
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .slice(0, COMMANDS_WHEN_SEARCHING)
    .map((entry) => entry.command)
}

export function groupCommands(
  commands: readonly PaletteCommand[],
): Array<{ section: PaletteSection; commands: PaletteCommand[] }> {
  return SECTION_ORDER.flatMap((section) => {
    const inSection = commands.filter((command) => command.section === section)
    return inSection.length > 0 ? [{ section, commands: inSection }] : []
  })
}

export function commandsLead(
  commands: readonly PaletteCommand[],
  query: string,
): boolean {
  const text = normalizeText(query)
  const first = commands[0]
  return text !== '' && first !== undefined && commandScore(first, text) === 0
}
