// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildJobsList } from '@calibra-facil/contracts/fixtures'
import type { JobListItem } from '@calibra-facil/contracts'

const detail = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children?: React.ReactNode }) => <a>{children}</a>,
  useNavigate: () => vi.fn(),
}))

vi.mock('@/features/methods/runtime/math-runtime', () => ({
  normalizeMethodValidations: (validations: unknown) =>
    Array.isArray(validations) ? validations : [],
}))

vi.mock('@/features/jobs/queries', () => ({
  getJobCertificateDownloadUrl: vi.fn(),
  jobDetailQueryOptions: ({ id }: { id: string }) => ({
    queryKey: ['jobs', 'detail', id],
    queryFn: detail,
  }),
}))

globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

import { AssetCalibrationHistory } from './asset-calibration-history'

afterEach(cleanup)

function approved(): JobListItem {
  const base = buildJobsList().data[0]
  if (!base) throw new Error('fixture has a row')
  return {
    ...base,
    id: 41,
    jobId: 'CAL-2026-0041',
    status: 'APPROVED',
    approvedAt: '2026-11-01T10:00:00.000Z',
  }
}

describe('AssetCalibrationHistory', () => {
  it('a failed verdict/U read shows "não carregou · tentar de novo", not "—"', async () => {
    detail.mockRejectedValue(new Error('offline'))
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <AssetCalibrationHistory
          jobs={[approved()]}
          total={1}
          page={1}
          onPageChange={vi.fn()}
          isLoading={false}
          error={null}
        />
      </QueryClientProvider>,
    )

    // Both cells (verdict and U) share the one failed read.
    await waitFor(() =>
      expect(screen.getAllByText('não carregou')).toHaveLength(2),
    )
    const retries = screen.getAllByRole('button', { name: 'tentar de novo' })
    expect(retries).toHaveLength(2)

    detail.mockClear()
    fireEvent.click(retries[0] ?? document.body)
    await waitFor(() => expect(detail).toHaveBeenCalledOnce())
  })
})
