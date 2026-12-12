/**
 * The `?technician=me` filter of the jobs and service-order lists: only the
 * records assigned to the signed-in user (the technician's own queues in Meu
 * trabalho, spec §2.4). The URL carries `me`, never a user id, so a link
 * means the same thing for whoever opens it; the page resolves it to the
 * session user and passes `technicianId` to the list read the API already
 * filters by.
 */
const TECHNICIAN_SCOPES = ['me'] as const

export type TechnicianScope = (typeof TECHNICIAN_SCOPES)[number]

function technicianScopeFrom(value: unknown): TechnicianScope | undefined {
  return TECHNICIAN_SCOPES.find((scope) => scope === value)
}

/** The scope a list URL carries (`undefined` = everyone's records). */
export function technicianScopeFromUrl(url?: URL): TechnicianScope | undefined {
  return technicianScopeFrom(url?.searchParams.get('technician'))
}

/**
 * Route `validateSearch` step: keeps every other key untouched (the lists read
 * their own filters from the URL) and drops a `technician` value it does not
 * know, so a stale or hand-edited link opens the unscoped list.
 */
export function validateTechnicianSearch<T extends Record<string, unknown>>(
  search: T,
): Omit<T, 'technician'> & { technician?: TechnicianScope } {
  const { technician, ...rest } = search
  const scope = technicianScopeFrom(technician)
  return scope ? { ...rest, technician: scope } : rest
}

/**
 * The user id a scope stands for. `undefined` while the session loads: the
 * page then waits rather than briefly showing everyone's records.
 */
export function technicianIdForScope(
  scope: TechnicianScope | undefined,
  sessionUserId: string | undefined,
): { ready: boolean; technicianId?: string } {
  if (!scope) return { ready: true }
  return sessionUserId
    ? { ready: true, technicianId: sessionUserId }
    : { ready: false }
}
