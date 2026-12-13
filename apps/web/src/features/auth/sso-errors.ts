import { t } from '@lingui/core/macro'
import type { AuthStatus } from '@/components/auth-status-message'

type SsoErrorReason =
  | 'refused'
  | 'expired'
  | 'no-account'
  | 'not-linked'
  | 'provider'
  | 'unknown'

/**
 * Better Auth's (and the IdP's) error codes, by what the person can do about
 * them. The codes arrive as `?error=` on the sign-in page when an SSO sign-in
 * fails after the IdP; some are words with spaces ("signup disabled").
 */
const REASON_BY_CODE = new Map<string, SsoErrorReason>(
  Object.entries({
    // The IdP said no (OAuth 2.0 error codes).
    access_denied: 'refused',
    login_required: 'refused',
    consent_required: 'refused',
    interaction_required: 'refused',
    // The sign-in's state did not survive the round trip: too slow, another tab,
    // the back button, cookies blocked.
    state_mismatch: 'expired',
    state_not_found: 'expired',
    state_invalid: 'expired',
    invalid_state: 'expired',
    please_restart_the_process: 'expired',
    // The IdP knows the person, the laboratory does not (SSO never creates users).
    signup_disabled: 'no-account',
    email_not_found: 'no-account',
    user_not_found: 'no-account',
    unable_to_create_user: 'no-account',
    // An account exists but may not be joined to this provider.
    account_not_linked: 'not-linked',
    unable_to_link_account: 'not-linked',
    // The provider's configuration or answers are wrong.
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

/** What the sign-in page says when an SSO sign-in came back with `code`. */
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
