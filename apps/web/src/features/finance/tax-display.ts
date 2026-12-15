import { t } from '@lingui/core/macro'
import type {
  TaxCategory,
  TaxLineSpec,
  TaxTreatment,
  TaxType,
  TaxWarning,
} from '@calibra-facil/shared/tax'
import { formatNumber } from '@calibra-facil/shared/format'

const LOCAL_VAT_NAME: Partial<Record<string, string>> = {
  FR: 'TVA',
  BE: 'TVA/BTW',
  DE: 'USt.',
  AT: 'USt.',
  NL: 'btw',
  ES: 'IVA',
  PT: 'IVA',
  IT: 'IVA',
}

export function taxTypeName(taxType: TaxType, sellerCountry: string): string {
  if (taxType === 'VAT') return LOCAL_VAT_NAME[sellerCountry] ?? 'VAT'
  if (taxType === 'US_SALES_TAX') return t`Imposto sobre vendas`
  return taxType
}

export function ratePercentLabel(ratePercent: string): string {
  const value = Number(ratePercent)
  const decimals = ratePercent.split('.')[1]?.length ?? 0
  const formatted = formatNumber(value, { decimals })
  return `${formatted}%`
}

export function taxCategoryLabel(category: TaxCategory): string {
  switch (category) {
    case 'standard':
      return t`Tributado`
    case 'zero_rated':
      return t`Alíquota zero`
    case 'exempt':
      return t`Isento`
    case 'reverse_charge':
      return t`Autoliquidação pelo cliente`
    case 'outside_scope':
      return t`Fora do campo do imposto`
  }
}

function jurisdictionSuffix(jurisdiction: string | null): string {
  if (!jurisdiction || !jurisdiction.includes('-')) return ''
  return ` (${jurisdiction.split('-')[1] ?? ''})`
}

export function taxLineLabel(
  line: Pick<
    TaxLineSpec,
    'taxType' | 'category' | 'ratePercent' | 'jurisdiction'
  >,
  sellerCountry: string,
): string {
  const name = taxTypeName(line.taxType, sellerCountry)
  const region = jurisdictionSuffix(line.jurisdiction)
  if (line.category === 'standard') {
    return `${name} ${ratePercentLabel(line.ratePercent)}${region}`
  }
  const category = taxCategoryLabel(line.category)
  return `${name}: ${category}${region}`
}

export function taxCodeLabel(
  lines: readonly Pick<
    TaxLineSpec,
    'taxType' | 'category' | 'ratePercent' | 'jurisdiction'
  >[],
  sellerCountry: string,
): string {
  if (lines.length === 0) return t`Sem imposto`
  return lines.map((line) => taxLineLabel(line, sellerCountry)).join(' + ')
}

export function taxTreatmentLabel(treatment: TaxTreatment): string {
  switch (treatment) {
    case 'none':
      return t`Sem imposto no documento`
    case 'domestic':
      return t`Imposto do país`
    case 'reverse_charge':
      return t`Autoliquidação pelo cliente`
    case 'export':
      return t`Exportação`
    case 'exempt':
      return t`Isento`
  }
}

export function taxWarningMessage(
  warning: TaxWarning,
  context: { taxCurrency: string | null },
): string {
  const currency = context.taxCurrency ?? ''
  switch (warning) {
    case 'buyer_country_missing':
      return t`O cliente não tem país; o documento foi tratado como venda no país do laboratório.`
    case 'buyer_subdivision_missing':
      return t`O endereço do cliente não tem estado ou província; o imposto usa a região do laboratório.`
    case 'buyer_vat_number_missing':
      return t`Sem o número de IVA do cliente não há autoliquidação: o imposto do laboratório foi aplicado.`
    case 'buyer_identifier_missing':
      return t`Falta o identificador fiscal do cliente que este país exige no documento.`
    case 'seller_vat_number_missing':
      return t`O laboratório não tem número de IVA cadastrado; ele precisa constar no documento.`
    case 'seller_tax_rules_unavailable':
      return t`Ainda não há regras de imposto para o país do laboratório; nenhum imposto foi aplicado.`
    case 'ca_qst_registration_missing':
      return t`O laboratório não tem registro de QST; só o GST foi aplicado para este cliente do Quebec.`
    case 'ca_zero_rating_conditions':
      return t`Alíquota zero para cliente fora do Canadá: confirme que o instrumento entrou só para o serviço e sai em seguida.`
    case 'mx_export_conditions':
      return t`IVA 0% de exportação: confirme as condições com o contador.`
    case 'us_not_registered_in_state':
      return t`O laboratório não tem registro de imposto sobre vendas no estado do cliente; nenhum imposto foi aplicado.`
    case 'us_calibration_not_taxable_in_state':
      return t`Nos ajustes, a calibração não é tributável no estado do cliente.`
    case 'us_rate_missing':
      return t`O registro do estado não tem alíquota; informe-a em Configurações → Impostos.`
    case 'us_exemption_expired':
      return t`O certificado de isenção do cliente para este estado está vencido.`
    case 'es_outside_vat_territory':
      return t`A unidade fica fora do território do IVA espanhol (IGIC/IPSI); o imposto local não é calculado aqui.`
    case 'fr_outside_vat_territory':
      return t`A unidade fica fora do território do IVA francês; nenhum IVA foi aplicado.`
    case 'tax_currency_rate_missing':
      return t`Informe a taxa de câmbio: o total do imposto precisa constar em ${currency} para emitir.`
    case 'at_customer_vat_number_required':
      return t`Acima de 10.000 EUR, o número de IVA do cliente precisa constar no documento.`
  }
}

export function hasTaxSystem(input: {
  taxCodes: readonly { id: string }[]
  taxSummary: readonly unknown[]
}): boolean {
  return (
    input.taxSummary.length > 0 ||
    input.taxCodes.some((code) => code.id !== 'none')
  )
}
