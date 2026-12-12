import { describe, expect, it } from 'vitest'

import {
  COMMANDS_WHEN_SEARCHING,
  commandsLead,
  groupCommands,
  matchCommands,
  type PaletteCommand,
} from './commands'

function command(
  id: string,
  label: string,
  overrides: Partial<PaletteCommand> = {},
): PaletteCommand {
  return {
    id,
    section: 'go',
    label,
    icon: null,
    keywords: [],
    featured: false,
    run: () => {},
    ...overrides,
  }
}

const commands = [
  command('new-job', 'Nova calibração', {
    section: 'create',
    featured: true,
    keywords: ['criar'],
  }),
  command('review', 'Pendências de revisão', { hint: 'Operação' }),
  command('jobs', 'Calibrações', { hint: 'Operação', featured: true }),
  command('standards', 'Padrões', { hint: 'Laboratório' }),
  command('sign-out', 'Sair', {
    section: 'account',
    featured: true,
    keywords: ['encerrar'],
  }),
]

describe('matchCommands', () => {
  it('lists the featured commands while nothing is typed', () => {
    expect(matchCommands(commands, '  ').map((c) => c.id)).toEqual([
      'new-job',
      'jobs',
      'sign-out',
    ])
  })

  it('matches without accents and case, label start first', () => {
    expect(matchCommands(commands, 'calibracoes').map((c) => c.id)).toEqual([
      'jobs',
    ])
    expect(matchCommands(commands, 'REVIS').map((c) => c.id)).toEqual([
      'review',
    ])
  })

  it('finds a command by a later word, by its module and by a keyword', () => {
    expect(matchCommands(commands, 'revisao').map((c) => c.id)).toEqual([
      'review',
    ])
    expect(matchCommands(commands, 'laboratorio').map((c) => c.id)).toEqual([
      'standards',
    ])
    expect(matchCommands(commands, 'criar').map((c) => c.id)).toEqual([
      'new-job',
    ])
  })

  it('ranks a label that starts with the query above one that only contains it', () => {
    const list = [
      command('a', 'Revisão das pendências'),
      command('b', 'Pendências de revisão'),
      command('c', 'Equipe pendente'),
    ]
    // b starts with it; a and c only have it as a later word (tie: declared order).
    expect(matchCommands(list, 'pen').map((c) => c.id)).toEqual(['b', 'a', 'c'])
  })

  it('caps the commands under a typed query so the results stay in view', () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      command(`c${index}`, `Ver ${index}`),
    )
    expect(matchCommands(many, 'ver')).toHaveLength(COMMANDS_WHEN_SEARCHING)
  })

  it('finds nothing for an unrelated query', () => {
    expect(matchCommands(commands, 'xyzzy')).toEqual([])
  })
})

describe('command layout', () => {
  it('groups by section in a fixed order', () => {
    expect(
      groupCommands(commands).map((block) => [
        block.section,
        block.commands.length,
      ]),
    ).toEqual([
      ['create', 1],
      ['go', 3],
      ['account', 1],
    ])
  })

  it('leads the list only when the best command starts with the query', () => {
    expect(commandsLead(matchCommands(commands, 'cali'), 'cali')).toBe(true)
    expect(commandsLead(matchCommands(commands, 'revisao'), 'revisao')).toBe(
      false,
    )
    expect(commandsLead([], 'x')).toBe(false)
    expect(commandsLead(commands, '')).toBe(false)
  })
})
