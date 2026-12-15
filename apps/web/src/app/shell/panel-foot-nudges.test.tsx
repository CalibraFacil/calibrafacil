// @vitest-environment jsdom

import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ActivationChecklistResponse } from '@calibra-facil/client-runtime'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ACTIVATION_STEPS } from '@/features/onboarding/steps'

const checklist = vi.hoisted(
  (): { current: ActivationChecklistResponse | undefined } => ({
    current: undefined,
  }),
)

vi.mock('@/features/settings/lab-signing', () => ({
  useLabSigningProfile: () => null,
}))
vi.mock('@/features/onboarding/queries', () => ({
  useActivationChecklist: () => ({ data: checklist.current }),
}))
vi.mock('@/features/onboarding/activation-checklist', () => ({
  ActivationChecklist: () => <div>Checklist completo</div>,
}))
vi.mock('@/features/passkeys/components/passkey-nudge-banner', () => ({
  PasskeyNudgeBanner: ({ variant }: { variant?: string }) => (
    <div>Passkey ({variant})</div>
  ),
}))
vi.mock('@/app/shell/nav-anchor', () => ({
  NavAnchor: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
}))

import { PanelFootNudges } from './panel-foot-nudges'

function fiveOfSix(): ActivationChecklistResponse {
  const steps = ACTIVATION_STEPS.map((step, index) => ({
    id: step.id,
    done: index < 5,
  }))
  return { steps, complete: false }
}

beforeEach(() => {
  checklist.current = fiveOfSix()
  window.localStorage.clear()
})
afterEach(cleanup)

describe('views panel foot', () => {
  it('shows the setup progress to owner/admin, compact, with the passkey nudge', () => {
    render(<PanelFootNudges organizationId="org-1" showSetup offline={false} />)
    const setup = screen.getByRole('region', {
      name: 'Configuração do laboratório',
    })
    expect(setup.textContent).toContain('Configuração 5/6')
    expect(screen.getByText('Passkey (foot)')).toBeTruthy()
  })

  it('keeps the setup progress from every other role', () => {
    render(
      <PanelFootNudges
        organizationId="org-1"
        showSetup={false}
        offline={false}
      />,
    )
    expect(screen.queryByText(/Configuração/)).toBeNull()
    expect(screen.getByText('Passkey (foot)')).toBeTruthy()
  })

  it('hides the setup strip for this laboratory once dismissed', () => {
    render(<PanelFootNudges organizationId="org-1" showSetup offline={false} />)
    fireEvent.click(
      screen.getByRole('button', { name: 'Ocultar configuração' }),
    )
    expect(screen.queryByText(/Configuração/)).toBeNull()
    expect(
      window.localStorage.getItem('calibra:onboarding-dismissed:org-1'),
    ).toBe('true')
  })

  it('shows nothing offline (both are cloud reads)', () => {
    const { container } = render(
      <PanelFootNudges organizationId="org-1" showSetup offline />,
    )
    expect(container.textContent).toBe('')
  })
})
