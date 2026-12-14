export type VerifiedIdentity = {
  userId: string | null
  activeOrganizationId: string | null
  verified: boolean
}

type SessionReadResult = {
  data?: {
    user?: { id?: string | null } | null
    session?: { activeOrganizationId?: string | null } | null
  } | null
  error?: unknown
}

export type UncachedSessionReader = () => Promise<SessionReadResult>

export async function verifyCloudIdentity(
  readUncachedSession: UncachedSessionReader,
): Promise<VerifiedIdentity> {
  try {
    const result = await readUncachedSession()

    if (result.error) return unverified()

    const userId = result.data?.user?.id ?? null
    if (!userId) return unverified()

    return {
      userId,
      activeOrganizationId: result.data?.session?.activeOrganizationId ?? null,
      verified: true,
    }
  } catch {
    return unverified()
  }
}

function unverified(): VerifiedIdentity {
  return { userId: null, activeOrganizationId: null, verified: false }
}

export function verificationAuthorizes(
  identity: VerifiedIdentity,
  requested: { userId: string; organizationId: string },
): boolean {
  if (!identity.verified) return false
  if (identity.userId !== requested.userId) return false

  return identity.activeOrganizationId === requested.organizationId
}
