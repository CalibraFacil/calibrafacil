import { readAuthConfig } from "@calibra-facil/config";
import { db } from "@calibra-facil/db";
import { user } from "@calibra-facil/db/schema";
import { PortalServiceAccountError } from "../../lib/portal-service-account-error";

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
    throw new PortalServiceAccountError(
      "PORTAL_SERVICE_USER_ID nao configurado",
      500,
      "PORTAL_SERVICE_USER_NOT_CONFIGURED",
    );
  }
  return userId;
}
