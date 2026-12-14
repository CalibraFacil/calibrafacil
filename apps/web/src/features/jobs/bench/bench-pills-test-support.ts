import { fireEvent, screen } from '@testing-library/react'

export function openBenchPill(name: RegExp) {
  fireEvent.click(screen.getByRole('button', { name }))
}

export const BENCH_PILL = {
  date: /calibrada em|data da calibração/i,
  location: /definir o local|no cliente|outro local|laboratório/i,
  standards: /padrões/i,
} as const
