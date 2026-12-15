export type IntegrationsSearch = {
  contaAzulOAuth?: 'error'
  accountingOAuth?: 'connected' | 'error'
  provider?: string
  reason?: string
}

export type AccountingOAuthOutcome =
  | { result: 'connected'; provider: 'quickbooks_online' | 'xero' }
  | { result: 'error'; reason: string | null }

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

export function validateIntegrationsSearch(
  search: Record<string, unknown>,
): IntegrationsSearch {
  const { contaAzulOAuth, accountingOAuth, provider, reason, ...rest } = search
  return {
    ...rest,
    ...(contaAzulOAuth === 'error' ? { contaAzulOAuth: 'error' } : {}),
    ...(accountingOAuth === 'connected' || accountingOAuth === 'error'
      ? { accountingOAuth }
      : {}),
    ...(text(provider) ? { provider: text(provider) } : {}),
    ...(contaAzulOAuth === 'error' || accountingOAuth === 'error'
      ? text(reason)
        ? { reason: text(reason) }
        : {}
      : {}),
  }
}

export function contaAzulOAuthErrorFromSearch(
  search: IntegrationsSearch,
): { reason: string | null } | null {
  return search.contaAzulOAuth === 'error'
    ? { reason: search.reason ?? null }
    : null
}

export function accountingOAuthFromSearch(
  search: IntegrationsSearch,
): AccountingOAuthOutcome | null {
  if (search.accountingOAuth === 'connected') {
    const provider = search.provider
    return provider === 'quickbooks_online' || provider === 'xero'
      ? { result: 'connected', provider }
      : null
  }
  if (search.accountingOAuth === 'error') {
    return { result: 'error', reason: search.reason ?? null }
  }
  return null
}
