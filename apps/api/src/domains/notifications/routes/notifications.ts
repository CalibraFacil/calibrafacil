import { createRouter } from "../../../server/router";
import { notificationEndpoints } from "@calibra-facil/contracts";
import { isLabNotificationContent } from "@calibra-facil/contracts/notification-content";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  ListNotificationsQuerySchema,
  MarkNotificationsReadSchema,
  UpdateNotificationPreferencesSchema,
} from "@calibra-facil/schemas";
import { zValidator } from "@hono/zod-validator";
import {
  notification,
  notificationPreference,
  type NotificationPreferenceMap,
} from "@calibra-facil/db/schema";
import {
  withLabPermission,
  requireLabProtected,
  type AuthVariables,
} from "../../../middleware/permission";
import { eq, and, desc, count, inArray, sql } from "drizzle-orm";

import { invalid, notFound } from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { requestActor } from "../../../middleware/request-actor";

const PREFIX = "/api/notifications";

export const notificationsRouter = createRouter<{ Variables: AuthVariables }>();

mount(
  notificationsRouter,
  PREFIX,
  notificationEndpoints.listRecent,
  [...requireLabProtected],
  async (c, { query }) => {
    const session = c.get("session");
    const member = c.get("member");
    const { page, limit, status, type, priority } = query;
    const offset = (page - 1) * limit;

    const conditions = [
      eq(notification.recipientUserId, session.user.id),
      eq(notification.organizationId, member.organizationId),
    ];

    if (status) {
      conditions.push(eq(notification.status, status));
    }

    if (type) {
      conditions.push(eq(notification.type, type));
    }

    if (priority) {
      conditions.push(eq(notification.priority, priority));
    }

    const whereCondition = and(...conditions);

    const [countResult] = await orgDb(member.organizationId).transaction((o) =>
      o.select({ total: count() }).from(notification).where(whereCondition),
    );

    const notifications = await orgDb(member.organizationId).transaction((o) =>
      o
        .select()
        .from(notification)
        .where(whereCondition)
        .orderBy(desc(notification.createdAt))
        .limit(limit)
        .offset(offset),
    );

    return {
      data: notifications.flatMap(({ content, ...row }) =>
        isLabNotificationContent(content) ? [{ ...row, content }] : [],
      ),
      pagination: {
        page,
        limit,
        total: countResult?.total ?? 0,
        totalPages: Math.ceil((countResult?.total ?? 0) / limit),
      },
    };
  },
);

mount(
  notificationsRouter,
  PREFIX,
  notificationEndpoints.getUnreadCount,
  [...requireLabProtected],
  async (c) => {
    const session = c.get("session");
    const member = c.get("member");

    const [result] = await orgDb(member.organizationId).transaction((o) =>
      o
        .select({ count: count() })
        .from(notification)
        .where(
          and(
            eq(notification.recipientUserId, session.user.id),
            eq(notification.organizationId, member.organizationId),
            eq(notification.status, "UNREAD"),
          ),
        ),
    );

    return { count: result?.count ?? 0 };
  },
);

mount(
  notificationsRouter,
  PREFIX,
  notificationEndpoints.markRead,
  [...requireLabProtected],
  async (c, { body }) => {
    const session = c.get("session");
    const member = c.get("member");
    const { notificationIds } = body;

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      (ctx) =>
        ctx.o
          .update(notification)
          .set({
            status: "READ",
            readAt: new Date(),
          })
          .where(
            and(
              inArray(notification.id, notificationIds),
              eq(notification.recipientUserId, session.user.id),
              eq(notification.organizationId, member.organizationId),
              eq(notification.status, "UNREAD"),
            ),
          )
          .returning(),
    );

    return {
      message: `${updated.length} notificacao(oes) marcada(s) como lida(s)`,
      updatedIds: updated.map((n) => n.id),
    };
  },
);

mount(
  notificationsRouter,
  PREFIX,
  notificationEndpoints.markAllRead,
  [...requireLabProtected],
  async (c) => {
    const session = c.get("session");
    const member = c.get("member");

    const updated = await withOrg(
      member.organizationId,
      requestActor(c),
      (ctx) =>
        ctx.o
          .update(notification)
          .set({
            status: "READ",
            readAt: new Date(),
          })
          .where(
            and(
              eq(notification.recipientUserId, session.user.id),
              eq(notification.organizationId, member.organizationId),
              eq(notification.status, "UNREAD"),
            ),
          )
          .returning(),
    );

    return {
      message: `${updated.length} notificacao(oes) marcada(s) como lida(s)`,
      count: updated.length,
    };
  },
);

