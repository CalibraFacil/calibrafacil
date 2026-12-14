import { t } from '@lingui/core/macro'

export type LegalReferenceId =
  | 'approximate-taxes'
  | 'simples-retention-rate'
  | 'iss-place'
  | 'service-list-17-09'
  | 'service-list-14-01'
  | 'service-list-14-02'
  | 'service-list-8-02'

type LegalReferenceRecord = {
  source: string
  verifiedOn: string
  officialText: string
}

const LC116 = 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm'
const LC123 = 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm'
const L12741 =
  'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2012/lei/l12741.htm'

export const LEGAL_REFERENCE_RECORDS: Record<
  LegalReferenceId,
  LegalReferenceRecord
> = {
  'approximate-taxes': {
    source: L12741,
    verifiedOn: '2026-12-14',
    officialText:
      'Art. 1º Emitidos por ocasião da venda ao consumidor de mercadorias e serviços, em todo território nacional, deverá constar, dos documentos fiscais ou equivalentes, a informação do valor aproximado correspondente à totalidade dos tributos federais, estaduais e municipais, cuja incidência influi na formação dos respectivos preços de venda.',
  },
  'simples-retention-rate': {
    source: LC123,
    verifiedOn: '2026-12-14',
    officialText:
      'Art. 21, § 4º, I - a alíquota aplicável na retenção na fonte deverá ser informada no documento fiscal e corresponderá à alíquota efetiva de ISS a que a microempresa ou a empresa de pequeno porte estiver sujeita no mês anterior ao da prestação; V - na hipótese de a microempresa ou a empresa de pequeno porte não informar a alíquota de que tratam os incisos I e II deste parágrafo no documento fiscal, aplicar-se-á a alíquota efetiva de 5% (cinco por cento);',
  },
  'iss-place': {
    source: LC116,
    verifiedOn: '2026-12-14',
    officialText:
      'Art. 3º O serviço considera-se prestado e o imposto devido no local do estabelecimento prestador ou, na falta do estabelecimento, no local do domicílio do prestador, exceto nas hipóteses previstas nos incisos I a XXII, quando o imposto será devido no local:',
  },
  'service-list-17-09': {
    source: LC116,
    verifiedOn: '2026-12-14',
    officialText:
      '17.09 – Perícias, laudos, exames técnicos e análises técnicas.',
  },
  'service-list-14-01': {
    source: LC116,
    verifiedOn: '2026-12-14',
    officialText:
      '14.01 – Lubrificação, limpeza, lustração, revisão, carga e recarga, conserto, restauração, blindagem, manutenção e conservação de máquinas, veículos, aparelhos, equipamentos, motores, elevadores ou de qualquer objeto (exceto peças e partes empregadas, que ficam sujeitas ao ICMS).',
  },
  'service-list-14-02': {
    source: LC116,
    verifiedOn: '2026-12-14',
    officialText: '14.02 – Assistência técnica.',
  },
  'service-list-8-02': {
    source: LC116,
    verifiedOn: '2026-12-14',
    officialText:
      '8.02 – Instrução, treinamento, orientação pedagógica e educacional, avaliação de conhecimentos de qualquer natureza.',
  },
}

export function legalReferenceCitation(id: LegalReferenceId): string {
  switch (id) {
    case 'approximate-taxes':
      return t`Lei nº 12.741, de 2012, art. 1º`
    case 'simples-retention-rate':
      return t`Lei Complementar nº 123, de 2006, art. 21, § 4º, incisos I e V`
    case 'iss-place':
      return t`Lei Complementar nº 116, de 2003, art. 3º`
    case 'service-list-17-09':
      return t`Lei Complementar nº 116, de 2003, lista de serviços, subitem 17.09`
    case 'service-list-14-01':
      return t`Lei Complementar nº 116, de 2003, lista de serviços, subitem 14.01`
    case 'service-list-14-02':
      return t`Lei Complementar nº 116, de 2003, lista de serviços, subitem 14.02`
    case 'service-list-8-02':
      return t`Lei Complementar nº 116, de 2003, lista de serviços, subitem 8.02`
  }
}
