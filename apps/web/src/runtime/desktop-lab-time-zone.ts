import { useQuery } from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'
import { isDesktopRuntime } from '@/runtime/desktop'

/**
 * On the desktop, the laboratory's time zone as the local server's bootstrap
 * snapshot carries it (`organization.timeZone`): what the screens read
 * "today" and overdue in when the cloud session is out of reach (offline the
 * active organization comes from nowhere else). Undefined in the browser, and
 * until the snapshot is read.
 */
export function useDesktopLabTimeZone(): string | undefined {
  const { data } = useQuery({
    queryKey: ['desktop', 'lab-time-zone'],
    queryFn: async () => {
      const session = await calibraApi.sync.getSession()
      return session.data?.organization.timeZone ?? null
    },
    enabled: isDesktopRuntime(),
    staleTime: 5 * 60_000,
  })
  return data ?? undefined
}
