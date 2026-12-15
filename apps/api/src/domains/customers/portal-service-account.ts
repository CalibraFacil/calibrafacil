import { readAuthConfig } from "@calibra-facil/config";
import { db } from "@calibra-facil/db";
import { user } from "@calibra-facil/db/schema";
import { DomainError } from "../../lib/domain-errors";

export async function ensurePortalServiceUser(): Promise<{
  id: string;
  created: boolean;
}> {
  const userId = getPortalServiceUserId();
  const inserted = await db
    .insert(user)
    .values({
      id: userId,
      name: "Conta de serviço do portal",
      email: `${userId}@calibrafacil.invalid`,
      emailVerified: true,
    })
    .onConflictDoNothing()
    .returning();

  return { id: userId, created: inserted.length > 0 };
}

function getPortalServiceUserId(): string {
  const userId = readAuthConfig().portalServiceUserId;
  if (!userId) {
    throw new DomainError({
      code: "portal_service_user_not_configured",
      status: 500,
      message: "PORTAL_SERVICE_USER_ID nao configurado",
    });
  }
  return userId;
}
