import { t } from '@lingui/core/macro'
import {
  ArrowRightLeftIcon,
  ClockIcon,
  FileCheckIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  TagIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react'
import type {
  ContaAzulBudgetMode,
  ContaAzulExportMode,
  ContaAzulFiscalMode,
  ContaAzulProtocolMode,
  ContaAzulSaleTrigger,
  ContaAzulSyncDomain,
  IntegrationProviderCapabilities,
} from '@calibra-facil/shared'

/** Conta Azul brand blue — used sparingly for the native-integration accent. */
export const CONTA_AZUL_BRAND = '#2687e9'

export const getContaAzulExportModeOptions = () =>
  [
    { value: 'receivable_event', label: t`Recebível` },
    { value: 'sale', label: t`Venda` },
    { value: 'sale_and_receivable', label: t`Venda + recebível` },
    { value: 'budget_to_sale', label: t`Orçamento para venda` },
    { value: 'contract_generated', label: t`Contrato recorrente` },
  ] as const satisfies ReadonlyArray<{
    value: ContaAzulExportMode
    label: string
  }>

export const getContaAzulBudgetModeOptions = () =>
  [
    { value: 'sales_search_link', label: t`Vínculo por vendas` },
  ] as const satisfies ReadonlyArray<{
    value: ContaAzulBudgetMode
    label: string
  }>

export const getContaAzulFiscalModeOptions = () =>
  [
    { value: 'consultation_only', label: t`Consulta` },
    { value: 'disabled', label: t`Desativado` },
  ] as const satisfies ReadonlyArray<{
    value: ContaAzulFiscalMode
    label: string
  }>

export const getContaAzulProtocolModeOptions = () =>
  [
    { value: 'api_lookup_verified', label: t`Consulta validada` },
    { value: 'metadata_only', label: t`Metadados` },
  ] as const satisfies ReadonlyArray<{
    value: ContaAzulProtocolMode
    label: string
  }>

export const getContaAzulSaleTriggerOptions = () =>
  [
    { value: 'manual', label: t`Manual` },
    { value: 'quote_approved', label: t`Orçamento aprovado` },
    { value: 'service_order_approved', label: t`OS aprovada` },
    { value: 'service_order_completed', label: t`OS concluída` },
    { value: 'certificate_approved', label: t`Certificado aprovado` },
    { value: 'billing_document_issued', label: t`Documento emitido` },
  ] as const satisfies ReadonlyArray<{
    value: ContaAzulSaleTrigger
    label: string
  }>

export type ContaAzulDomainGroup = {
  title: string
  icon: LucideIcon
  domains: ReadonlyArray<{
    key: ContaAzulSyncDomain
    label: string
    description: string
  }>
}

export const getContaAzulDomainGroups = () =>
  [
    {
      title: t`Pessoas`,
      icon: UsersIcon,
      domains: [
        {
          key: 'customers',
          label: t`Clientes`,
          description: t`Pessoas usadas pelos fluxos do laboratório.`,
        },
        {
          key: 'suppliers',
          label: t`Fornecedores`,
          description: t`Terceiros, insumos, manutenção e subcontratação.`,
        },
        {
          key: 'transporters',
          label: t`Transportadoras`,
          description: t`Referências de logística e coleta/entrega.`,
        },
      ],
    },
    {
      title: t`Catálogo`,
      icon: PackageIcon,
      domains: [
        {
          key: 'services',
          label: t`Serviços`,
          description: t`Serviços comerciais e calibrações vendidas.`,
        },
        {
          key: 'products',
          label: t`Produtos`,
          description: t`Peças, acessórios, padrões e itens físicos.`,
        },
        {
          key: 'inventoryTaxonomy',
          label: t`Fiscal/estoque`,
          description: t`NCM, CEST, unidades, categorias e estoque.`,
        },
      ],
    },
    {
      title: t`Comercial`,
      icon: ShoppingCartIcon,
      domains: [
        {
          key: 'budgets',
          label: t`Orçamentos`,
          description: t`Propostas antes da conversão em venda.`,
        },
        {
          key: 'sales',
          label: t`Vendas`,
          description: t`Exportação de vendas e itens comerciais.`,
        },
        {
          key: 'sellers',
          label: t`Vendedores`,
          description: t`Responsáveis comerciais e donos da conta.`,
        },
        {
          key: 'contracts',
          label: t`Contratos`,
          description: t`Recorrência para receita e vendas geradas.`,
        },
      ],
    },
    {
      title: t`Financeiro`,
      icon: ArrowRightLeftIcon,
      domains: [
        {
          key: 'billingDocuments',
          label: t`Faturamento`,
          description: t`Documentos financeiros do CalibraFácil.`,
        },
        {
          key: 'receivables',
          label: t`Recebíveis`,
          description: t`Contas a receber e parcelas.`,
        },
        {
          key: 'payables',
          label: t`Contas a pagar`,
          description: t`Despesas, obrigações e parcelas de fornecedores.`,
        },
        {
          key: 'expenses',
          label: t`Despesas`,
          description: t`Custos de OS, frete, manutenção e insumos.`,
        },
        {
          key: 'financialAccounts',
          label: t`Contas financeiras`,
          description: t`Contas, referência bancária e caixa.`,
        },
        {
          key: 'balances',
          label: t`Saldos`,
          description: t`Saldo atual por conta financeira.`,
        },
        {
          key: 'transfers',
          label: t`Transferências`,
          description: t`Movimentos entre contas financeiras.`,
        },
        {
          key: 'baixas',
          label: t`Baixas`,
          description: t`Liquidação, juros, desconto e valor pago.`,
        },
        {
          key: 'paymentStatusPolling',
          label: t`Polling financeiro`,
          description: t`Reconciliação agendada sem webhooks.`,
        },
      ],
    },
    {
      title: t`Classificação`,
      icon: TagIcon,
      domains: [
        {
          key: 'categories',
          label: t`Categorias`,
          description: t`Categoria financeira padrão e por fluxo.`,
        },
        {
          key: 'dreCategories',
          label: t`Categorias DRE`,
          description: t`Classificação gerencial e rateio.`,
        },
        {
          key: 'costCenters',
          label: t`Centros de custo`,
          description: t`Unidade, laboratório, grandeza e rateio.`,
        },
      ],
    },
    {
      title: t`Fiscal e documentos`,
      icon: ReceiptTextIcon,
      domains: [
        {
          key: 'fiscalDocuments',
          label: t`Notas fiscais`,
          description: t`NF-e, NFS-e, status, chave e vínculos.`,
        },
        {
          key: 'remoteDocuments',
          label: t`PDFs/XML`,
          description: t`PDF de venda e documentos remotos disponíveis.`,
        },
        {
          key: 'protocols',
          label: t`Protocolos`,
          description: t`Área própria da API a mapear por OpenAPI.`,
        },
        {
          key: 'driftChecks',
          label: t`Drift remoto`,
          description: t`Cancelamento, exclusão e inativação remotos.`,
        },
      ],
    },
  ] as const satisfies ReadonlyArray<ContaAzulDomainGroup>

type ContaAzulCapabilityChip = {
  icon: LucideIcon
  label: string
  value: string
}

export function getContaAzulCapabilityChips(
  capabilities: IntegrationProviderCapabilities,
): ReadonlyArray<ContaAzulCapabilityChip> {
  return [
    {
      icon: ArrowRightLeftIcon,
      label: t`Recebíveis`,
      value:
        capabilities.canCreateReceivables &&
        capabilities.canReadReceivableStatus
          ? t`Enviar e acompanhar`
          : t`Indisponível`,
    },
    {
      icon: ReceiptTextIcon,
      label: t`Documentos fiscais`,
      value: capabilities.canIssueFiscalDocuments
        ? t`Emissão e consulta`
        : capabilities.canReadFiscalDocuments
          ? t`Consulta`
          : t`Indisponível`,
    },
    {
      icon: ClockIcon,
      label: t`Atualização`,
      value:
        capabilities.requiresPolling && !capabilities.canUseWebhooks
          ? t`Polling, sem webhooks`
          : t`Tempo real`,
    },
    {
      icon: TagIcon,
      label: t`Categorias`,
      value: capabilities.supportsCategories ? t`Suportado` : t`Indisponível`,
    },
    {
      icon: ArrowRightLeftIcon,
      label: t`Centros de custo`,
      value: capabilities.supportsCostCenters ? t`Suportado` : t`Indisponível`,
    },
  ] as const
}

export const getContaAzulCapabilities = () =>
  [
    { icon: UsersIcon, label: t`Pessoas`, value: t`Clientes e terceiros` },
    {
      icon: ShoppingCartIcon,
      label: t`Comercial`,
      value: t`Orçamentos e vendas`,
    },
    {
      icon: ArrowRightLeftIcon,
      label: t`Financeiro`,
      value: t`Receber e pagar`,
    },
    { icon: ReceiptTextIcon, label: t`Fiscal`, value: t`NF-e e NFS-e` },
    { icon: PackageIcon, label: t`Catálogo`, value: t`Produtos e serviços` },
    { icon: FileCheckIcon, label: t`Documentos`, value: t`PDFs e XML` },
  ] as const satisfies ReadonlyArray<{
    icon: LucideIcon
    label: string
    value: string
  }>

export const getContaAzulScheduleRows = () =>
  [
    {
      key: 'paymentStatusPolling',
      label: t`Status do pagamento`,
      description: t`Recebíveis e parcelas em aberto.`,
    },
    {
      key: 'payables',
      label: t`Contas a pagar`,
      description: t`Obrigações e parcelas de fornecedores.`,
    },
    {
      key: 'fiscalDocuments',
      label: t`Documentos fiscais`,
      description: t`Notas e documentos remotos vinculados.`,
    },
    {
      key: 'protocols',
      label: t`Protocolos fiscais`,
      description: t`Andamento de protocolos consultáveis.`,
    },
    {
      key: 'driftChecks',
      label: t`Verificação de divergências`,
      description: t`Mudanças remotas em registros vinculados.`,
    },
  ] as const
