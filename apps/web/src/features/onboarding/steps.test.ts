import { describe, expect, it } from 'vitest'
import type { ActivationChecklistResponse } from '@calibra-facil/client-runtime'

import { ACTIVATION_STEPS, buildActivationChecklistView } from './steps'
import { validateOnboardingSearch } from './search'

function checklist(
  done: Partial<Record<string, boolean>> = {},
): ActivationChecklistResponse {
  const steps = ACTIVATION_STEPS.map((step) => ({
    id: step.id,
    done: done[step.id] === true,
  }))

  return { steps, complete: steps.every((step) => step.done) }
}

describe('buildActivationChecklistView', () => {
  it('counts what is done out of every step', () => {
    const view = buildActivationChecklistView(
      checklist({ organizationProfile: true, customer: true }),
    )

    expect(view.completedCount).toBe(2)
    expect(view.totalCount).toBe(6)
    expect(view.complete).toBe(false)
  })

  it('locks the first calibration until its prerequisites are done', () => {
    const view = buildActivationChecklistView(checklist())
    const issue = view.steps.find((step) => step.id === 'firstCertificate')

    expect(issue?.locked).toBe(true)
    expect(issue?.blockedBy).toHaveLength(3)
  })

  it('names the steps still standing in the way', () => {
    const view = buildActivationChecklistView(
      checklist({ methodPublished: true, referenceStandard: true }),
    )
    const issue = view.steps.find((step) => step.id === 'firstCertificate')

    expect(issue?.blockedBy).toEqual(['Enviar o certificado ICP-Brasil A1'])
  })

  it('unlocks the first calibration once the three are in place', () => {
    const view = buildActivationChecklistView(
      checklist({
        methodPublished: true,
        referenceStandard: true,
        signingCertificate: true,
      }),
    )

    expect(
      view.steps.find((step) => step.id === 'firstCertificate')?.locked,
    ).toBe(false)
  })

  it('leaves every other step unlocked, since they do not depend on each other', () => {
    const view = buildActivationChecklistView(checklist())

    expect(
      view.steps
        .filter((step) => step.id !== 'firstCertificate')
        .every((step) => !step.locked),
    ).toBe(true)
  })

  it('puts what is still open first, reachable steps ahead of blocked ones', () => {
    const view = buildActivationChecklistView(
      checklist({ organizationProfile: true, customer: true }),
    )

    expect(view.remaining.map((step) => step.id)).toEqual([
      'methodPublished',
      'referenceStandard',
      'signingCertificate',
      'firstCertificate',
    ])
    expect(view.remaining.at(-1)?.locked).toBe(true)
  })

  it('keeps the finished steps in their own group, in the canonical order', () => {
    const view = buildActivationChecklistView(
      checklist({ customer: true, organizationProfile: true }),
    )

    expect(view.completed.map((step) => step.id)).toEqual([
      'organizationProfile',
      'customer',
    ])
    expect(view.completed).toHaveLength(view.completedCount)
  })

  it('accounts for every step exactly once across the two groups', () => {
    const view = buildActivationChecklistView(
      checklist({ methodPublished: true }),
    )

    const grouped = [...view.remaining, ...view.completed].map(
      (step) => step.id,
    )

    expect(grouped).toHaveLength(view.steps.length)
    expect(new Set(grouped)).toEqual(new Set(view.steps.map((step) => step.id)))
  })

  it('carries the step into the destination as a search param', () => {
    const view = buildActivationChecklistView(checklist())
    const standards = view.steps.find((step) => step.id === 'referenceStandard')

    expect(standards?.href).toBe(
      '/dashboard/standards?onboarding=referenceStandard',
    )
  })

  it('reports completion once the laboratory has issued a certificate', () => {
    const view = buildActivationChecklistView(
      checklist({
        organizationProfile: true,
        methodPublished: true,
        referenceStandard: true,
        signingCertificate: true,
        customer: true,
        firstCertificate: true,
      }),
    )

    expect(view.complete).toBe(true)
    expect(view.completedCount).toBe(6)
  })
})

describe('onboarding search', () => {
  it('keeps a recognised step', () => {
    expect(
      validateOnboardingSearch({ onboarding: 'referenceStandard' }),
    ).toEqual({ onboarding: 'referenceStandard' })
  })

  it('drops an unrecognised step rather than rejecting the page', () => {
    expect(validateOnboardingSearch({ onboarding: 'nope' })).toEqual({})
  })

  it('passes every other search param through untouched', () => {
    expect(
      validateOnboardingSearch({ status: 'IN_PROGRESS', page: 2 }),
    ).toEqual({ status: 'IN_PROGRESS', page: 2 })
  })
})

function stepOf(
  view: ReturnType<typeof buildActivationChecklistView>,
  id: string,
) {
  return view.steps.find((step) => step.id === id)
}

describe('checklist wording by country', () => {
  it('keeps the Brazilian wording for a Brazilian laboratory', () => {
    const view = buildActivationChecklistView(checklist())
    expect(stepOf(view, 'signingCertificate')?.label).toBe(
      'Enviar o certificado ICP-Brasil A1',
    )
    expect(stepOf(view, 'customer')?.help).toBe(
      'O CNPJ preenche razão social, endereço e contato.',
    )
  })

  it('asks for a signing certificate and names no CNPJ elsewhere', () => {
    const view = buildActivationChecklistView(checklist(), {
      brazilianLab: false,
      icpBrasil: false,
    })
    expect(stepOf(view, 'signingCertificate')?.label).toBe(
      'Adicionar um certificado de assinatura',
    )
    expect(stepOf(view, 'organizationProfile')?.help).not.toContain('CNPJ')
    expect(stepOf(view, 'customer')?.help).not.toContain('CNPJ')
    expect(stepOf(view, 'firstCertificate')?.blockedBy).toContain(
      'Adicionar um certificado de assinatura',
    )
  })
})
