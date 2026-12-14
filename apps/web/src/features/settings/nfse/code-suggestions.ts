import { t } from '@lingui/core/macro'
import type { NfseSimplesActivity } from '@calibra-facil/schemas'

import type { ServiceCodeForm } from './forms'
import type { LegalReferenceId } from './legal-references'

export type ServiceCodeSuggestion = {
  id: string
  title: string
  nationalTaxCode: string
  nbsCode: string
  basis: string
  reference: LegalReferenceId
  ibsCbs: IbsCbsSuggestion
}

type IbsCbsSuggestion = {
  simplesActivityCode: NfseSimplesActivity
  operationAtLab: string
  operationOnSite: string
  cst: string
  classCode: string
  basis: string
  reference: LegalReferenceId
}

function movableGoodsIbsCbs(
  simplesActivityCode: NfseSimplesActivity,
  reference: LegalReferenceId,
): IbsCbsSuggestion {
  return {
    simplesActivityCode,
    operationAtLab: '050101',
    operationOnSite: '050102',
    cst: '000',
    classCode: '000001',
    basis: t`Serviço feito sobre um bem do cliente: o IBS e a CBS são devidos onde o serviço é prestado, com um indicador para o laboratório e outro para fora dele. Tributação integral do IBS e da CBS.`,
    reference,
  }
}

export function serviceCodeSuggestions(): ServiceCodeSuggestion[] {
  return [
    {
      id: 'calibration-physical',
      title: t`Calibração de instrumentos com certificado (massa, temperatura, pressão, dimensional e outras grandezas físicas)`,
      nationalTaxCode: '170901',
      nbsCode: '114044200',
      basis: t`Enquadramento como perícias, laudos, exames técnicos e análises técnicas. A lista nacional de serviços não nomeia calibração; a atividade de testes e análises técnicas (CNAE 7120-1/00) inclui a calibração de instrumentos. Há municípios que tratam calibração como manutenção (código 14.01): confirme.`,
      reference: 'service-list-17-09',
      ibsCbs: movableGoodsIbsCbs('09', 'correlation-17-09'),
    },
    {
      id: 'calibration-electrical',
      title: t`Calibração de instrumentos de grandezas elétricas`,
      nationalTaxCode: '170901',
      nbsCode: '114044300',
      basis: t`Perícias, laudos, exames técnicos e análises técnicas. O NBS 1.1404.43.00 (análise e exames técnicos de sistemas elétricos e mecânicos) está na tabela de correlação do sistema nacional.`,
      reference: 'service-list-17-09',
      ibsCbs: movableGoodsIbsCbs('09', 'correlation-17-09'),
    },
    {
      id: 'testing-reports',
      title: t`Ensaios, medições e laudos técnicos`,
      nationalTaxCode: '170901',
      nbsCode: '114044900',
      basis: t`Perícias, laudos, exames técnicos e análises técnicas. NBS 1.1404.49.00 (análise e exames técnicos não classificados em outras posições).`,
      reference: 'service-list-17-09',
      ibsCbs: movableGoodsIbsCbs('09', 'correlation-17-09'),
    },
    {
      id: 'maintenance',
      title: t`Manutenção, ajuste e conserto de instrumentos`,
      nationalTaxCode: '140101',
      nbsCode: '120018200',
      basis: t`Revisão, conserto, manutenção e conservação de aparelhos e equipamentos. As peças e partes empregadas ficam sujeitas ao ICMS e vão em NF-e, fora da NFS-e. NBS 1.2001.82.00 (manutenção e reparação de instrumentos de precisão).`,
      reference: 'service-list-14-01',
      ibsCbs: movableGoodsIbsCbs('07', 'correlation-14-01'),
    },
    {
      id: 'technical-assistance',
      title: t`Assistência técnica`,
      nationalTaxCode: '140201',
      nbsCode: '120018200',
      basis: t`Assistência técnica a instrumentos e equipamentos.`,
      reference: 'service-list-14-02',
      ibsCbs: movableGoodsIbsCbs('07', 'correlation-14-02'),
    },
    {
      id: 'training',
      title: t`Treinamento e cursos`,
      nationalTaxCode: '080201',
      nbsCode: '122051900',
      basis: t`Instrução, treinamento e avaliação de conhecimentos. NBS 1.2205.19.00 (outros serviços de educação, inclusive treinamento).`,
      reference: 'service-list-8-02',
      ibsCbs: {
        simplesActivityCode: '07',
        operationAtLab: '030101',
        operationOnSite: '030102',
        cst: '000',
        classCode: '000001',
        basis: t`Treinamento presencial: o IBS e a CBS são devidos onde a aula é dada, com um indicador para o laboratório e outro para fora dele. Um curso a distância usa outro indicador: confirme com o contador.`,
        reference: 'correlation-8-02',
      },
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
    simplesActivityCode: suggestion.ibsCbs.simplesActivityCode,
    ibsCbsOperationAtLab: suggestion.ibsCbs.operationAtLab,
    ibsCbsOperationOnSite: suggestion.ibsCbs.operationOnSite,
    ibsCbsCst: suggestion.ibsCbs.cst,
    ibsCbsClassCode: suggestion.ibsCbs.classCode,
  }
}

export function fiscalGuideUrl(locale: string): string {
  const prefix = locale === 'pt-BR' ? '' : '/en'
  return `https://calibrafacil.com/docs${prefix}/financeiro/nfse-guia-fiscal`
}
