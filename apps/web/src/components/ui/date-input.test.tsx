// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Field } from '@calibra-facil/ui/field'

import { DateInput } from './date-input'

afterEach(cleanup)

describe('DateInput', () => {
  it('takes its name from the field label instead of a generic one', () => {
    render(
      <>
        <Field label="Início da validade">
          <DateInput />
        </Field>
        <Field label="Fim da validade">
          <DateInput />
        </Field>
      </>,
    )

    for (const label of ['Início da validade', 'Fim da validade']) {
      const input = screen.getByLabelText<HTMLInputElement>(label)
      expect(input.type).toBe('date')
      expect(input.hasAttribute('aria-label')).toBe(false)
      expect(input.labels?.[0]?.textContent).toBe(label)
    }
  })
})
