import { afterEach, describe, expect, it } from 'vitest'

import {
  forgetRecordQueue,
  readRecordQueuePosition,
  recordQueuePosition,
  rememberRecordQueue,
} from './record-queue'

describe('the record queue a list hands to a record', () => {
  afterEach(() => forgetRecordQueue())

  it('places the record in the queue with its neighbours', () => {
    rememberRecordQueue({
      kind: 'jobs',
      label: 'Em revisão',
      ids: ['CAL-1', 'CAL-2', 'CAL-3'],
    })
    expect(readRecordQueuePosition('jobs', 'CAL-2')).toEqual({
      label: 'Em revisão',
      index: 1,
      total: 3,
      previousId: 'CAL-1',
      nextId: 'CAL-3',
    })
    expect(readRecordQueuePosition('jobs', 'CAL-3')?.nextId).toBeNull()
  })

  it('says nothing for another kind, a record outside it or a queue of one', () => {
    const queue = { kind: 'jobs', label: 'Todas', ids: ['CAL-1', 'CAL-2'] }
    expect(recordQueuePosition(queue, 'assets', 'CAL-1')).toBeNull()
    expect(recordQueuePosition(queue, 'jobs', 'CAL-9')).toBeNull()
    expect(
      recordQueuePosition({ ...queue, ids: ['CAL-1'] }, 'jobs', 'CAL-1'),
    ).toBeNull()
    expect(recordQueuePosition(null, 'jobs', 'CAL-1')).toBeNull()
  })
})
