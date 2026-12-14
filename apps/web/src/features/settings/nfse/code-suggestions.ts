import { t } from '@lingui/core/macro'

import type { ServiceCodeForm } from './forms'

export type ServiceCodeSuggestion = {
  id: string
  title: string
  nationalTaxCode: string
  nbsCode: string
  basis: string
}

export function serviceCodeSuggestions(): ServiceCodeSuggestion[] {
  return [
    {
      id: 'calibration-physical',
      title: t`Calibração de instrumentos com certificado (massa, temperatura, pressão, dimensional e outras grandezas físicas)`,
      nationalTaxCode: '170901',
      nbsCode: '114044200',
      basis: t`LC 116, subitem 17.09 (perícias, laudos, exames técnicos e análises técnicas). A lista não nomeia calibração; a CNAE 7120-1/00 (testes e análises técnicas) inclui os serviços de calibração de instrumentos. Há municípios que tratam calibração como 14.01: confirme.`,
    },
    {
      id: 'calibration-electrical',
      title: t`Calibração de instrumentos de grandezas elétricas`,
      nationalTaxCode: '170901',
      nbsCode: '114044300',
      basis: t`LC 116, subitem 17.09. NBS 1.1404.43.00 (análise e exames técnicos de sistemas elétricos e mecânicos), na tabela de correlação do sistema nacional.`,
    },
    {
      id: 'testing-reports',
      title: t`Ensaios, medições e laudos técnicos`,
      nationalTaxCode: '170901',
      nbsCode: '114044900',
      basis: t`LC 116, subitem 17.09. NBS 1.1404.49.00 (análise e exames técnicos não classificados em outras posições).`,
    },
    {
      id: 'maintenance',
      title: t`Manutenção, ajuste e conserto de instrumentos`,
      nationalTaxCode: '140101',
      nbsCode: '120018200',
      basis: t`LC 116, subitem 14.01 (revisão, conserto, manutenção e conservação de aparelhos e equipamentos). As peças e partes empregadas ficam sujeitas ao ICMS e vão em NF-e, fora da NFS-e. NBS 1.2001.82.00 (manutenção e reparação de instrumentos de precisão).`,
    },
    {
      id: 'technical-assistance',
      title: t`Assistência técnica`,
      nationalTaxCode: '140201',
      nbsCode: '120018200',
      basis: t`LC 116, subitem 14.02 (assistência técnica).`,
    },
    {
      id: 'training',
      title: t`Treinamento e cursos`,
      nationalTaxCode: '080201',
      nbsCode: '122051900',
      basis: t`LC 116, subitem 8.02 (instrução, treinamento e avaliação de conhecimentos). NBS 1.2205.19.00 (outros serviços de educação, inclusive treinamento).`,
    },
  ]
}

export function applyServiceCodeSuggestion(
  form: ServiceCodeForm,
  suggestion: ServiceCodeSuggestion,
): ServiceCodeForm {
  return {
    ...form,
    nationalTaxCode: suggestion.nationalTaxCode,
    nbsCode: suggestion.nbsCode,
  }
}

export function fiscalGuideUrl(locale: string): string {
  const prefix = locale === 'pt-BR' ? '' : '/en'
  return `https://calibrafacil.com/docs${prefix}/financeiro/nfse-guia-fiscal`
}
