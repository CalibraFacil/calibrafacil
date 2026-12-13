import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { ReactNode } from 'react'

import { normalizeText } from '@/features/search/ranking'

/**
 * A command of the palette: a page to go to, something to create, an action
 * of the page the user is on, the account. Commands share the list with the
 * search results (spec §3.8) and are matched here, not by cmdk, so the results
 * the registers rank are never re-sorted by the command filter.
 */
export type PaletteSection = 'context' | 'create' | 'go' | 'account'

export type PaletteCommand = {
  id: string
  section: PaletteSection
  label: string
  /** Muted text after the label (the module a view belongs to). */
  hint?: string
  icon: ReactNode
  /** Extra words that find it ("nova", "criar"). */
  keywords: readonly string[]
  /** Shown while nothing is typed. */
  featured: boolean
  /** Stays open after running (it opens another palette page). */
  keepOpen?: boolean
  run: () => void
}

const PALETTE_SECTION_HEADINGS: Record<PaletteSection, MessageDescriptor> = {
  context: msg`Ações desta página`,
  create: msg`Criar`,
  go: msg`Ir para`,
  account: msg`Conta`,
}

/** The heading of a section, in the active language. */
export function paletteSectionHeading(section: PaletteSection): string {
  return i18n._(PALETTE_SECTION_HEADINGS[section])
}

const SECTION_ORDER: readonly PaletteSection[] = [
  'context',
  'create',
  'go',
  'account',
]

/** How well `query` matches a command: lower is better, null is no match. */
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

/** Most commands listed under a typed query (the registers' results come first). */
export const COMMANDS_WHEN_SEARCHING = 5

/**
 * The commands to list: the featured ones for an empty query, else those that
 * match, best first (ties keep their declared order).
 */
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

/** Commands grouped by section, in the section order. */
export function groupCommands(
  commands: readonly PaletteCommand[],
): Array<{ section: PaletteSection; commands: PaletteCommand[] }> {
  return SECTION_ORDER.flatMap((section) => {
    const inSection = commands.filter((command) => command.section === section)
    return inSection.length > 0 ? [{ section, commands: inSection }] : []
  })
}

/** Whether the best matching command starts with the query (it leads the list). */
export function commandsLead(
  commands: readonly PaletteCommand[],
  query: string,
): boolean {
  const text = normalizeText(query)
  const first = commands[0]
  return text !== '' && first !== undefined && commandScore(first, text) === 0
}
