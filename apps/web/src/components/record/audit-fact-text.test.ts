import { afterEach, describe, expect, it } from 'vitest'

import { activateLocale } from '@calibra-facil/i18n/activate'

import { catalogLoaders } from '@/app/i18n'
import { auditFactNote } from './audit-fact-text'
import { buildRecordTimelineEvents } from './audit-events'
import { auditLogTimelineEvents } from './audit-log-timeline'

const vocabulary = {
  actions: {
    recall_send: { title: 'Recall', type: 'alert' as const },
    delete: { title: 'Removido', type: 'status' as const },
  },
  fields: {},
}

function timeline(rows: Parameters<typeof buildRecordTimelineEvents>[0]) {
  return buildRecordTimelineEvents(rows, vocabulary)
}

afterEach(async () => {
  await activateLocale('pt-BR', [])
})

describe('audit facts', { timeout: 60_000 }, () => {
  it('renders a recall row from its stored fact, with the count’s plural, not from a server sentence', () => {
    const [event] = timeline([
      {
        id: 7,
        action: 'recall_send',
        performedAt: '2026-06-02T12:00:00.000Z',
        reason: null,
        changes: {
          recallId: 3,
          jobIds: [11, 12],
          fact: { key: 'standard_recall_sent', certificateCount: 2 },
        },
      },
    ])
    expect(event?.detail).toBe('Recall aprovado: 2 certificados notificados.')
  })

  it('keeps the person’s reason after the fact', () => {
    const [event] = timeline([
      {
        id: 8,
        action: 'delete',
        performedAt: '2026-06-02T12:00:00.000Z',
        reason: 'Duplicado',
        changes: { fact: { key: 'customer_deleted' } },
      },
    ])
    expect(event?.detail).toBe(
      'Removido junto com o cliente. Motivo: Duplicado',
    )
  })

  it('reads the fact in the reader’s language', async () => {
    await activateLocale('en', catalogLoaders)
    const note = auditFactNote({
      fact: { key: 'job_approval_reverted', jobCode: 'CAL-2026-0007' },
    })
    expect(note).toContain('CAL-2026-0007')
    expect(note).not.toContain('aprovação')
    expect(
      auditLogTimelineEvents([
        {
          id: 1,
          action: 'delete',
          performedAt: '2026-06-02T12:00:00.000Z',
          changes: { fact: { key: 'user_deleted' } },
        },
      ])[0]?.meta,
    ).not.toBe('Usuário excluído.')
  })

  it('ignores a row without a known fact', () => {
    expect(auditFactNote({ reason: 'x' })).toBeNull()
    expect(auditFactNote({ fact: { key: 'unknown' } })).toBeNull()
  })
})