notificationsRouter.delete("/:id", ...requireLabProtected, async (c) => {
  const session = c.get("session");
  const member = c.get("member");
  const id = parseInt(c.req.param("id"), 10);

  if (isNaN(id)) {
    throw invalid("invalid_request", "ID inválido");
  }

  const [updated] = await withOrg(
    member.organizationId,
    requestActor(c),
    (ctx) =>
      ctx.o
        .update(notification)
        .set({ status: "ARCHIVED" })
        .where(
          and(
            eq(notification.id, id),
            eq(notification.recipientUserId, session.user.id),
            eq(notification.organizationId, member.organizationId),
          ),
        )
        .returning(),
  );

  if (!updated) {
    throw notFound("notification_not_found", "Notificação não encontrada");
  }

  return c.json({ message: "Notificação arquivada", data: updated });
});

mount(
  notificationsRouter,
  PREFIX,
  notificationEndpoints.getPreferences,
  [...requireLabProtected],
  async (c) => {
    const session = c.get("session");
    const member = c.get("member");

    const [prefs] = await orgDb(member.organizationId).transaction((o) =>
      o
        .select()
        .from(notificationPreference)
        .where(eq(notificationPreference.userId, session.user.id))
        .limit(1),
    );

    if (!prefs) {
      return {
        preferences: DEFAULT_NOTIFICATION_PREFERENCES,
        emailEnabled: true,
        notifySelfActions: false,
        digestFrequency: "NONE" as const,
      };
    }

    return {
      preferences: prefs.preferences,
      emailEnabled: prefs.emailEnabled,
      notifySelfActions: prefs.notifySelfActions,
      digestFrequency: prefs.digestFrequency,
    };
  },
);

mount(
  notificationsRouter,
  PREFIX,
  notificationEndpoints.updatePreferences,
  [...requireLabProtected],
  async (c, { body }) => {
    const session = c.get("session");
    const member = c.get("member");
    const input = body;

    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const [existing] = await ctx.o
        .select()
        .from(notificationPreference)
        .where(eq(notificationPreference.userId, session.user.id))
        .limit(1);

      if (existing) {
        const updateData: Record<string, unknown> = {};

        if (input.preferences !== undefined) {
          updateData.preferences = {
            ...existing.preferences,
            ...input.preferences,
          };
        }

        if (input.emailEnabled !== undefined) {
          updateData.emailEnabled = input.emailEnabled;
        }

        if (input.notifySelfActions !== undefined) {
          updateData.notifySelfActions = input.notifySelfActions;
        }

        if (input.digestFrequency !== undefined) {
          updateData.digestFrequency = input.digestFrequency;
        }

        const [updated] = await ctx.o
          .update(notificationPreference)
          .set(updateData)
          .where(eq(notificationPreference.userId, session.user.id))
          .returning();

        if (!updated) {
          throw new Error("Erro ao atualizar preferencias");
        }

        return {
          message: "Preferencias atualizadas",
          preferences: updated.preferences,
          emailEnabled: updated.emailEnabled,
          notifySelfActions: updated.notifySelfActions,
          digestFrequency: updated.digestFrequency,
        };
      }

      const [created] = await ctx.o
        .insert(notificationPreference)
        .values({
          userId: session.user.id,
          preferences: input.preferences ?? DEFAULT_NOTIFICATION_PREFERENCES,
          emailEnabled: input.emailEnabled ?? true,
          notifySelfActions: input.notifySelfActions ?? false,
          digestFrequency: input.digestFrequency ?? "NONE",
        })
        .returning();

      if (!created) {
        throw new Error("Erro ao criar preferencias");
      }

      return {
        message: "Preferencias criadas",
        preferences: created.preferences,
        emailEnabled: created.emailEnabled,
        notifySelfActions: created.notifySelfActions,
        digestFrequency: created.digestFrequency,
      };
    });
  },
);
