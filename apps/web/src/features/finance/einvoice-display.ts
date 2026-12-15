import { t } from '@lingui/core/macro'
import type {
  EInvoiceFormat,
  EInvoiceProblem,
} from '@calibra-facil/einvoice/codes'

export function einvoiceFormatName(format: EInvoiceFormat): string {
  switch (format) {
    case 'xrechnung-ubl':
      return 'XRechnung (UBL)'
    case 'xrechnung-cii':
      return 'XRechnung (CII)'
    case 'factur-x':
      return 'Factur-X / ZUGFeRD'
    case 'en16931-cii':
      return 'EN 16931 (CII)'
    case 'en16931-ubl':
      return 'EN 16931 (UBL)'
    case 'peppol-bis':
      return 'Peppol BIS Billing 3.0'
  }
}

export function einvoiceFormatDescription(format: EInvoiceFormat): string {
  switch (format) {
    case 'xrechnung-ubl':
      return t`XML no padrão alemão, aceito por órgãos públicos e empresas na Alemanha.`
    case 'xrechnung-cii':
      return t`O mesmo padrão alemão na outra sintaxe (CII), para quem a pede.`
    case 'factur-x':
      return t`PDF com o XML embutido: as pessoas leem o PDF e os sistemas leem o XML.`
    case 'en16931-cii':
      return t`XML no padrão europeu, sintaxe CII, aceito pelas plataformas de faturação francesas.`
    case 'en16931-ubl':
      return t`XML no padrão europeu, sintaxe UBL, aceito pelas plataformas de faturação francesas.`
    case 'peppol-bis':
      return t`XML da rede Peppol: obrigatório entre empresas na Bélgica e aceito por órgãos públicos em toda a Europa.`
  }
}

export function einvoiceFileKind(format: EInvoiceFormat): string {
  return format === 'factur-x' ? 'PDF' : 'XML'
}

export function einvoiceProblemText(problem: EInvoiceProblem): string {
  const line = problem.line ?? 0
  switch (problem.code) {
    case 'document_not_issued':
      return t`Só um documento emitido gera fatura eletrônica.`
    case 'format_not_offered':
      return t`Este formato não vale para o país do laboratório.`
    case 'seller_country_missing':
      return t`Falta o país do laboratório.`
    case 'buyer_country_missing':
      return t`Falta o país no cadastro do cliente.`
    case 'seller_vat_missing':
      return t`Falta o número de IVA do laboratório nos identificadores do laboratório.`
    case 'buyer_vat_missing':
      return t`Na autoliquidação, o número de IVA do cliente é obrigatório: inclua-o no cadastro do cliente.`
    case 'seller_address_incomplete':
      return t`Falta rua, cidade ou código postal no endereço do laboratório.`
    case 'buyer_address_incomplete':
      return t`Falta rua, cidade ou código postal no endereço do cliente.`
    case 'seller_electronic_address_missing':
      return t`O laboratório não tem endereço de fatura eletrônica: cadastre o número de empresa ou de IVA dele, ou o endereço Peppol em Configurações → Impostos.`
    case 'buyer_electronic_address_missing':
      return t`O cliente não tem endereço de fatura eletrônica: cadastre o número de empresa ou de IVA dele, ou o endereço Peppol no cadastro do cliente.`
    case 'buyer_reference_missing':
      return t`Falta a referência do comprador. Para um órgão público alemão, é a Leitweg-ID: informe-a no cadastro do cliente.`
    case 'buyer_or_order_reference_missing':
      return t`Falta a referência do comprador ou o número do pedido de compra: informe a referência no cadastro do cliente.`
    case 'seller_contact_missing':
      return t`Faltam o telefone ou o e-mail do laboratório.`
    case 'bank_account_missing':
      return t`Falta o IBAN do laboratório em Configurações → Impostos → Fatura eletrônica.`
    case 'line_tax_missing':
      return t`O item ${line} não tem imposto.`
    case 'line_multiple_taxes':
      return t`O item ${line} tem mais de um imposto; a fatura eletrônica europeia aceita só um IVA por item.`
    case 'tax_not_vat':
      return t`O item ${line} não usa IVA; a fatura eletrônica europeia só descreve IVA.`
    case 'outside_scope_mixed':
      return t`Itens fora do campo do IVA não podem estar na mesma fatura que itens com IVA.`
    case 'tax_currency_amount_missing':
      return t`Falta o total do imposto na moeda exigida pelo país: informe a taxa de câmbio antes de emitir.`
    case 'totals_inconsistent':
      return problem.line === null
        ? t`Os totais do documento não fecham com os itens.`
        : t`O total do item ${line} não é a quantidade vezes o preço.`
    case 'credit_note_reference_missing':
      return t`Uma nota de crédito precisa da fatura que ela corrige.`
  }
}
