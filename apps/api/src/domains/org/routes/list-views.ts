import {
  listViewEndpoints,
  type ListView,
  type ListViewKey,
} from "@calibra-facil/contracts";
import type { PermissionCheck } from "@calibra-facil/auth/access";
import { listView } from "@calibra-facil/db/schema";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";

import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { forbidden, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg, type OrgContext } from "../../../lib/org-context";
import {
  type AuthVariables,
  type MemberData,
  getEffectivePermissionRole,
  hasPermissionLocally,
  requireLabProtected,
  requireOrgType,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { createRouter } from "../../../server/router";

const PREFIX = "/api/list-views";
const MANAGE_LAB_VIEWS: PermissionCheck = { settings: ["update"] };

export const listViewsRouter = createRouter<{ Variables: AuthVariables }>();

const guards = [...requireLabProtected, requireOrgType("LAB")];

function canManageLabViews(member: Pick<MemberData, "role" | "unitRole">) {
  return hasPermissionLocally(
    getEffectivePermissionRole(member, MANAGE_LAB_VIEWS),
    MANAGE_LAB_VIEWS,
  );
}

type ListViewRow = typeof listView.$inferSelect;

function isListViewKey(value: string): value is ListViewKey {
  return listViewEndpoints.list.query.shape.list.options.some(
    (key) => key === value,
  );
}

function toListView(
  row: ListViewRow,
  userId: string,
  manageLab: boolean,
): ListView | null {
  if (!isListViewKey(row.listKey)) return null;
  const personal = row.ownerUserId !== null;
  return {
    id: row.id,
    listKey: row.listKey,
    name: row.name,
    params: row.params,
    scope: personal ? "personal" : "lab",
    position: row.position,
    canManage: personal ? row.ownerUserId === userId : manageLab,
  };
}

function listViewNotFound() {
  return notFound("list_view_not_found", "Visão não encontrada");
}

function labViewsForbidden() {
  return forbidden(
    "list_view_forbidden",
    "Só quem administra o laboratório altera as visões do laboratório",
  );
}

mount(
  listViewsRouter,
  PREFIX,
  listViewEndpoints.list,
  guards,
  async (c, { query }) => {
    const member = c.get("member");
    const userId = c.get("session").user.id;
    const manageLab = canManageLabViews(member);
    const rows = await withOrg(member.organizationId, requestActor(c), (ctx) =>
      ctx.o
        .select()
        .from(listView)
        .where(
          and(
            eq(listView.organizationId, member.organizationId),
            eq(listView.listKey, query.list),
            or(isNull(listView.ownerUserId), eq(listView.ownerUserId, userId)),
          ),
        )
        .orderBy(
          sql`${listView.ownerUserId} is not null`,
          asc(listView.position),
          asc(listView.createdAt),
        ),
    );
    return {
      data: rows.flatMap((row) => {
        const view = toListView(row, userId, manageLab);
        return view ? [view] : [];
      }),
      canManageLabViews: manageLab,
    };
  },
);

mount(
  listViewsRouter,
  PREFIX,
  listViewEndpoints.create,
  guards,
  async (c, { body }) => {
    const member = c.get("member");
    const userId = c.get("session").user.id;
    const manageLab = canManageLabViews(member);
    if (body.scope === "lab" && !manageLab) throw labViewsForbidden();
    const ownerUserId = body.scope === "personal" ? userId : null;
    const row = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [last] = await ctx.o
          .select({
            position: sql<number>`coalesce(max(${listView.position}), -1)`,
          })
          .from(listView)
          .where(
            and(
              eq(listView.organizationId, member.organizationId),
              eq(listView.listKey, body.listKey),
              ownerUserId === null
                ? isNull(listView.ownerUserId)
                : eq(listView.ownerUserId, ownerUserId),
            ),
          );
        const [inserted] = await ctx.o
          .insert(listView)
          .values({
            id: crypto.randomUUID(),
            organizationId: member.organizationId,
            listKey: body.listKey,
            name: body.name,
            params: body.params,
            ownerUserId,
            createdBy: userId,
            position: Number(last?.position ?? -1) + 1,
          })
          .returning();
        if (inserted && ownerUserId === null) {
          await writeOrganizationAuditEvent(
            {
              organizationId: member.organizationId,
              actorUserId: userId,
              actorMemberId: member.id,
              action: "list_view.created",
              entityType: "list_view",
              entityId: inserted.id,
              details: { listKey: body.listKey, name: body.name },
            },
            ctx.o,
          );
        }
        return inserted;
      },
    );
    const view = row ? toListView(row, userId, manageLab) : null;
    if (!view) throw listViewNotFound();
    return view;
  },
);

async function editableRow(
  ctx: OrgContext,
  organizationId: string,
  id: string,
  userId: string,
  manageLab: boolean,
) {
  const [row] = await ctx.o
    .select()
    .from(listView)
    .where(
      and(eq(listView.organizationId, organizationId), eq(listView.id, id)),
    )
    .for("update");
  if (!row) throw listViewNotFound();
  if (row.ownerUserId !== null && row.ownerUserId !== userId) {
    throw listViewNotFound();
  }
  if (row.ownerUserId === null && !manageLab) throw labViewsForbidden();
  return row;
}

mount(
  listViewsRouter,
  PREFIX,
  listViewEndpoints.update,
  guards,
  async (c, { params, body }) => {
    const member = c.get("member");
    const userId = c.get("session").user.id;
    const manageLab = canManageLabViews(member);
    const row = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const current = await editableRow(
          ctx,
          member.organizationId,
          params.id,
          userId,
          manageLab,
        );
        const [updated] = await ctx.o
          .update(listView)
          .set({
            ...(body.name === undefined ? {} : { name: body.name }),
            ...(body.params === undefined ? {} : { params: body.params }),
          })
          .where(
            and(
              eq(listView.organizationId, member.organizationId),
              eq(listView.id, current.id),
            ),
          )
          .returning();
        if (updated && current.ownerUserId === null) {
          await writeOrganizationAuditEvent(
            {
              organizationId: member.organizationId,
              actorUserId: userId,
              actorMemberId: member.id,
              action: "list_view.updated",
              entityType: "list_view",
              entityId: current.id,
              details: {
                listKey: current.listKey,
                name: updated.name,
                previousName: current.name,
                paramsChanged: body.params !== undefined,
              },
            },
            ctx.o,
          );
        }
        return updated;
      },
    );
    const view = row ? toListView(row, userId, manageLab) : null;
    if (!view) throw listViewNotFound();
    return view;
  },
);

mount(
  listViewsRouter,
  PREFIX,
  listViewEndpoints.remove,
  guards,
  async (c, { params }) => {
    const member = c.get("member");
    const userId = c.get("session").user.id;
    const manageLab = canManageLabViews(member);
    await withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const current = await editableRow(
        ctx,
        member.organizationId,
        params.id,
        userId,
        manageLab,
      );
      await ctx.o
        .delete(listView)
        .where(
          and(
            eq(listView.organizationId, member.organizationId),
            eq(listView.id, current.id),
          ),
        );
      if (current.ownerUserId === null) {
        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: userId,
            actorMemberId: member.id,
            action: "list_view.deleted",
            entityType: "list_view",
            entityId: current.id,
            details: { listKey: current.listKey, name: current.name },
          },
          ctx.o,
        );
      }
    });
    return c.body(null, 204);
  },
);
