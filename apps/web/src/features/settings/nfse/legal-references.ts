import { t } from '@lingui/core/macro'

export type LegalReferenceId =
  | 'approximate-taxes'
  | 'simples-retention-rate'
  | 'iss-place'
  | 'service-list-17-09'
  | 'service-list-14-01'
  | 'service-list-14-02'
  | 'service-list-8-02'
  | 'correlation-17-09'
  | 'correlation-14-01'
  | 'correlation-14-02'
  | 'correlation-8-02'
  | 'ibs-cbs-simples-regime'

type LegalReferenceRecord = {
  source: string
  verifiedOn: string
  officialText: string
}

const LC116 = 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp116.htm'
const LC123 = 'https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm'
const CORRELATION_TABLE =
  'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx'
const NT009_LAYOUT =
  'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/anexovi-leiautesrn_rtc_ibscbs-v1-04-02-nt009.xlsx'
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
  'correlation-17-09': {
    source: CORRELATION_TABLE,
    verifiedOn: '2026-12-14',
    officialText:
      '17.09 – Perícias, Laudos, Exames Técnicos E Análises Técnicas. · 9 – Prestação de serviços - Sujeitos ao Fator “R” – Anexo III ou V · 050101 – local da prestação no estabelecimento do fornecedor (prestador) · 050102 – local da prestação diverso do estabelecimento do fornecedor · 000001 – Situações tributadas integralmente pelo IBS e CBS.',
  },
  'correlation-14-01': {
    source: CORRELATION_TABLE,
    verifiedOn: '2026-12-14',
    officialText:
      '14.01 · 7 – Prestação de serviços, cessão de direitos, de uso ou de espaço com incidência de ISS, tributados exclusivamente pelo Anexo III · 050101 – local da prestação no estabelecimento do fornecedor (prestador) · 050102 – local da prestação diverso do estabelecimento do fornecedor · 000001 – Situações tributadas integralmente pelo IBS e CBS.',
  },
  'correlation-14-02': {
    source: CORRELATION_TABLE,
    verifiedOn: '2026-12-14',
    officialText:
      '14.02 – Assistência técnica. · 7 – Prestação de serviços, cessão de direitos, de uso ou de espaço com incidência de ISS, tributados exclusivamente pelo Anexo III · 050101 – local da prestação no estabelecimento do fornecedor (prestador) · 050102 – local da prestação diverso do estabelecimento do fornecedor · 000001 – Situações tributadas integralmente pelo IBS e CBS.',
  },
  'correlation-8-02': {
    source: CORRELATION_TABLE,
    verifiedOn: '2026-12-14',
    officialText:
      '08.02 · 7 – Prestação de serviços, cessão de direitos, de uso ou de espaço com incidência de ISS, tributados exclusivamente pelo Anexo III · 030101 – local da prestação no estabelecimento do fornecedor (prestador) · 030102 – local da prestação diverso do estabelecimento do fornecedor · 000001 – Situações tributadas integralmente pelo IBS e CBS.',
  },
  'ibs-cbs-simples-regime': {
    source: NT009_LAYOUT,
    verifiedOn: '2026-12-14',
    officialText:
      'Regime de Apuração Tributária pelo Simples Nacional para IBS e CBS. 1 - IBS e CBS apurados pelo SN; 2 - CBS apurada pelo SN e IBS apurado pelo regime regular; 3 - IBS e CBS apurados pelo regime regular',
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
    case 'correlation-17-09':
      return t`Tabela de correlação da NFS-e nacional (Anexo VIII, versão 1.02.00, de 26/10/2026), item 17.09`
    case 'correlation-14-01':
      return t`Tabela de correlação da NFS-e nacional (Anexo VIII, versão 1.02.00, de 26/10/2026), item 14.01`
    case 'correlation-14-02':
      return t`Tabela de correlação da NFS-e nacional (Anexo VIII, versão 1.02.00, de 26/10/2026), item 14.02`
    case 'correlation-8-02':
      return t`Tabela de correlação da NFS-e nacional (Anexo VIII, versão 1.02.00, de 26/10/2026), item 8.02`
    case 'ibs-cbs-simples-regime':
      return t`Nota Técnica SE/CGNFS-e nº 009, Anexo VI (versão 1.04.02), campo do regime do IBS e da CBS no Simples Nacional`
  }
}
