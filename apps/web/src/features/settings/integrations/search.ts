export type IntegrationsSearch = {
  contaAzulOAuth?: 'error'
  reason?: string
}

export function validateIntegrationsSearch(
  search: Record<string, unknown>,
): IntegrationsSearch {
  const { contaAzulOAuth, reason, ...rest } = search
  if (contaAzulOAuth !== 'error') {
    return rest
  }

  return {
    ...rest,
    contaAzulOAuth: 'error',
    ...(typeof reason === 'string' ? { reason } : {}),
  }
}

export function contaAzulOAuthErrorFromSearch(
  search: IntegrationsSearch,
): { reason: string | null } | null {
  return search.contaAzulOAuth === 'error'
    ? { reason: search.reason ?? null }
    : null
}
