import { t } from '@lingui/core/macro'

import type { PermissionCheck } from '@calibra-facil/auth/access'
import { formatLocale } from '@calibra-facil/shared/format'

import { searchTypeSingular, type SearchHit } from './types'

/**
 * What the ⌘↵ action panel of a search result offers. Every effect is a
 * navigation or a copy: the palette never runs a regulated command (approve,
 * release, sign, return). The "next step" only takes the user to the record
 * where that step lives, with its own confirmation, and is listed disabled,
 * with the reason, when this role cannot take it.
 */
export type ResultEffect =
  | { kind: 'navigate'; href: string }
  | { kind: 'new-tab'; href: string }
  | { kind: 'copy'; text: string; what: string }

export type ResultActionSpec = {
  id: 'open' | 'peek' | 'new-tab' | 'copy' | 'next-step'
  label: string
  effect: ResultEffect
  disabledReason?: string
}

type NextStep = {
  label: string
  /** Where it lives, when not the record's own page. */
  href?: string
  needs?: PermissionCheck
  /** Said when the role lacks `needs`. */
  unless?: string
}

/** The legal next move of a record, by type and raw status: where to go. */
function nextStep(hit: SearchHit): NextStep | null {
  const status = hit.status
  if (status === null) return null
  switch (hit.type) {
    case 'job':
      switch (status) {
        case 'DRAFT':
          return {
            label: t`Abrir para iniciar a execução`,
            needs: { calibration: ['execute'] },
            unless: t`Exige perfil que executa calibrações`,
          }
        case 'IN_PROGRESS':
          return {
            label: t`Continuar a execução`,
            href: `${hit.href}/execute`,
            needs: { calibration: ['execute'] },
            unless: t`Exige perfil que executa calibrações`,
          }
        case 'REVIEW':
          return {
            label: t`Abrir para revisão`,
            needs: { calibration: ['approve'] },
            unless: t`Exige perfil de aprovador`,
          }
        case 'REJECTED':
          return {
            label: t`Abrir para corrigir e reenviar`,
            needs: { calibration: ['execute'] },
            unless: t`Exige perfil que executa calibrações`,
          }
        case 'RENDER_FAILED':
          return {
            label: t`Abrir para tentar a emissão de novo`,
            needs: { calibration: ['approve'] },
            unless: t`Exige perfil de aprovador`,
          }
        default:
          return null
      }
    case 'request':
      return status === 'PENDING' || status === 'UNDER_REVIEW'
        ? {
            label: t`Abrir para triagem`,
            needs: { request: ['update'] },
            unless: t`Exige perfil que faz a triagem`,
          }
        : null
    case 'nonConformance':
      return status === 'open' || status === 'under_review'
        ? {
            label: t`Abrir para definir a disposição`,
            needs: { non_conformance: ['approve_disposition'] },
            unless: t`Exige perfil de aprovador`,
          }
        : null
    default:
      return null
  }
}

export function resultActions(
  hit: SearchHit,
  can: (permission: PermissionCheck) => boolean,
): ResultActionSpec[] {
  const singular = searchTypeSingular(hit.type).toLocaleLowerCase(
    formatLocale(),
  )
  const actions: ResultActionSpec[] = [
    {
      id: 'open',
      label: t`Abrir ${singular}`,
      effect: { kind: 'navigate', href: hit.href },
    },
  ]

  const step = nextStep(hit)
  if (step) {
    const allowed = step.needs === undefined || can(step.needs)
    actions.push({
      id: 'next-step',
      label: step.label,
      effect: { kind: 'navigate', href: step.href ?? hit.href },
      ...(allowed ? {} : { disabledReason: step.unless }),
    })
  }

  if (hit.listPath !== null && hit.peekId !== null) {
    actions.push({
      id: 'peek',
      label: t`Ver prévia na lista`,
      effect: {
        kind: 'navigate',
        href: `${hit.listPath}?peek=${encodeURIComponent(hit.peekId)}`,
      },
    })
  }

  actions.push({
    id: 'new-tab',
    label: t`Abrir em nova aba`,
    effect: { kind: 'new-tab', href: hit.href },
  })

  const number = hit.code ?? (hit.type === 'certificate' ? hit.title : null)
  if (number) {
    actions.push({
      id: 'copy',
      label:
        hit.type === 'certificate'
          ? t`Copiar número do certificado`
          : t`Copiar número`,
      effect: { kind: 'copy', text: number, what: number },
    })
  }

  return actions
}
