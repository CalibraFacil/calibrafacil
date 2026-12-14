import { InboxIcon } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { splitEmptyQueues, type PanelItem } from './views-panel'

function item(id: string, extra: Partial<PanelItem> = {}): PanelItem {
  return {
    id,
    label: id,
    href: `/${id}`,
    icon: InboxIcon,
    active: false,
    ...extra,
  }
}

describe('splitEmptyQueues', () => {
  it('folds two or more known-empty queues and keeps the rest in order', () => {
    const { shown, folded } = splitEmptyQueues({
      foldEmpty: true,
      items: [
        item('a', { count: { value: 3, tone: 'neutral' } }),
        item('b', { empty: true }),
        item('c'),
        item('d', { empty: true }),
      ],
    })
    expect(shown.map((entry) => entry.id)).toEqual(['a', 'c'])
    expect(folded.map((entry) => entry.id)).toEqual(['b', 'd'])
  })

  it('never folds the queue the user is on, nor a single empty one', () => {
    const active = splitEmptyQueues({
      foldEmpty: true,
      items: [
        item('a', { empty: true, active: true }),
        item('b', { empty: true }),
      ],
    })
    expect(active.folded).toEqual([])
    expect(active.shown).toHaveLength(2)
  })

  it('leaves groups that do not fold alone', () => {
    const { shown, folded } = splitEmptyQueues({
      items: [item('a', { empty: true }), item('b', { empty: true })],
    })
    expect(folded).toEqual([])
    expect(shown).toHaveLength(2)
  })
})
