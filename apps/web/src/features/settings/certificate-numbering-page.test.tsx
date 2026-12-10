// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  canSave: { value: true },
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    certificateNumbering: {
      getProfile: mocks.get,
      updateProfile: mocks.update,
    },
  },
}))
vi.mock('@/components/permission-gate', () => ({
  useHasPermission: () => mocks.canSave.value,
}))

import { CertificateNumberingSettingsPage } from './certificate-numbering-page'

const PROFILE = {
  profile: {
    id: 1,
    name: 'Padrão',
    config: {
      labCode: 'CAL',
      projectCode: null,
      numberTemplate: '{labCode}-{yyyy}-{seq}',
      certificateNameTemplate: 'Certificado {number}',
      sequence: { resetScope: 'year', startAt: 1, increment: 1, padding: 4 },
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  example: { number: 'CAL-2026-0001', name: 'Certificado', sequenceKey: 'y' },
  supportedTokens: ['{labCode}', '{yyyy}', '{mon}', '{seq}', '{number}'],
}

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`)
  }
}

function renderPage() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CertificateNumberingSettingsPage />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  mocks.canSave.value = true
})

describe('CertificateNumberingSettingsPage', () => {
  it('labels the preview as an example, not as the next number', async () => {
    mocks.get.mockResolvedValue(PROFILE)
    renderPage()

    expect(await screen.findByText('Exemplo de número')).toBeTruthy()
    expect(screen.getByText('Sequência ilustrativa')).toBeTruthy()
    expect(screen.queryByText(/Próximo número/)).toBeNull()
  })

  it('refuses a format without {seq} inline and does not save it', async () => {
    mocks.get.mockResolvedValue(PROFILE)
    renderPage()

    const input = await screen.findByLabelText('Formato do número')
    fireEvent.change(input, { target: { value: '{labCode}-{yyyy}' } })
    expect(
      screen.getByText('O formato do número precisa conter {seq}.'),
    ).toBeTruthy()
    const form = input.closest('form')
    if (!form) throw new Error('no form')
    fireEvent.submit(form)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('keeps the form mounted and focused through a save, and freezes the fields meanwhile', async () => {
    mocks.get.mockResolvedValue(PROFILE)
    let finish: (value: unknown) => void = () => undefined
    mocks.update.mockImplementation(
      () => new Promise((resolve) => (finish = resolve)),
    )
    renderPage()

    const name = await screen.findByLabelText('Nome do perfil')
    fireEvent.change(name, { target: { value: 'Principal' } })
    const save = screen.getByRole('button', { name: 'Salvar perfil' })
    save.focus()
    fireEvent.click(save)

    await waitFor(() => expect(mocks.update).toHaveBeenCalled())
    expect(name.hasAttribute('readonly')).toBe(true)

    const saved = {
      ...PROFILE.profile,
      name: 'Principal',
      updatedAt: '2026-02-02T00:00:00.000Z',
    }
    // What the refetch after the save reads back.
    mocks.get.mockResolvedValue({ ...PROFILE, profile: saved })
    finish({ message: 'ok', profile: saved })
    await waitFor(() => expect(name.hasAttribute('readonly')).toBe(false))
    // The same input, not a remounted one, and nothing left unsaved.
    expect(screen.getByLabelText('Nome do perfil')).toBe(name)
    expect(name).toHaveProperty('value', 'Principal')
    expect(screen.queryByText('Alterações não salvas')).toBeNull()
    expect(document.activeElement).toBe(save)
  })

  it('says that "Iniciar em" only applies to a new sequence', async () => {
    mocks.get.mockResolvedValue(PROFILE)
    renderPage()

    expect(
      await screen.findByText(/Só vale quando uma sequência nova é criada/),
    ).toBeTruthy()
  })

  it('shows a retry, not an endless skeleton, when the profile cannot be loaded', async () => {
    mocks.get.mockRejectedValue(new HttpError(500))
    renderPage()

    expect(
      await screen.findByText(
        'Não foi possível carregar o perfil de numeração',
      ),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    ).toBeTruthy()
    expect(screen.queryByLabelText('Nome do perfil')).toBeNull()
  })

  it('says the profile is not visible to the role on a 403', async () => {
    mocks.get.mockRejectedValue(new HttpError(403))
    renderPage()

    expect(await screen.findByText('Sem acesso')).toBeTruthy()
    expect(
      screen.queryByRole('button', { name: 'Tentar novamente' }),
    ).toBeNull()
  })
})
