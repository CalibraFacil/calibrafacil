// @vitest-environment jsdom

import type React from 'react'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SignInForm, startDesktopInitialSync } from './sign-in-form'

const authMocks = vi.hoisted(() => ({
  signInEmail: vi.fn(),
  signInMagicLink: vi.fn(),
  signInPasskey: vi.fn(),
  sendVerificationOtp: vi.fn(),
  signInEmailOtp: vi.fn(),
  clearDesktopSignedOut: vi.fn(),
  navigate: vi.fn(),
  ssoStart: vi.fn(),
  locationAssign: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => authMocks.navigate,
}))

vi.mock('@calibra-facil/auth/client', () => ({
  signIn: {
    email: authMocks.signInEmail,
    magicLink: authMocks.signInMagicLink,
  },
  labAuthClient: {
    signIn: {
      passkey: authMocks.signInPasskey,
      emailOtp: authMocks.signInEmailOtp,
    },
    emailOtp: {
      sendVerificationOtp: authMocks.sendVerificationOtp,
    },
  },
}))

vi.mock('@/runtime/desktop-auth', () => ({
  clearDesktopSignedOut: authMocks.clearDesktopSignedOut,
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    sso: {
      start: authMocks.ssoStart,
    },
  },
}))

describe('startDesktopInitialSync', () => {
  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
    vi.restoreAllMocks()
    Reflect.deleteProperty(window, 'calibraBridge')
  })

  it('starts desktop sync through the bridge after lab sign-in', () => {
    const startSync = vi.fn(async () => undefined)
    installBridge({ startSync })

    startDesktopInitialSync()

    expect(startSync).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the desktop bridge is unavailable', () => {
    expect(() => startDesktopInitialSync()).not.toThrow()
  })

  it('does not surface sync startup failures to the sign-in flow', async () => {
    const startSync = vi.fn(async () => {
      throw new Error('sync failed')
    })
    installBridge({ startSync })

    startDesktopInitialSync()
    await Promise.resolve()

    expect(startSync).toHaveBeenCalledTimes(1)
  })
})

