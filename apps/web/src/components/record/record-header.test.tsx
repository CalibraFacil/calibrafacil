// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { NoBreakCodes } from './code-text'
import { RecordHeader } from './record-header'

afterEach(cleanup)

function header(props: Partial<Parameters<typeof RecordHeader>[0]> = {}) {
  return render(
    <RecordHeader
      label="Dados da não conformidade"
      back={{ label: 'Não conformidades', render: <a href="/nc" /> }}
      title="Desvio no peso"
      code="NC-2026-0004"
      status={<span data-slot="badge">Sem disposição</span>}
      identity={[
        { key: 'a', node: 'Cooperativa Planalto Sereno' },
        { key: 'b', node: 'série LCETUMVK7' },
      ]}
      actions={[]}
      actionsLabel="Ações da NC"
      {...props}
    />,
  )
}

describe('RecordHeader on a phone', () => {
  it('moves the way back into the title row as a labelled chevron; the text link is for wider screens', () => {
    header()
    const links = Array.from(document.querySelectorAll('a'))
    const text = links.find((link) => link.textContent === 'Não conformidades')
    expect(text?.className).toContain('max-sm:hidden')
    const compact = screen.getByLabelText('Voltar para Não conformidades')
    expect(compact.className).toContain('sm:hidden')
    // Same destination, inside the title's own section (no extra row).
    expect(compact.getAttribute('href')).toBe('/nc')
    expect(compact.closest('[data-slot="record-header"]')).not.toBeNull()
  })

  it('keeps the code as one token and the identity as one inline line', () => {
    header()
    const code = document.querySelector('[data-slot="record-header-code"]')
    expect(code?.className).toContain('whitespace-nowrap')
    const identity = document.querySelector(
      '[data-slot="record-header-identity"]',
    )
    expect(identity?.className).toContain('max-sm:truncate')
    expect(identity?.textContent).toBe(
      'Cooperativa Planalto Sereno·série LCETUMVK7',
    )
  })

  it('sets a record code inside the title unbreakable, and the whole text in the tooltip', () => {
    header({
      title: 'CAPA originada da NC-2026-0004',
      titleFull: 'CAPA originada da NC-2026-0004 e de outras',
    })
    const title = document.querySelector('[data-slot="record-header-title"]')
    expect(title?.getAttribute('title')).toBe(
      'CAPA originada da NC-2026-0004 e de outras',
    )
    expect(title?.className).toContain('line-clamp-2')
    expect(title?.querySelector('span.whitespace-nowrap')?.textContent).toBe(
      'NC-2026-0004',
    )
  })
})

describe('NoBreakCodes', () => {
  it('wraps only the codes, leaving other text and non-strings alone', () => {
    const { container } = render(
      <p>
        <NoBreakCodes>
          Certificado CAL-2026-0113 do CPS-BAL-002 (rev. 3)
        </NoBreakCodes>
      </p>,
    )
    expect(
      Array.from(container.querySelectorAll('span.whitespace-nowrap')).map(
        (node) => node.textContent,
      ),
    ).toEqual(['CAL-2026-0113', 'CPS-BAL-002'])
    expect(container.textContent).toBe(
      'Certificado CAL-2026-0113 do CPS-BAL-002 (rev. 3)',
    )
    cleanup()
    const plain = render(
      <p>
        <NoBreakCodes>Sem códigos aqui</NoBreakCodes>
      </p>,
    )
    expect(plain.container.querySelector('span')).toBeNull()
  })
})
