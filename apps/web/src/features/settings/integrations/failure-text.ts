import { t } from '@lingui/core/macro'

import type { IntegrationFailure } from '@calibra-facil/contracts/integration-events'
import type { IntegrationDependencyWarningCode } from '@calibra-facil/shared'

function blockedReason(
  warning: IntegrationDependencyWarningCode | null,
): string {
  switch (warning) {
    case 'INTEGRATION_DISABLED':
      return t`A integração está desativada.`
    case 'VALIDATION_REQUIRED':
      return t`A conexão ainda não foi validada.`
    case 'REMOTE_CONFIG_MISSING':
      return t`Falta uma configuração no ERP para este tipo de registro.`
    case 'CUSTOMERS_NOT_SYNCED':
      return t`Há clientes que ainda não foram enviados ao ERP.`
    case 'SUPPLIERS_NOT_SYNCED':
      return t`Há fornecedores que ainda não foram enviados ao ERP.`
    case 'SERVICE_ORDERS_NOT_SYNCED':
      return t`Há ordens de serviço que ainda não foram enviadas ao ERP.`
    case 'CATALOG_NOT_ENABLED':
      return t`Há itens de catálogo sem vínculo no ERP.`
    case null:
      return t`A integração ainda não está pronta para este tipo de registro.`
  }
}

export function integrationFailureText(failure: IntegrationFailure): string {
  switch (failure.code) {
    case 'blocked':
      return blockedReason(failure.warning)
    case 'credentials_refused':
      return t`O ERP recusou as credenciais. Atualize-as e valide a conexão.`
    case 'reconnect_required':
      return t`O acesso expirou ou foi revogado. Reconecte a integração.`
    case 'oauth_refresh_failed':
      return t`Não foi possível renovar o acesso. Reconecte a integração.`
    case 'oauth_app_missing':
      return t`Nenhum aplicativo está cadastrado para esta integração. Cadastre o Client ID e o Client Secret e reconecte.`
    case 'oauth_app_changed':
      return t`O aplicativo da integração mudou. Reconecte a conta para continuar sincronizando.`
    case 'rate_limited':
      return t`O limite de chamadas foi atingido. A próxima execução tenta de novo.`
    case 'temporarily_blocked':
      return t`O ERP bloqueou as chamadas temporariamente (até 30 minutos).`
    case 'repeated_call':
      return t`O ERP recusou uma chamada repetida em menos de 60 segundos. A próxima execução refaz a chamada.`
    case 'api_not_enabled':
      return t`A API não está contratada ou ativa para este aplicativo.`
    case 'not_found':
      return t`O registro não foi encontrado no ERP.`
    case 'duplicate':
      return t`O registro já existe no ERP.`
    case 'rejected':
      return t`O ERP recusou os dados enviados.`
    case 'interrupted':
      return t`O ERP interrompeu a chamada. Confira o registro no ERP antes de reenviar.`
    case 'unavailable':
      return t`O ERP não respondeu ou está indisponível.`
    case 'invalid_response':
      return t`O ERP respondeu de forma inesperada.`
    case 'customer_not_synced':
      return t`O cliente ainda não foi enviado ao ERP.`
    case 'supplier_not_synced':
      return t`O fornecedor ainda não foi enviado ao ERP.`
    case 'record_incomplete':
      return t`O registro não tem o cliente ou o fornecedor vinculado.`
    case 'target_disabled':
      return t`Este tipo de registro está desativado na configuração da integração.`
    case 'target_unsupported':
      return t`Este ERP não aceita este tipo de registro.`
    case 'mapping_invalid':
      return t`O mapeamento de campos está incompleto ou inválido.`
    case 'currency_unsupported':
      return t`O ERP não aceita a moeda deste registro.`
    case 'queue_unavailable':
      return t`A sincronização não pôde ser colocada na fila. Tente de novo.`
    case 'unexpected':
      return t`Erro inesperado. O detalhe técnico ficou no registro do servidor.`
  }
}

export function integrationFailureDetail(
  failure: IntegrationFailure,
): string | null {
  if (failure.code === 'blocked') return null
  const status = failure.httpStatus
  const code = failure.providerCode
  if (status !== null && code !== null)
    return t`HTTP ${status} · código ${code}`
  if (status !== null) return t`HTTP ${status}`
  if (code !== null) return t`Código ${code}`
  return null
}

export function integrationProviderMessage(
  failure: IntegrationFailure | null,
): string | null {
  if (!failure || failure.code === 'blocked') return null
  return failure.providerMessage
}
