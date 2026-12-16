import { plural, t } from '@lingui/core/macro'

import type {
  IntegrationEventContent,
  IntegrationPollKind,
} from '@calibra-facil/contracts/integration-events'
import type {
  IntegrationProvider,
  IntegrationSyncTarget,
} from '@calibra-facil/shared'
import { formatCnpj } from '@calibra-facil/shared/cnpj'
import { formatNumber } from '@calibra-facil/shared/format'
import { integrationTargetMeta } from '@/features/settings/integrations-model'

function integrationProviderName(provider: IntegrationProvider): string {
  switch (provider) {
    case 'conta_azul':
      return 'Conta Azul'
    case 'omie':
      return 'Omie'
    case 'generic_http':
      return t`Conector HTTP genérico`
  }
}

function pollName(poll: IntegrationPollKind): string {
  switch (poll) {
    case 'paymentStatusPolling':
      return t`Consulta de recebimentos`
    case 'payables':
      return t`Consulta de contas a pagar`
    case 'fiscalDocuments':
      return t`Consulta de notas fiscais`
    case 'protocols':
      return t`Consulta de protocolos`
    case 'driftChecks':
      return t`Verificação de divergências`
    case 'productStock':
      return t`Consulta de estoque de produtos`
  }
}

function targetName(target: IntegrationSyncTarget): string {
  return integrationTargetMeta(target).label
}

export function integrationEventText(content: IntegrationEventContent): string {
  switch (content.key) {
    case 'integration_created': {
      const provider = integrationProviderName(content.provider)
      return t`Integração criada (${provider}).`
    }
    case 'integration_updated':
      return t`Integração atualizada.`
    case 'integration_enabled':
      return t`Integração ativada.`
    case 'integration_disabled':
      return t`Integração desativada.`
    case 'integration_unit_changed': {
      const unitName = content.unitName
      return unitName === null
        ? t`A integração passou a valer para todas as unidades.`
        : t`A integração passou a valer só para a unidade ${unitName}.`
    }
    case 'connection_validated':
      return t`Conexão validada.`
    case 'connection_validation_failed':
      return t`A validação da conexão falhou.`
    case 'schedule_updated': {
      const target = targetName(content.target)
      if (!content.scheduled)
        return t`${target}: sincronização agendada desligada.`
      return content.frequency === 'weekly'
        ? t`${target}: sincronização agendada toda semana.`
        : t`${target}: sincronização agendada todo dia.`
    }
    case 'provider_connected': {
      const provider = integrationProviderName(content.provider)
      const company = content.companyName
      return company === null
        ? t`Conta conectada: ${provider}.`
        : t`Conta conectada: ${provider}, empresa ${company}.`
    }
    case 'provider_disconnected': {
      const provider = integrationProviderName(content.provider)
      return t`Conta desconectada: ${provider}.`
    }
    case 'provider_config_updated': {
      const provider = integrationProviderName(content.provider)
      return t`Configuração atualizada: ${provider}.`
    }
    case 'oauth_token_refreshed':
      return t`Acesso renovado automaticamente.`
    case 'oauth_refresh_failed':
      return t`Não foi possível renovar o acesso.`
    case 'action_required': {
      const provider = integrationProviderName(content.provider)
      return t`${provider} precisa de atenção.`
    }
    case 'company_mismatch': {
      const units = content.units
        .map((unit) =>
          unit.taxId ? `${unit.name} (${formatCnpj(unit.taxId)})` : unit.name,
        )
        .join(', ')
      const account = content.accountTaxId
        ? formatCnpj(content.accountTaxId)
        : ''
      return t`A conta conectada é do CNPJ ${account}, diferente do CNPJ de ${units}. As cobranças dessas unidades seriam lançadas na empresa errada: conecte a conta da empresa certa ou limite esta integração à unidade desse CNPJ.`
    }
    case 'sync_requested': {
      const target = targetName(content.target)
      switch (content.trigger) {
        case 'manual':
          return t`${target}: sincronização solicitada.`
        case 'scheduled':
          return t`${target}: sincronização agendada iniciada.`
        case 'retry':
          return t`${target}: reprocessamento solicitado.`
      }
    }
    case 'sync_completed': {
      const target = targetName(content.target)
      const succeeded = formatNumber(content.successCount)
      const processed = formatNumber(content.processedCount)
      return content.errorCount === 0
        ? t`${target}: sincronização concluída, ${succeeded} de ${processed} com sucesso.`
        : t`${target}: sincronização concluída com falhas, ${succeeded} de ${processed} com sucesso.`
    }
    case 'sync_record_failed': {
      const target = targetName(content.target)
      const record = content.recordId
      return t`${target}: o registro ${record} não foi enviado.`
    }
    case 'sync_blocked': {
      const target = targetName(content.target)
      return t`${target}: sincronização bloqueada.`
    }
    case 'sync_failed': {
      const target = targetName(content.target)
      return t`${target}: a sincronização falhou.`
    }
    case 'poll_started': {
      const poll = pollName(content.poll)
      return t`${poll}: execução agendada iniciada.`
    }
    case 'poll_completed': {
      const poll = pollName(content.poll)
      const read = formatNumber(content.processedCount)
      const updated = formatNumber(content.updatedCount)
      return content.warningCount === 0
        ? t`${poll}: concluída. Lidos: ${read} · atualizados: ${updated}.`
        : t`${poll}: concluída com avisos. Lidos: ${read} · atualizados: ${updated}.`
    }
    case 'poll_failed': {
      const poll = pollName(content.poll)
      return t`${poll}: a consulta falhou.`
    }
    case 'poll_skipped': {
      const poll = pollName(content.poll)
      return content.reason === 'disabled'
        ? t`${poll}: não executada, está desativada.`
        : t`${poll}: não executada, a anterior ainda está em andamento.`
    }
    case 'mdfe_link_completed': {
      return plural(content.accessKeyCount, {
        0: 'MDF-e vinculado a 0 notas fiscais.',
        one: 'MDF-e vinculado a # nota fiscal.',
        other: 'MDF-e vinculado a # notas fiscais.',
      })
    }
    case 'mdfe_link_failed':
      return t`O vínculo do MDF-e falhou.`
    case 'stock_adjustment_sent': {
      const quantity = formatNumber(content.quantity)
      return t`Ajuste de estoque enviado: quantidade ${quantity}.`
    }
    case 'customer_sent_before_billing':
      return t`Cliente enviado ao ERP antes do faturamento.`
    case 'document_exported': {
      const document = content.documentNumber
      return t`Documento financeiro ${document} exportado.`
    }
    case 'document_export_failed': {
      const document = content.documentNumber
      return t`O documento financeiro ${document} não foi exportado.`
    }
  }
}
