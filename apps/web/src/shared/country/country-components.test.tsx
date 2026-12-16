// @vitest-environment jsdom

import { useState } from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'vitest'

import { AddressFields } from './address-fields'
import { EMPTY_ADDRESS_DRAFT, type AddressDraft } from './address-model'
import { IdentifiersList } from './identifiers-list'
import { newIdentifierDraft, type IdentifierDraft } from './identifiers-model'

afterEach(cleanup)

function withQuery(node: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>
  )
}

function AddressHarness({ country }: { country: string }) {
  const [value, setValue] = useState<AddressDraft>(EMPTY_ADDRESS_DRAFT)
  return withQuery(
    <AddressFields
      idPrefix="test-address"
      country={country}
      value={value}
      onChange={(update) => setValue(update)}
    />,
  )
}

function labels(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('label')).map(
    (label) => label.textContent ?? '',
  )
}

describe('AddressFields', () => {
  it('keeps Brazil CEP-first with bairro and the UF list', () => {
    const { container } = render(<AddressHarness country="BR" />)
    expect(labels(container)).toEqual([
      'CEP',
      'Rua',
      'Número',
      'Complemento',
      'Bairro',
      'Cidade',
      'UF',
    ])
    const uf = screen.getByLabelText('UF')
    expect(within(uf).getByRole('option', { name: 'PR — Paraná' })).toBeTruthy()
  })

  it('lays a German address out as Straße, Hausnummer, PLZ, Ort', () => {
    const { container } = render(<AddressHarness country="DE" />)
    expect(labels(container)).toEqual(['Rua', 'Número', 'PLZ', 'Cidade'])
  })

  it('asks a US address for the state and the ZIP Code', () => {
    const { container } = render(<AddressHarness country="US" />)
    expect(labels(container)).toContain('Estado')
    expect(labels(container)).toContain('ZIP Code')
    expect(
      within(screen.getByLabelText('Estado')).getByRole('option', {
        name: 'IL — Illinois',
      }),
    ).toBeTruthy()
  })

  it('warns, without blocking, on a postal code the country does not use', () => {
    render(<AddressHarness country="DE" />)
    fireEvent.change(screen.getByLabelText('PLZ'), {
      target: { value: 'ABC' },
    })
    expect(screen.getByTestId('postal-code-warning')).toBeTruthy()
  })
})

function IdentifiersHarness({
  country,
  initial,
}: {
  country: string
  initial: IdentifierDraft[]
}) {
  const [drafts, setDrafts] = useState(initial)
  return (
    <IdentifiersList
      idPrefix="test-identifier"
      country={country}
      partyKind="lab"
      owner="lab"
      drafts={drafts}
      onChange={setDrafts}
    />
  )
}

describe('IdentifiersList', () => {
  it('shows the scheme, the print targets and a valid badge', () => {
    render(
      <IdentifiersHarness
        country="FR"
        initial={[newIdentifierDraft('FR_SIREN', '732 829 320', true)]}
      />,
    )
    const row = screen.getByTestId('identifier-row')
    expect(row.getAttribute('data-state')).toBe('valid')
    expect(within(row).getByText('SIREN')).toBeTruthy()
    expect(within(row).getByText('Sai na cobrança')).toBeTruthy()
    expect(within(row).getByTestId('identifier-state').textContent).toContain(
      'Válido',
    )
  })

  it('marks a blocking check as an error to fix before saving', () => {
    render(
      <IdentifiersHarness
        country="DE"
        initial={[newIdentifierDraft('EU_VAT', 'DE136695977', true)]}
      />,
    )
    expect(screen.getByText(/Corrija para salvar/)).toBeTruthy()
    expect(
      screen.getByLabelText('USt-IdNr.').getAttribute('aria-invalid'),
    ).toBe('true')
  })

  it('blocks a lone CNPJ whose check digits do not match', () => {
    render(
      <IdentifiersHarness
        country="BR"
        initial={[newIdentifierDraft('BR_CNPJ', '11.222.333/0001-82', true)]}
      />,
    )
    expect(screen.getByText(/Corrija para salvar/)).toBeTruthy()
    expect(screen.queryByText(/você ainda pode salvar/)).toBeNull()
    expect(screen.queryByTestId('identifier-state')).toBeNull()
  })

  it('updates the state as the number is typed', () => {
    render(
      <IdentifiersHarness
        country="US"
        initial={[newIdentifierDraft('US_EIN', '', true)]}
      />,
    )
    fireEvent.change(screen.getByLabelText('EIN'), {
      target: { value: '12-3456789' },
    })
    expect(
      screen.getByTestId('identifier-row').getAttribute('data-state'),
    ).toBe('unchecked')
  })
})
