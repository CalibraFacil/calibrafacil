import { describe, expect, it } from 'vitest'
import type { NotificationSummary } from '@calibra-facil/client-runtime'

import { toPublishedEntries } from './desktop-bridge'

function notification(
  id: number,
  overrides: Partial<NotificationSummary> = {},
): NotificationSummary {
  return {
    id,
    type: 'JOB_SUBMITTED_FOR_REVIEW',
    priority: 'NORMAL',
    status: 'UNREAD',
    content: {
      key: 'job.submitted_for_review',
      actorName: 'Ana',
      jobCode: `CAL-${id}`,
    },
    actionUrl: `/dashboard/jobs/${id}`,
    createdAt: '2026-09-10T10:00:00.000Z',
    ...overrides,
  }
}

describe('toPublishedEntries', () => {
  it('publishes only what the host needs', () => {
    expect(toPublishedEntries([notification(1)])).toEqual([
      {
        id: 1,
        title: 'Calibração aguardando revisão',
        message: 'Ana enviou a calibração CAL-1 para revisão.',
        status: 'UNREAD',
        actionUrl: '/dashboard/jobs/1',
      },
    ])
  })

  it('normalizes a missing action URL to null', () => {
    expect(
      toPublishedEntries([notification(2, { actionUrl: undefined })])[0]
        ?.actionUrl,
    ).toBeNull()
  })

  it('caps the payload the host receives', () => {
    const many = Array.from({ length: 50 }, (_, index) =>
      notification(index + 1),
    )

    expect(toPublishedEntries(many)).toHaveLength(20)
  })

  it('keeps the newest entries when capping', () => {
    const many = Array.from({ length: 50 }, (_, index) =>
      notification(index + 1),
    )

    expect(toPublishedEntries(many)[0]?.id).toBe(1)
  })

  it('is safe on an empty feed', () => {
    expect(toPublishedEntries([])).toEqual([])
  })
})
