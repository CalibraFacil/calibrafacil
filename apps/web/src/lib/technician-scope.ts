const TECHNICIAN_SCOPES = ['me'] as const

export type TechnicianScope = (typeof TECHNICIAN_SCOPES)[number]

function technicianScopeFrom(value: unknown): TechnicianScope | undefined {
  return TECHNICIAN_SCOPES.find((scope) => scope === value)
}

export function technicianScopeFromUrl(url?: URL): TechnicianScope | undefined {
  return technicianScopeFrom(url?.searchParams.get('technician'))
}

export function validateTechnicianSearch<T extends Record<string, unknown>>(
  search: T,
): Omit<T, 'technician'> & { technician?: TechnicianScope } {
  const { technician, ...rest } = search
  const scope = technicianScopeFrom(technician)
  return scope ? { ...rest, technician: scope } : rest
}

export function technicianIdForScope(
  scope: TechnicianScope | undefined,
  sessionUserId: string | undefined,
): { ready: boolean; technicianId?: string } {
  if (!scope) return { ready: true }
  return sessionUserId
    ? { ready: true, technicianId: sessionUserId }
    : { ready: false }
}
