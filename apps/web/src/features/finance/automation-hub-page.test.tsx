// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('nuqs', () => ({
  parseAsString: { withDefault: (value: string) => value },
  useQueryState: (_key: string, fallback: string) => [fallback, vi.fn()],
}))
vi.mock('@/features/settings/certificate-release-page', () => ({
  CertificateReleasePolicyPage: () => <p>página de liberação</p>,
}))
vi.mock('@/features/settings/automatic-send-page', () => ({
  AutomaticSendSettingsPage: () => <p>página de envio</p>,
}))

import { FinanceAutomationHubPage } from './automation-hub-page'

afterEach(cleanup)

describe('FinanceAutomationHubPage', () => {
  it('links the active tab and its panel both ways', () => {
    render(<FinanceAutomationHubPage />)

    const tab = screen.getByRole('tab', { name: 'Liberação ao cliente' })
    const panel = screen.getByRole('tabpanel')
    expect(tab.getAttribute('aria-controls')).toBe(panel.id)
    expect(panel.getAttribute('aria-labelledby')).toBe(tab.id)
    expect(screen.getByRole('tabpanel', { name: 'Liberação ao cliente' })).toBe(
      panel,
    )
    expect(panel.textContent).toContain('página de liberação')
  })
})
