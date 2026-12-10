// @vitest-environment jsdom

import { useRef } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const toastMocks = vi.hoisted(() => ({ error: vi.fn(), info: vi.fn() }))
vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toastMocks }))

import { CopyButton } from './copy-button'

function stubClipboard(writeText: (value: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText },
  })
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('CopyButton', () => {
  it('copies the value, announces "Copiado" politely and reverts after a moment', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    stubClipboard(writeText)
    render(
      <CopyButton value="abc" subject="o valor do registro TXT (h.exemplo)" />,
    )

    const button = screen.getByRole('button', {
      name: 'Copiar o valor do registro TXT (h.exemplo)',
    })
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')

    await act(async () => {
      fireEvent.click(button)
    })

    expect(writeText).toHaveBeenCalledWith('abc')
    // The live region carries the news; the focused button keeps its name.
    expect(status.getAttribute('aria-live')).toBe('polite')
    expect(status.textContent).toBe(
      'Copiado: o valor do registro TXT (h.exemplo)',
    )
    expect(button.getAttribute('aria-label')).toBe(
      'Copiar o valor do registro TXT (h.exemplo)',
    )

    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    expect(status.textContent).toBe('')
  })

  it('says so when the clipboard rejects, and does not claim it copied', async () => {
    stubClipboard(() => Promise.reject(new Error('denied')))
    render(<CopyButton value="abc" subject="o host" />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copiar o host' }))
    })

    expect(toastMocks.error).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('selects the visible value for Ctrl+C when there is no clipboard API', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    function Harness() {
      const ref = useRef<HTMLElement>(null)
      return (
        <>
          <code ref={ref}>https://x.test/cb</code>
          <CopyButton
            value="https://x.test/cb"
            subject="a URL"
            selectOnFailure={ref}
          />
        </>
      )
    }
    render(<Harness />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copiar a URL' }))
    })

    expect(window.getSelection()?.toString()).toBe('https://x.test/cb')
    expect(toastMocks.info).toHaveBeenCalledTimes(1)
    expect(toastMocks.error).not.toHaveBeenCalled()
  })

  it('shows the visible label and flips it to the done label', async () => {
    stubClipboard(vi.fn().mockResolvedValue(undefined))
    render(
      <CopyButton
        value="x"
        subject="o endereço"
        text={{ idle: 'Copiar', done: 'Copiada' }}
      />,
    )

    expect(screen.getByRole('button').textContent).toBe('Copiar')
    await act(async () => {
      fireEvent.click(screen.getByRole('button'))
    })
    expect(screen.getByRole('button').textContent).toBe('Copiada')
  })

  it('clears the feedback timer when it unmounts', async () => {
    stubClipboard(vi.fn().mockResolvedValue(undefined))
    const { unmount } = render(<CopyButton value="x" subject="o valor" />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copiar o valor' }))
    })
    expect(vi.getTimerCount()).toBe(1)

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
