import { describe, expect, it, vi } from 'vitest'

import {
  createOrganizationIdentityDraft,
  createOrganizationIsoDraft,
} from './organization-model'
import {
  describeOrganizationSaveFailure,
  saveOrganizationChanges,
} from './organization-save'

const identity = createOrganizationIdentityDraft({
  name: '  Laboratório Novo  ',
  slug: 'lab-novo',
})
const iso = createOrganizationIsoDraft({
  cnpj: '11.222.333/0001-81',
  email: 'contato@lab.test',
})

describe('saveOrganizationChanges', () => {
  it('sends only the blocks that changed', async () => {
    const updateIdentity = vi.fn().mockResolvedValue(undefined)
    const updateProfile = vi.fn().mockResolvedValue(undefined)

    const onlyProfile = await saveOrganizationChanges({
      identity: null,
      iso,
      updateIdentity,
      updateProfile,
    })
    expect(onlyProfile).toEqual({ status: 'saved', saved: ['iso'] })
    expect(updateIdentity).not.toHaveBeenCalled()
    expect(updateProfile).toHaveBeenCalledTimes(1)

    updateProfile.mockClear()
    const onlyIdentity = await saveOrganizationChanges({
      identity,
      iso: null,
      updateIdentity,
      updateProfile,
    })
    expect(onlyIdentity).toEqual({ status: 'saved', saved: ['identity'] })
    expect(updateProfile).not.toHaveBeenCalled()
    // The payload is the trimmed one the identity route takes.
    expect(updateIdentity).toHaveBeenCalledWith({
      name: 'Laboratório Novo',
      slug: 'lab-novo',
    })
  })

  it('writes the identity before the laboratory profile', async () => {
    const calls: string[] = []
    const outcome = await saveOrganizationChanges({
      identity,
      iso,
      updateIdentity: async () => {
        calls.push('identity')
      },
      updateProfile: async () => {
        calls.push('profile')
      },
    })

    expect(calls).toEqual(['identity', 'profile'])
    expect(outcome).toEqual({ status: 'saved', saved: ['identity', 'iso'] })
  })

  it('does not send the profile when the identity is refused', async () => {
    const updateProfile = vi.fn().mockResolvedValue(undefined)

    const outcome = await saveOrganizationChanges({
      identity,
      iso,
      updateIdentity: () => Promise.reject(new Error('Slug já em uso')),
      updateProfile,
    })

    expect(outcome).toEqual({
      status: 'failed',
      failed: 'identity',
      saved: [],
      message: 'Slug já em uso',
    })
    expect(updateProfile).not.toHaveBeenCalled()
    expect(describeOrganizationSaveFailure(outcome)).toBe('Slug já em uso')
  })

  it('reports a partial save: identity saved, profile refused', async () => {
    const outcome = await saveOrganizationChanges({
      identity,
      iso,
      updateIdentity: async () => undefined,
      updateProfile: () => Promise.reject(new Error('CNPJ inválido')),
    })

    expect(outcome).toEqual({
      status: 'failed',
      failed: 'iso',
      saved: ['identity'],
      message: 'CNPJ inválido',
    })
    const text = describeOrganizationSaveFailure(outcome)
    expect(text).toContain('nome e o slug foram salvos')
    expect(text).toContain('dados do laboratório não')
    expect(text).toContain('CNPJ inválido')
  })

  it('does not claim a partial save when only the profile was sent', async () => {
    const outcome = await saveOrganizationChanges({
      identity: null,
      iso,
      updateIdentity: vi.fn(),
      updateProfile: () => Promise.reject(new Error('Falha de rede')),
    })

    expect(outcome).toMatchObject({ status: 'failed', saved: [] })
    expect(describeOrganizationSaveFailure(outcome)).toBe('Falha de rede')
  })

  it('falls back to a generic message for a non-Error rejection', async () => {
    const outcome = await saveOrganizationChanges({
      identity: null,
      iso,
      updateIdentity: vi.fn(),
      updateProfile: () => Promise.reject('boom'),
    })

    expect(outcome).toMatchObject({
      status: 'failed',
      message: 'Falha ao atualizar organização',
    })
  })
})
