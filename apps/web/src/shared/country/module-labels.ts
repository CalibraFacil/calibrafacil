import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import type { CountryModule } from '@calibra-facil/shared/country'

type ModuleCopy = {
  title: MessageDescriptor
  description: MessageDescriptor
  reason: MessageDescriptor
}

const MODULE_COPY: Record<CountryModule, ModuleCopy> = {
  nfse: {
    title: msg`NFS-e`,
    description: msg`Emissão da nota fiscal de serviço eletrônica e os dados fiscais do laboratório.`,
    reason: msg`A NFS-e é a nota fiscal de serviço municipal brasileira.`,
  },
  icpBrasil: {
    title: msg`Assinatura ICP-Brasil`,
    description: msg`A etapa do certificado ICP-Brasil A1 no início e os textos de assinatura brasileiros.`,
    reason: msg`A ICP-Brasil é a cadeia de certificados digitais do Brasil; fora dele vale o certificado de assinatura do seu país.`,
  },
  inmetro: {
    title: msg`Portarias do Inmetro`,
    description: msg`O catálogo de portarias, a autorização de permissionária e o catálogo de modelos aprovados.`,
    reason: msg`As portarias e o catálogo de modelos do Inmetro só valem no Brasil.`,
  },
  brazilianErp: {
    title: msg`Conta Azul e Omie`,
    description: msg`As integrações com os ERPs brasileiros.`,
    reason: msg`Conta Azul e Omie atendem empresas brasileiras e recebem valores só em reais.`,
  },
}

export function countryModuleTitle(module: CountryModule): string {
  return i18n._(MODULE_COPY[module].title)
}

export function countryModuleDescription(module: CountryModule): string {
  return i18n._(MODULE_COPY[module].description)
}

export function countryModuleReason(module: CountryModule): string {
  return i18n._(MODULE_COPY[module].reason)
}
