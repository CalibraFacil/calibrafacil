import type { LucideIcon } from 'lucide-react'

import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

type EventTimelineBadge = {
  label: string
  variant?: 'default' | 'secondary' | 'error' | 'outline'
}

export type EventTimelineItem = {
  id: string
  title: string
  timestamp: string | null
  description?: string | null
  actor?: string | null
  icon: LucideIcon
  dotClassName?: string
  status?: 'completed' | 'active' | 'pending'
  badges?: EventTimelineBadge[]
}

export function eventTimelineEntries(
  items: ReadonlyArray<EventTimelineItem>,
): TimelineEvent[] {
  return items.flatMap((item): TimelineEvent[] => {
    if (!item.timestamp) return []
    const Icon = item.icon
    const badges = (item.badges ?? []).map((badge) => badge.label)
    const meta = [item.description, ...badges].filter(Boolean).join(' · ')
    return [
      {
        id: item.id,
        title: item.title,
        at: item.timestamp,
        actor: item.actor ?? null,
        icon: <Icon />,
        tone:
          badges.length > 0 && item.badges?.some((b) => b.variant === 'error')
            ? 'critical'
            : undefined,
        meta: meta || null,
      },
    ]
  })
}