describe('SignInForm workflow', () => {
  beforeEach(() => {
    // Fake timers (advancing with the real clock so async queries still resolve)
    // so input-otp's password-manager-badge setTimeout can be flushed on
    // teardown instead of firing after jsdom is gone (ReferenceError: window).
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.clearAllMocks()
    installResizeObserver()
    // Sign-in flows that leave the app navigate with location.assign.
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: authMocks.locationAssign },
    })
  })

  afterEach(() => {
    cleanup()
    // Flush input-otp's pending timer while jsdom is still alive, then restore.
    vi.runOnlyPendingTimers()
    vi.useRealTimers()
    vi.clearAllMocks()
    Reflect.deleteProperty(globalThis, 'ResizeObserver')
    Reflect.deleteProperty(window, 'calibraBridge')
  })

  it('signs lab users in with passkey, clears desktop signed-out state, starts sync, and navigates to the redirect', async () => {
    const startSync = vi.fn(async () => undefined)
    installBridge({ startSync })
    authMocks.signInPasskey.mockResolvedValue({ error: null })

    render(<SignInForm redirect="/dashboard/jobs" />)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tecnico@lab.test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Entrar com passkey' }))

    await waitFor(() => {
      expect(authMocks.signInPasskey).toHaveBeenCalledTimes(1)
    })
    expect(authMocks.clearDesktopSignedOut).toHaveBeenCalledTimes(1)
    expect(startSync).toHaveBeenCalledTimes(1)
    expect(authMocks.navigate).toHaveBeenCalledWith({
      to: '/dashboard/jobs',
    })
  })

  it('shows lab sign-in errors without clearing desktop signed-out state or navigating', async () => {
    authMocks.signInPasskey.mockResolvedValue({
      error: { message: 'AUTHENTICATION_FAILED' },
    })

    render(<SignInForm redirect="/dashboard/jobs" />)

    fireEvent.click(screen.getByRole('button', { name: 'Entrar com passkey' }))

    expect(
      await screen.findByText('Não foi possível autenticar com a passkey.'),
    ).toBeTruthy()
    expect(authMocks.clearDesktopSignedOut).not.toHaveBeenCalled()
    expect(authMocks.navigate).not.toHaveBeenCalled()
  })

  it('keeps lab sign-in passwordless and hides password recovery', () => {
    render(<SignInForm />)

    expect(screen.queryByLabelText('Senha')).toBeNull()
    expect(screen.queryByText('Esqueceu sua senha?')).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Entrar com passkey' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Receber link de acesso' }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Receber código' })).toBeTruthy()
  })

  it('requests restricted lab magic links with neutral UI copy', async () => {
    authMocks.signInMagicLink.mockResolvedValue({ error: null })

    render(<SignInForm redirect="/dashboard/jobs" />)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tecnico@lab.test' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Receber link de acesso' }),
    )

    await waitFor(() => {
      expect(authMocks.signInMagicLink).toHaveBeenCalledWith({
        email: 'tecnico@lab.test',
        callbackURL: `${window.location.origin}/dashboard/jobs`,
        errorCallbackURL: `${window.location.origin}/sign-in`,
      })
    })
    expect(
      await screen.findByText(
        'Se o email tiver acesso ao laboratório, enviaremos o link em instantes.',
      ),
    ).toBeTruthy()
  })

  it('holds the access-link button on the same cooldown as the code after a request', async () => {
    authMocks.signInMagicLink.mockResolvedValue({ error: null })

    render(<SignInForm redirect="/dashboard/jobs" />)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tecnico@lab.test' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Receber link de acesso' }),
    )

    const resend = await screen.findByRole('button', {
      name: /Reenviar link em \d+s/,
    })
    expect(resend.hasAttribute('disabled')).toBe(true)
    fireEvent.click(resend)
    expect(authMocks.signInMagicLink).toHaveBeenCalledTimes(1)
  })

  it('validates the email on the field for the link path, like the code path', async () => {
    render(<SignInForm redirect="/dashboard/jobs" />)

    const input = screen.getByLabelText('Email')
    fireEvent.click(
      screen.getByRole('button', { name: 'Receber link de acesso' }),
    )

    const required = await screen.findByRole('alert')
    expect(required.textContent).toBe(
      'Informe seu email para receber o acesso.',
    )
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe(required.id)
    expect(document.activeElement).toBe(input)

    fireEvent.change(input, { target: { value: 'tecnico' } })
    expect(input.getAttribute('aria-invalid')).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'Receber link de acesso' }),
    )
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Informe um email válido, como voce@laboratorio.com.br.',
    )
    expect(authMocks.signInMagicLink).not.toHaveBeenCalled()

    // The code path (Enter in the field) gives the same message.
    fireEvent.submit(input)
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Informe um email válido, como voce@laboratorio.com.br.',
    )
    expect(authMocks.sendVerificationOtp).not.toHaveBeenCalled()
  })

  it('requests a code and signs in as soon as the last digit lands', async () => {
    authMocks.sendVerificationOtp.mockResolvedValue({ error: null })
    authMocks.signInEmailOtp.mockResolvedValue({ error: null })

    render(<SignInForm redirect="/dashboard/jobs" />)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tecnico@lab.test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Receber código' }))

    await waitFor(() => {
      expect(authMocks.sendVerificationOtp).toHaveBeenCalledWith({
        email: 'tecnico@lab.test',
        type: 'sign-in',
      })
    })

    // No explicit submit click: filling the sixth slot verifies on its own.
    fireEvent.change(await screen.findByLabelText('Código recebido'), {
      target: { value: '123456' },
    })

    await waitFor(() => {
      expect(authMocks.signInEmailOtp).toHaveBeenCalledWith({
        email: 'tecnico@lab.test',
        otp: '123456',
      })
    })
    await waitFor(() => {
      expect(authMocks.navigate).toHaveBeenCalledWith({
        to: '/dashboard/jobs',
      })
    })
  })

  it('keeps the fallback submit disabled until the code is complete', async () => {
    authMocks.sendVerificationOtp.mockResolvedValue({ error: null })
    authMocks.signInEmailOtp.mockResolvedValue({ error: null })

    render(<SignInForm redirect="/dashboard/jobs" />)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tecnico@lab.test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Receber código' }))

    const field = await screen.findByLabelText('Código recebido')
    fireEvent.change(field, { target: { value: '12345' } })

    expect(
      screen
        .getByRole('button', { name: 'Entrar com código' })
        .hasAttribute('disabled'),
    ).toBe(true)
    expect(authMocks.signInEmailOtp).not.toHaveBeenCalled()
  })

  it('clears a rejected code and surfaces the error so the user can retype', async () => {
    authMocks.sendVerificationOtp.mockResolvedValue({ error: null })
    authMocks.signInEmailOtp.mockResolvedValue({
      error: { message: 'INVALID_OTP' },
    })

    render(<SignInForm redirect="/dashboard/jobs" />)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tecnico@lab.test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Receber código' }))

    const field = await screen.findByLabelText('Código recebido')
    fireEvent.change(field, { target: { value: '000000' } })

    await waitFor(() => {
      expect(authMocks.signInEmailOtp).toHaveBeenCalled()
    })

    // The wrong digits are dropped rather than left for the user to hunt through.
    await waitFor(() => {
      expect(screen.getByLabelText('Código recebido')).toHaveProperty(
        'value',
        '',
      )
    })
    expect(
      screen.getByText('Código inválido. Confira o email e tente novamente.'),
    ).toBeTruthy()
    expect(authMocks.navigate).not.toHaveBeenCalled()

    // A fresh six digits re-arms auto-submit.
    authMocks.signInEmailOtp.mockResolvedValue({ error: null })
    fireEvent.change(screen.getByLabelText('Código recebido'), {
      target: { value: '654321' },
    })

    await waitFor(() => {
      expect(authMocks.signInEmailOtp).toHaveBeenLastCalledWith({
        email: 'tecnico@lab.test',
        otp: '654321',
      })
    })
  })

  it('holds the resend control on a cooldown and lets the user go back to the method list', async () => {
    authMocks.sendVerificationOtp.mockResolvedValue({ error: null })

    render(<SignInForm redirect="/dashboard/jobs" />)

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'tecnico@lab.test' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Receber código' }))

    const resend = await screen.findByRole('button', {
      name: /Reenviar em \d+s/,
    })
    expect(resend.hasAttribute('disabled')).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Usar outro email' }))

    // Back on the method list with the typed email still in place.
    const emailInput = await screen.findByLabelText('Email')
    expect(emailInput).toHaveProperty('value', 'tecnico@lab.test')
    expect(screen.queryByLabelText('Código recebido')).toBeNull()
  })

  it('offers the SSO scene switch instead of inline SSO fields in lab mode', () => {
    const onSwitchToSso = vi.fn()

    render(<SignInForm onSwitchToSso={onSwitchToSso} />)

    expect(screen.queryByLabelText('Slug da organização')).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'Entrar com SSO corporativo' }),
    )

    expect(onSwitchToSso).toHaveBeenCalledTimes(1)
  })
})

