// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildJobDetail } from '@calibra-facil/contracts/fixtures'

vi.mock('@/features/settings/lab-signing', () => ({
  useLabSigningProfile: () => 'icp_brasil',
}))
vi.mock('@/features/settings/lab-accreditation', () => ({
  useLabAccreditationBodyCode: () => null,
}))

import { ApproveJobDialog } from './job-action-dialogs'

afterEach(() => {
  cleanup()
})

function renderDialog(doubtsConfirmed: boolean) {
  render(
    <ApproveJobDialog
      job={{
        ...buildJobDetail({ status: 'REVIEW' }),
        unexaminedFirstOrderDoubts: ['DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION'],
      }}
      approveDialogOpen
      setApproveDialogOpen={() => {}}
      envJustification=""
      setEnvJustification={() => {}}
      scopeViolationBlocked={false}
      outsideScopeConfirmed={false}
      setOutsideScopeConfirmed={() => {}}
      doubtsConfirmed={doubtsConfirmed}
      setDoubtsConfirmed={() => {}}
      approveMutation={{ isPending: false, mutate: () => {} }}
      finalFocus={() => true}
    />,
  )
}

describe('ApproveJobDialog with a doubt the method validation never examined', () => {
  it('names the doubt and keeps approval closed until the approver confirms it', () => {
    renderDialog(false)
    expect(
      screen.getByText(/uma contribuição não normal .* domina a incerteza/),
    ).toBeTruthy()
    const approve = screen.getByRole('button', { name: 'Aprovar e assinar' })
    expect(approve.hasAttribute('disabled')).toBe(true)
    cleanup()
    renderDialog(true)
    expect(
      screen
        .getByRole('button', { name: 'Aprovar e assinar' })
        .hasAttribute('disabled'),
    ).toBe(false)
  })
})
