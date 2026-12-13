// @vitest-environment jsdom

import type React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignInPage } from './sign-in-page'

const mocks = vi.hoisted(() => ({
  instanceProvider: vi.fn(),
  start: vi.fn(),
  assign: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
}))

vi.mock('@calibra-facil/auth/client', () => ({
  labAuthClient: { emailOtp: {} },
  signIn: {},
}))

// WebGL: not what this page test is about.
vi.mock('@/features/auth/components/auth-shader-panel', () => ({
  AuthShaderPanel: () => null,
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    sso: { instanceProvider: mocks.instanceProvider, start: mocks.start },
  },
}))

function renderSignInPage(redirect?: string, ssoError?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <SignInPage redirect={redirect} ssoError={ssoError} />
    </QueryClientProvider>,
  )
}

function installMatchMedia() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }),
  })
}

describe('SignInPage SSO', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    installMatchMedia()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: mocks.assign },
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('offers the instance identity provider as one button that starts SSO with no slug or e-mail', async () => {
    mocks.instanceProvider.mockResolvedValue({
      provider: { name: 'Microsoft' },
    })
    mocks.start.mockResolvedValue({
      url: 'https://login.microsoftonline.com/tenant/authorize?state=s',
      redirect: true,
    })
    renderSignInPage('/dashboard/jobs')

    fireEvent.click(
      await screen.findByRole('button', { name: 'Entrar com Microsoft' }),
    )

    await waitFor(() => {
      expect(mocks.assign).toHaveBeenCalledWith(
        'https://login.microsoftonline.com/tenant/authorize?state=s',
      )
    })
    expect(mocks.start).toHaveBeenCalledWith({
      body: { redirectPath: '/dashboard/jobs' },
    })
    // The slug form is not offered next to it.
    expect(
      screen.queryByRole('button', { name: 'Entrar com SSO corporativo' }),
    ).toBeNull()
  })

  it('says so when the one-button sign-in cannot start', async () => {
    mocks.instanceProvider.mockResolvedValue({
      provider: { name: 'Microsoft' },
    })
    mocks.start.mockRejectedValue(new Error('network'))
    renderSignInPage()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Entrar com Microsoft' }),
    )

    expect(
      await screen.findAllByText('Falha ao iniciar login via SSO'),
    ).not.toHaveLength(0)
    expect(mocks.assign).not.toHaveBeenCalled()
  })

  it('keeps the slug form when the instance names no provider', async () => {
    mocks.instanceProvider.mockResolvedValue({ provider: null })
    renderSignInPage()

    expect(
      await screen.findByRole('button', { name: 'Entrar com SSO corporativo' }),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Entrar com Microsoft/ })).toBe(
      null,
    )
  })

  it('falls back to the slug form when the provider cannot be loaded', async () => {
    mocks.instanceProvider.mockRejectedValue(new Error('offline'))
    renderSignInPage()

    expect(
      await screen.findByRole('button', { name: 'Entrar com SSO corporativo' }),
    ).toBeTruthy()
  })

  it.each([
    ['access_denied', 'O provedor de identidade recusou o acesso'],
    ['state_mismatch', 'O login por SSO expirou'],
    ['signup disabled', 'Não há conta no laboratório para este e-mail'],
    ['account not linked', 'Sua conta não pôde ser ligada a este provedor'],
    [
      'invalid_provider',
      'O provedor de identidade não está configurado corretamente',
    ],
    ['constructor', 'Não foi possível entrar com SSO'],
  ])('says why the SSO sign-in failed (%s)', async (code, reason) => {
    mocks.instanceProvider.mockResolvedValue({ provider: null })
    renderSignInPage('/dashboard/jobs', code)

    expect(await screen.findByText(reason)).toBeTruthy()
  })
})