function installBridge(bridge: { startSync: () => Promise<unknown> }) {
  Object.defineProperty(window, 'calibraBridge', {
    configurable: true,
    value: bridge,
  })
}

function installResizeObserver() {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  Object.defineProperty(globalThis, 'ResizeObserver', {
    configurable: true,
    value: ResizeObserverStub,
  })
}

function installConditionalMediation(available: boolean) {
  const isConditionalMediationAvailable = vi.fn(async () => available)
  Object.defineProperty(window, 'PublicKeyCredential', {
    configurable: true,
    value: { isConditionalMediationAvailable },
  })
  return isConditionalMediationAvailable
}

describe('SignInForm passkey conditional-UI autofill', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    vi.clearAllMocks()
    installResizeObserver()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, assign: authMocks.locationAssign },
    })
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    })
  })

  afterEach(() => {
    cleanup()
    vi.runOnlyPendingTimers()
    vi.useRealTimers()
    vi.clearAllMocks()
    Reflect.deleteProperty(globalThis, 'ResizeObserver')
    Reflect.deleteProperty(window, 'calibraBridge')
    Reflect.deleteProperty(window, 'PublicKeyCredential')
    Reflect.deleteProperty(window, 'isSecureContext')
  })

  it('arms a conditional passkey request on mount and completes sign-in on success', async () => {
    const startSync = vi.fn(async () => undefined)
    installBridge({ startSync })
    installConditionalMediation(true)
    authMocks.signInPasskey.mockResolvedValue({ error: null })

    render(<SignInForm />)

    await waitFor(() => {
      expect(authMocks.signInPasskey).toHaveBeenCalledWith({ autoFill: true })
    })
    await waitFor(() => {
      expect(authMocks.navigate).toHaveBeenCalledWith({ to: '/dashboard' })
    })
    expect(authMocks.clearDesktopSignedOut).toHaveBeenCalledTimes(1)
    expect(startSync).toHaveBeenCalledTimes(1)
  })

  it('does not arm a passkey request when conditional mediation is unavailable', async () => {
    const isConditionalMediationAvailable = installConditionalMediation(false)

    render(<SignInForm />)

    await waitFor(() => {
      expect(isConditionalMediationAvailable).toHaveBeenCalled()
    })
    expect(authMocks.signInPasskey).not.toHaveBeenCalled()
  })
})
