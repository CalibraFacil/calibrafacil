// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CatalogOption } from '@calibra-facil/contracts'

import { CatalogSuggestions, ModelApprovalRow } from './catalog-suggestions'

const OPTION: CatalogOption = {
  key: 'm:m-upx-skyled',
  kind: 'model',
  modelId: 'm-upx-skyled',
  brand: 'UPX',
  manufacturer: null,
  model: 'SKY LED',
  family: false,
  part: 'instrument',
  approval: {
    name: 'Portaria Inmetro 421/2026',
    number: 421,
    year: 2026,
    status: 'em_vigor',
    pdfUrl: null,
  },
  plate: {
    classes: ['III'],
    max: { from: 15, to: 30, unit: 'kg' },
  },
  verified: true,
  match: 'exact',
  brandApprox: false,
  approvalMatched: false,
}

const DEFINITION = [
  { key: 'capacity', label: 'Capacidade Máxima', type: 'number', unit: 'g' },
  {
    key: 'accuracyClass',
    label: 'Classe de exatidão',
    type: 'select',
    options: ['I', 'II', 'III', 'IIII'],
  },
  { key: 'portaria', label: 'Portaria', type: 'text' },
]

const FORM = {
  manufacturer: 'UPX',
  model: 'SKY LED',
  modelId: 'm-upx-skyled',
  baseMeasurementUnit: 'kg',
  specifications: {},
}

describe('CatalogSuggestions', () => {
  it('fills nothing until "Usar" is clicked, and never offers a range', () => {
    const onTake = vi.fn()
    render(
      <CatalogSuggestions
        option={OPTION}
        definition={DEFINITION}
        form={FORM}
        onTake={onTake}
      />,
    )
    expect(onTake).not.toHaveBeenCalled()
    expect(screen.getAllByRole('button', { name: /^Usar/ })).toHaveLength(2)
    expect(screen.getByText('Confira na placa')).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Usar Aprovação do modelo: Portaria Inmetro 421/2026',
      }),
    )
    expect(onTake).toHaveBeenCalledWith({
      specifications: { portaria: 'Portaria Inmetro 421/2026' },
    })
  })

  it('says a taken value is in use', () => {
    render(
      <CatalogSuggestions
        option={OPTION}
        definition={DEFINITION}
        form={{ ...FORM, specifications: { accuracyClass: 'III' } }}
        onTake={vi.fn()}
      />,
    )
    expect(screen.getByText('Em uso')).toBeTruthy()
  })
})

describe('ModelApprovalRow', () => {
  it('says the portaria is missing and offers to fill it, with the legal note', () => {
    render(<ModelApprovalRow value="" legal />)
    expect(screen.getByText('Não consta')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Informar a portaria' }),
    ).toBeTruthy()
    expect(screen.getByText(/Portaria Inmetro 457\/2021/)).toBeTruthy()
  })

  it('offers to correct a portaria already filled', () => {
    render(<ModelApprovalRow value="Portaria Inmetro 236/1994" legal={false} />)
    expect(screen.getByText('Portaria Inmetro 236/1994')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Corrigir' })).toBeTruthy()
  })
})
