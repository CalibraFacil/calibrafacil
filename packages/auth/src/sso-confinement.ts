import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
} from "better-auth/api";
import { getSystemDb } from "@calibra-facil/db";
import { organization, ssoProvider } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { toRecord } from "@calibra-facil/shared/record";

export const SSO_SESSION_CONFINED = "sso_session_confined";

const SSO_CALLBACK_PATHS = new Set([
  "/sso/callback/:providerId",
  "/sso/callback",
]);

function callbackProviderId(context: unknown): string | null {
  const record = toRecord(context);
  const path = record.path;
  if (typeof path !== "string" || !SSO_CALLBACK_PATHS.has(path)) return null;
  const providerId = toRecord(record.params).providerId;
  return typeof providerId === "string" && providerId ? providerId : null;
}

export async function ssoOrganizationForSessionContext(
  context: unknown,
): Promise<string | null> {
  const providerId = callbackProviderId(context);
  if (!providerId) return null;
  const [provider] = await getSystemDb()
    .select({ organizationId: ssoProvider.organizationId })
    .from(ssoProvider)
    .where(eq(ssoProvider.providerId, providerId))
    .limit(1);
  return provider?.organizationId ?? null;
}

async function requestedOrganizationId(body: unknown): Promise<string | null> {
  const record = toRecord(body);
  if (typeof record.organizationId === "string") return record.organizationId;
  if (typeof record.organizationSlug === "string") {
    const [row] = await getSystemDb()
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, record.organizationSlug))
      .limit(1);
    return row?.id ?? "";
  }
  return null;
}

export function sessionSsoOrganizationId(session: unknown): string | null {
  const value = toRecord(toRecord(session).session).ssoOrganizationId;
  return typeof value === "string" && value ? value : null;
}

export function ssoConfinementPlugin() {
  return {
    id: "sso-confinement",
    hooks: {
      before: [
        {
          matcher: (context: { path?: string }) =>
            context.path === "/organization/set-active",
          handler: createAuthMiddleware(async (ctx) => {
            const confinedTo = sessionSsoOrganizationId(
              await getSessionFromCtx(ctx),
            );
            if (!confinedTo) return;
            const requested = await requestedOrganizationId(ctx.body);
            if (requested !== confinedTo) {
              throw new APIError("FORBIDDEN", {
                message: SSO_SESSION_CONFINED,
              });
            }
          }),
        },
      ],
    },
  };
}
