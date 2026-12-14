import { t } from '@lingui/core/macro'
import type { AuthStatus } from '@/components/auth-status-message'

type SsoErrorReason =
  | 'refused'
  | 'expired'
  | 'no-account'
  | 'not-linked'
  | 'provider'
  | 'unknown'

const REASON_BY_CODE = new Map<string, SsoErrorReason>(
  Object.entries({
    access_denied: 'refused',
    login_required: 'refused',
    consent_required: 'refused',
    interaction_required: 'refused',
    state_mismatch: 'expired',
    state_not_found: 'expired',
    state_invalid: 'expired',
    invalid_state: 'expired',
    please_restart_the_process: 'expired',
    signup_disabled: 'no-account',
    email_not_found: 'no-account',
    user_not_found: 'no-account',
    unable_to_create_user: 'no-account',
    account_not_linked: 'not-linked',
    unable_to_link_account: 'not-linked',
    invalid_provider: 'provider',
    discovery_failed: 'provider',
    oauth_provider_not_found: 'provider',
    invalid_code: 'provider',
    issuer_mismatch: 'provider',
    issuer_missing: 'provider',
    unable_to_get_user_info: 'provider',
  } satisfies Record<string, SsoErrorReason>),
)

function ssoErrorReason(code: string): SsoErrorReason {
  const normalized = code
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
  return REASON_BY_CODE.get(normalized) ?? 'unknown'
}

export function ssoErrorStatus(code: string): AuthStatus {
  switch (ssoErrorReason(code)) {
    case 'refused':
      return {
        tone: 'error',
        title: t`O provedor de identidade recusou o acesso`,
        description: t`Se foi engano, tente de novo ou fale com quem administra o provedor no seu laboratório.`,
      }
    case 'expired':
      return {
        tone: 'error',
        title: t`O login por SSO expirou`,
        description: t`Comece de novo nesta aba. Se acontecer outra vez, confira se o navegador aceita cookies deste site.`,
      }
    case 'no-account':
      return {
        tone: 'error',
        title: t`Não há conta no laboratório para este e-mail`,
        description: t`O SSO não cria contas. Peça um convite ao administrador do laboratório.`,
      }
    case 'not-linked':
      return {
        tone: 'error',
        title: t`Sua conta não pôde ser ligada a este provedor`,
        description: t`Entre com código ou passkey e fale com o administrador do laboratório.`,
      }
    case 'provider':
      return {
        tone: 'error',
        title: t`O provedor de identidade não está configurado corretamente`,
        description: t`Entre com código ou passkey e avise o administrador do laboratório.`,
      }
    case 'unknown':
      return {
        tone: 'error',
        title: t`Não foi possível entrar com SSO`,
        description: t`Tente de novo ou entre com código ou passkey.`,
      }
  }
}
