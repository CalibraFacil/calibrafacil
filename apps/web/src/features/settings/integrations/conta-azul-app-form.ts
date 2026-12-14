import { t } from '@lingui/core/macro'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import {
  ContaAzulAppCredentialsSchema,
  type ContaAzulAppCredentialsInput,
} from '@calibra-facil/schemas'

import type { ContaAzulAppSaveResponse } from '@/features/settings/types'

export const CONTA_AZUL_DEVELOPER_PORTAL_URL =
  'https://developers-portal.contaazul.com/'

export type ContaAzulAppDraft = {
  clientId: string
  clientSecret: string
}

export const emptyContaAzulAppDraft: ContaAzulAppDraft = {
  clientId: '',
  clientSecret: '',
}

export type ContaAzulAppDraftErrors = Partial<
  Record<keyof ContaAzulAppDraft, string>
>

export function parseContaAzulAppDraft(
  draft: ContaAzulAppDraft,
):
  | { ok: true; value: ContaAzulAppCredentialsInput }
  | { ok: false; errors: ContaAzulAppDraftErrors } {
  const result = ContaAzulAppCredentialsSchema.safeParse(draft)
  if (result.success) {
    return { ok: true, value: result.data }
  }

  const errors: ContaAzulAppDraftErrors = {}
  for (const issue of result.error.issues) {
    const field = issue.path[0]
    if ((field === 'clientId' || field === 'clientSecret') && !errors[field]) {
      errors[field] = translateUiText(issue.message)
    }
  }
  return { ok: false, errors }
}

export function contaAzulAppSavedMessage(
  check: ContaAzulAppSaveResponse['check'],
) {
  return check === 'accepted'
    ? t`Aplicativo salvo e confirmado pelo Conta Azul.`
    : t`Aplicativo salvo. O Conta Azul não respondeu à verificação agora; a conexão vai confirmar as credenciais.`
}

export function contaAzulOAuthErrorMessage(reason: string | null) {
  switch (reason) {
    case 'invalid_state':
      return t`O pedido de conexão expirou ou não é mais válido. Clique em Conectar de novo.`
    case 'exchange_failed':
      return t`O Conta Azul não aceitou a autorização. Confira se a URL de redirecionamento do aplicativo é exatamente a mostrada aqui e conecte de novo.`
    case 'app_missing':
      return t`Nenhum aplicativo Conta Azul configurado. Cadastre o Client ID e o Client Secret abaixo.`
    case 'scope_taken':
      return t`Outra integração ativa já envia as cobranças dessa unidade, então esta conta Conta Azul não foi salva. Desative a outra integração ou escolha outra unidade e conecte de novo.`
    default:
      return t`Não foi possível conectar o Conta Azul. Tente de novo.`
  }
}
