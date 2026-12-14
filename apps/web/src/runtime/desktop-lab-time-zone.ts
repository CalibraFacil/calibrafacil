import { useQuery } from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'
import { isDesktopRuntime } from '@/runtime/desktop'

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
