import { createRouter } from "../../../server/router";
import { mount } from "../../../lib/endpoint-mount";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  PORTAL_NOTIFICATION_TYPES,
} from "@calibra-facil/schemas";
import { requirePortalLabScope } from "../portal-lab-scope";
import { notificationPreference } from "@calibra-facil/db/schema";
import { type ServerShape } from "@calibra-facil/contracts";
import {
  portalNotificationEndpoints,
  type PortalNotificationPreferencesResponse,
} from "@calibra-facil/contracts/portal-client";
import { eq } from "drizzle-orm";
import {
  requirePortalProtected,
  type AuthVariables,
} from "../../../middleware/permission";
import { type R2Env } from "../../../lib/storage";
import { orgDb } from "../../../lib/org-db";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";

type PortalPreferenceChannels = { inApp: boolean; email: boolean };

function portalPreferencesPayload(
  stored:
    | {
        preferences: Record<string, PortalPreferenceChannels | undefined>;
        emailEnabled: boolean;
        digestFrequency: "NONE" | "DAILY" | "WEEKLY";
      }
    | undefined,
) {
  const preferences: Record<string, PortalPreferenceChannels> = {};
  for (const type of PORTAL_NOTIFICATION_TYPES) {
    preferences[type] = stored?.preferences[type] ?? {
      inApp: true,
      email: true,
    };
  }
  return {
    digestFrequency: stored?.digestFrequency ?? "NONE",
    emailEnabled: stored?.emailEnabled ?? true,
    preferences,
  };
}

const PREFIX = "/api/portal";

export const portalPreferencesRouter = createRouter<{
  Variables: AuthVariables;
  Bindings: R2Env;
}>();

mount(
  portalPreferencesRouter,
  PREFIX,
  portalNotificationEndpoints.preferences,
  [...requirePortalProtected],
  async (c) => {
    const session = c.get("session");
    await requirePortalLabScope(c);

    const [prefs] = await orgDb(
      c.get("portalAccess").labOrganizationId,
    ).transaction((o) =>
      o
        .select({
          preferences: notificationPreference.preferences,
          emailEnabled: notificationPreference.emailEnabled,
          digestFrequency: notificationPreference.digestFrequency,
        })
        .from(notificationPreference)
        .where(eq(notificationPreference.userId, session.user.id))
        .limit(1),
    );

    return portalPreferencesPayload(prefs);
  },
);

mount(
  portalPreferencesRouter,
  PREFIX,
  portalNotificationEndpoints.updatePreferences,
  [...requirePortalProtected],
  async (c, { body }) => {
    const session = c.get("session");
    await requirePortalLabScope(c);

    const input = body;

    const result = await withOrg(
      c.get("portalAccess").labOrganizationId,
      requestActor(c),
      async (ctx) => {
        const [existing] = await ctx.o
          .select({
            preferences: notificationPreference.preferences,
            emailEnabled: notificationPreference.emailEnabled,
            digestFrequency: notificationPreference.digestFrequency,
          })
          .from(notificationPreference)
          .where(eq(notificationPreference.userId, session.user.id))
          .limit(1);

        const mergedPreferences = {
          ...(existing?.preferences ?? DEFAULT_NOTIFICATION_PREFERENCES),
          ...input.preferences,
        };
        const merged = {
          preferences: mergedPreferences,
          emailEnabled: input.emailEnabled ?? existing?.emailEnabled ?? true,
          digestFrequency:
            input.digestFrequency ?? existing?.digestFrequency ?? "NONE",
        };

        await ctx.o
          .insert(notificationPreference)
          .values({ userId: session.user.id, ...merged })
          .onConflictDoUpdate({
            target: notificationPreference.userId,
            set: merged,
          });

        return portalPreferencesPayload(
          merged,
        ) satisfies ServerShape<PortalNotificationPreferencesResponse>;
      },
    );
    return result;
  },
);
