// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { AccreditationSealPreview } from './accreditation-seal-preview'

afterEach(cleanup)

// Discussion #416: the settings preview shows what the certificate prints.
describe('AccreditationSealPreview', () => {
  it('Cgcre: previews the seal with the CAL number', () => {
    const { container } = render(
      <AccreditationSealPreview
        status="active"
        accreditationNumber="0123"
        bodyCode="cgcre"
        bodyName=""
      />,
    )

    expect(screen.getByRole('img', { name: /CAL 0123/ })).toBeTruthy()
    expect(container.querySelector('[data-accreditation-mark="text"]')).toBe(
      null,
    )
  })

  it('[HIGH RISK] A2LA: previews no seal artwork, only the body and 7486.01 as typed', () => {
    const { container } = render(
      <AccreditationSealPreview
        status="active"
        accreditationNumber="7486.01"
        bodyCode="a2la"
        bodyName=""
      />,
    )

    expect(container.querySelector('svg')).toBeNull()
    const mark = container.querySelector('[data-accreditation-mark="text"]')
    expect(mark?.textContent).toContain('A2LA')
    expect(mark?.textContent).toContain('7486.01')
    expect(mark?.textContent).toContain('ISO/IEC 17025')
    expect(mark?.textContent).not.toContain('ABNT')
    expect(mark?.textContent).not.toContain('CAL')
    expect(
      screen.getByText(/trazem este bloco, com o organismo e o número/),
    ).toBeTruthy()
  })

  it('another body: previews its free-text name', () => {
    const { container } = render(
      <AccreditationSealPreview
        status="inactive"
        accreditationNumber="OEA-17025/12"
        bodyCode="other"
        bodyName="Organismo Exemplo"
      />,
    )

    const mark = container.querySelector('[data-accreditation-mark="text"]')
    expect(mark?.textContent).toContain('Organismo Exemplo')
    expect(mark?.textContent).toContain('OEA-17025/12')
  })

  it('no body chosen yet: the hint asks for the body and the number', () => {
    render(
      <AccreditationSealPreview
        status="incomplete"
        accreditationNumber=""
        bodyCode=""
        bodyName=""
      />,
    )

    expect(
      screen.getByText(
        'Informe o organismo e o número de acreditação para concluir a ativação.',
      ),
    ).toBeTruthy()
  })
})
