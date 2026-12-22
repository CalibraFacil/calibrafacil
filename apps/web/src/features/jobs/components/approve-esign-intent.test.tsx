// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildJobDetail } from '@calibra-facil/contracts/fixtures'

const profile = vi.hoisted(() => ({ current: 'icp_brasil' }))

vi.mock('@/features/settings/lab-signing', () => ({
  useLabSigningProfile: () => profile.current,
}))
vi.mock('@/features/settings/lab-accreditation', () => ({
  useLabAccreditationBodyCode: () => null,
}))

import { ApproveJobDialog } from './job-action-dialogs'

afterEach(() => {
  cleanup()
  profile.current = 'icp_brasil'
})

function renderDialog() {
  render(
    <ApproveJobDialog
      job={buildJobDetail({ status: 'REVIEW' })}
      approveDialogOpen
      setApproveDialogOpen={() => {}}
      envJustification=""
      setEnvJustification={() => {}}
      scopeViolationBlocked={false}
      outsideScopeConfirmed={false}
      setOutsideScopeConfirmed={() => {}}
      doubtsConfirmed={false}
      setDoubtsConfirmed={() => {}}
      approveMutation={{ isPending: false, mutate: () => {} }}
      finalFocus={() => true}
    />,
  )
}

describe('ApproveJobDialog electronic signature intent', () => {
  it('tells an ESIGN lab that approving signs the certificate in their name', () => {
    profile.current = 'esign_simple'
    renderDialog()
    expect(screen.getByTestId('esign-intent').textContent).toMatch(
      /assina este certificado eletronicamente, em seu nome/,
    )
  })

  it('says nothing about it for any other profile', () => {
    renderDialog()
    expect(screen.queryByTestId('esign-intent')).toBeNull()
  })
})
