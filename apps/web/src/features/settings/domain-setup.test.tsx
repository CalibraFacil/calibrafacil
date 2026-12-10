// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DnsRecordList, SetupSteps } from './domain-setup'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('DnsRecordList', () => {
  it('shows each record verbatim with a copy button on the host and the value', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    render(
      <DnsRecordList
        records={[
          {
            type: 'TXT',
            name: '_calibra.portal.exemplo.com.br',
            value: 'calibra-verify=abc123',
            status: 'pending',
          },
        ]}
      />,
    )

    expect(screen.getByText('_calibra.portal.exemplo.com.br')).toBeTruthy()
    expect(screen.getByText('calibra-verify=abc123')).toBeTruthy()
    expect(screen.getByText('Pendente')).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Copiar o valor do registro TXT (_calibra.portal.exemplo.com.br)',
      }),
    )
    expect(writeText).toHaveBeenCalledWith('calibra-verify=abc123')
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Copiar o nome do registro TXT (_calibra.portal.exemplo.com.br)',
      }),
    )
    expect(writeText).toHaveBeenCalledWith('_calibra.portal.exemplo.com.br')
  })
})

describe('SetupSteps', () => {
  it('marks the current step and announces the finished ones', () => {
    render(
      <SetupSteps
        steps={[
          { id: 'a', title: 'Informe o domínio', state: 'done' },
          { id: 'b', title: 'Publique o TXT', state: 'current' },
          { id: 'c', title: 'Verifique', state: 'todo' },
        ]}
      />,
    )

    const items = screen.getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[1]?.getAttribute('aria-current')).toBe('step')
    expect(items[0]?.textContent).toContain('(concluída)')
    expect(items[2]?.getAttribute('aria-current')).toBeNull()
  })
})
