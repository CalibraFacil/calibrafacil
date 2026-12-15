import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import type {
  ActivationChecklistResponse,
  ActivationStepId,
} from '@calibra-facil/client-runtime'

export type ActivationStep = {
  id: ActivationStepId
  label: MessageDescriptor
  help: MessageDescriptor
  to: string
  requires: ActivationStepId[]
  pointer?: { target: string; description: MessageDescriptor }
  outsideBrazil?: {
    when: 'country' | 'icpBrasil'
    label?: MessageDescriptor
    help?: MessageDescriptor
    pointer?: MessageDescriptor
  }
  withoutCertificate?: Record<
    SigningWithoutCertificate,
    { label: MessageDescriptor; help: MessageDescriptor }
  >
}

export type SigningWithoutCertificate = 'named_release' | 'esign_simple'

export type ChecklistCountry = {
  brazilianLab: boolean
  icpBrasil: boolean
  signingWithoutCertificate?: SigningWithoutCertificate | null
}

export const BRAZILIAN_CHECKLIST: ChecklistCountry = {
  brazilianLab: true,
  icpBrasil: true,
}

function usesOutsideBrazilCopy(
  step: ActivationStep,
  country: ChecklistCountry,
): boolean {
  if (!step.outsideBrazil) return false
  return step.outsideBrazil.when === 'icpBrasil'
    ? !country.icpBrasil
    : !country.brazilianLab
}

export function activationStepCopy(
  step: ActivationStep,
  country: ChecklistCountry = BRAZILIAN_CHECKLIST,
): { label: string; help: string; pointer: string | null } {
  const withoutCertificate = country.signingWithoutCertificate
    ? step.withoutCertificate?.[country.signingWithoutCertificate]
    : undefined
  if (withoutCertificate) {
    return {
      label: i18n._(withoutCertificate.label),
      help: i18n._(withoutCertificate.help),
      pointer: null,
    }
  }
  const outside = usesOutsideBrazilCopy(step, country)
    ? step.outsideBrazil
    : undefined
  const pointer = outside?.pointer ?? step.pointer?.description
  return {
    label: i18n._(outside?.label ?? step.label),
    help: i18n._(outside?.help ?? step.help),
    pointer: pointer ? i18n._(pointer) : null,
  }
}

export const ACTIVATION_STEPS: ActivationStep[] = [
  {
    id: 'organizationProfile',
    label: msg`Completar os dados do laboratório`,
    help: msg`Razão social, CNPJ, contato e cidade saem impressos no certificado.`,
    to: '/dashboard/settings/organization',
    requires: [],
    outsideBrazil: {
      when: 'country',
      help: msg`Razão social, identificadores, contato e endereço saem impressos nos documentos.`,
    },
  },
  {
    id: 'methodPublished',
    label: msg`Publicar um método de calibração`,
    help: msg`Adote um método do catálogo e resolva os itens marcados [VERIFICAR] antes de publicar.`,
    to: '/dashboard/methods',
    requires: [],
    pointer: {
      target: 'methods-from-template',
      description: msg`Comece por um modelo do catálogo: grandezas, fórmulas e orçamento de incerteza já vêm prontos para revisar.`,
    },
  },
  {
    id: 'referenceStandard',
    label: msg`Cadastrar o padrão de referência`,
    help: msg`Só o padrão que a sua primeira calibração vai usar. Os demais podem entrar depois.`,
    to: '/dashboard/standards',
    requires: [],
    pointer: {
      target: 'standards-new',
      description: msg`Cadastre o padrão com os dados do certificado de calibração dele: valores, incertezas e validade.`,
    },
  },
  {
    id: 'signingCertificate',
    label: msg`Enviar o certificado ICP-Brasil A1`,
    help: msg`É o que assina o certificado. Os dados do titular e a validade são lidos do próprio arquivo.`,
    to: '/dashboard/settings/certificates',
    requires: [],
    pointer: {
      target: 'signing-certificate-add',
      description: msg`Envie o arquivo .p12 ou .pfx com a senha dele. A chave fica guardada criptografada.`,
    },
    outsideBrazil: {
      when: 'icpBrasil',
      label: msg`Adicionar um certificado de assinatura`,
    },
    withoutCertificate: {
      named_release: {
        label: msg`Liberar certificados pelo nome de quem aprova`,
        help: msg`O perfil de assinatura do laboratório dispensa certificado digital: cada certificado nomeia quem o liberou e a sua função.`,
      },
      esign_simple: {
        label: msg`Assinar eletronicamente ao aprovar`,
        help: msg`O perfil de assinatura do laboratório dispensa certificado digital: quem aprova assina eletronicamente, e o registro fica na trilha de auditoria.`,
      },
    },
  },
  {
    id: 'customer',
    label: msg`Cadastrar o primeiro cliente`,
    help: msg`O CNPJ preenche razão social, endereço e contato.`,
    to: '/dashboard/clients',
    requires: [],
    pointer: {
      target: 'customers-new',
      description: msg`Informe o CNPJ do cliente: razão social, endereço e contato vêm preenchidos.`,
    },
    outsideBrazil: {
      when: 'country',
      help: msg`O país do cliente define os identificadores e o formato do endereço.`,
      pointer: msg`Escolha o país do cliente; os identificadores e o endereço seguem o formato dele.`,
    },
  },
  {
    id: 'firstCertificate',
    label: msg`Emitir a primeira calibração`,
    help: msg`Abra a ordem de serviço, execute a calibração e libere o certificado assinado.`,
    to: '/dashboard/jobs',
    requires: ['methodPublished', 'referenceStandard', 'signingCertificate'],
  },
]

export type ActivationStepView = Omit<ActivationStep, 'label' | 'help'> & {
  label: string
  help: string
  done: boolean
  locked: boolean
  blockedBy: string[]
  href: string
}

export type ActivationChecklistView = {
  steps: ActivationStepView[]
  remaining: ActivationStepView[]
  completed: ActivationStepView[]
  completedCount: number
  totalCount: number
  complete: boolean
}

export function buildActivationChecklistView(
  checklist: ActivationChecklistResponse,
  country: ChecklistCountry = BRAZILIAN_CHECKLIST,
): ActivationChecklistView {
  const doneById = new Map(
    checklist.steps.map((step) => [step.id, step.done] as const),
  )
  const labelById = new Map(
    ACTIVATION_STEPS.map(
      (step) => [step.id, activationStepCopy(step, country).label] as const,
    ),
  )

  const steps = ACTIVATION_STEPS.map((step) => {
    const blockedBy = step.requires
      .filter((requirement) => doneById.get(requirement) !== true)
      .map((requirement) => labelById.get(requirement) ?? requirement)

    const copy = activationStepCopy(step, country)
    return {
      ...step,
      label: copy.label,
      help: copy.help,
      done: doneById.get(step.id) === true,
      locked: blockedBy.length > 0,
      blockedBy,
      href: `${step.to}?onboarding=${step.id}`,
    }
  })

  const open = steps.filter((step) => !step.done)
  const completed = steps.filter((step) => step.done)

  return {
    steps,
    remaining: [
      ...open.filter((step) => !step.locked),
      ...open.filter((step) => step.locked),
    ],
    completed,
    completedCount: completed.length,
    totalCount: steps.length,
    complete: checklist.complete,
  }
}
