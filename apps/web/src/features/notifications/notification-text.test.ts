import { afterEach, describe, expect, it } from 'vitest'

import { activateLocale } from '@calibra-facil/i18n/activate'
import { formatCalendarDate } from '@calibra-facil/shared/format'

import { catalogLoaders } from '@/app/i18n'
import { notificationText } from './notification-text'

afterEach(async () => {
  await activateLocale('pt-BR', [])
})

describe('notificationText (QA-042)', { timeout: 60_000 }, () => {
  it('renders a stored notice in the reader’s language, with its date format', async () => {
    await activateLocale('en', catalogLoaders)
    const text = notificationText({
      key: 'job.overdue',
      jobCode: 'CAL-2026-0001',
      daysOverdue: 3,
      dueDate: '2026-06-30',
    })
    expect(text.title).toBe('Calibration overdue')
    expect(text.message).toBe(
      `Calibration CAL-2026-0001 is 3 days overdue (due: ${formatCalendarDate('2026-06-30')}).`,
    )
    expect(text.message).not.toContain('30/06/2026')
  })

  it('reads in pt-BR with the plural the count needs', () => {
    expect(
      notificationText({
        key: 'request.submitted',
        customerName: 'ACME',
        requestId: 5,
        itemCount: 1,
      }),
    ).toEqual({
      title: 'Nova solicitação de calibração',
      message: 'ACME enviou a solicitação #5 com 1 item.',
    })
    expect(
      notificationText({
        key: 'request.submitted',
        customerName: 'ACME',
        requestId: 5,
        itemCount: 2,
      }).message,
    ).toBe('ACME enviou a solicitação #5 com 2 itens.')
  })

  it('names someone when the actor is gone', () => {
    expect(
      notificationText({
        key: 'job.approved',
        actorName: null,
        jobCode: 'CAL-1',
      }).message,
    ).toBe('Um usuário aprovou a calibração CAL-1.')
  })
})
