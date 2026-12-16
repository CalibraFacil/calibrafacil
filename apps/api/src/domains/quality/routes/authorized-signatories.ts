import { createRouter } from "../../../server/router";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { orgDb } from "../../../lib/org-db";
import { conflict, invalid, notFound } from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";
import {
  authorizedSignatory,
  member,
  user,
  assetType,
} from "@calibra-facil/db/schema";
import { and, desc, eq, isNull } from "drizzle-orm";
import { SIGNATORY_MACHINE } from "@calibra-facil/schemas/machines";
import { calendarDayInputSchema } from "@calibra-facil/schemas";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";

import {
  memberTimeZone,
  withLabPermission,
  type AuthVariables,
} from "../../../middleware/permission";

const GrantSignatorySchema = z.object({
  userId: z.string().min(1),
  assetTypeId: z.number().int().positive().nullable().optional(),
  scopeDescription: z.string().max(500).optional(),
  title: z.string().trim().max(160).optional(),
  expiresAt: calendarDayInputSchema.optional(),
  notes: z.string().max(1000).optional(),
});

const UpdateSignatoryTitleSchema = z.object({
  title: z
    .string()
    .trim()
    .max(160)
    .transform((value) => value || null)
    .nullable(),
});

const RevokeSignatorySchema = z.object({
  reason: z.string().max(500).optional(),
});

export const authorizedSignatoriesRouter = createRouter<{
  Variables: AuthVariables;
}>()
  .get("/", ...withLabPermission({ competence: ["read"] }), async (c) => {
    const memberData = c.get("member");
    return await orgDb(memberData.organizationId).transaction(async (tx) => {
      const rows = await tx
        .select({
          id: authorizedSignatory.id,
          userId: authorizedSignatory.userId,
          userName: user.name,
          assetTypeId: authorizedSignatory.assetTypeId,
          assetTypeName: assetType.name,
          scopeDescription: authorizedSignatory.scopeDescription,
          title: authorizedSignatory.title,
          status: authorizedSignatory.status,
          authorizedAt: authorizedSignatory.authorizedAt,
          expiresAt: authorizedSignatory.expiresAt,
        })
        .from(authorizedSignatory)
        .leftJoin(user, eq(authorizedSignatory.userId, user.id))
        .leftJoin(assetType, eq(authorizedSignatory.assetTypeId, assetType.id))
        .where(
          and(
            eq(authorizedSignatory.organizationId, memberData.organizationId),
            isNull(authorizedSignatory.deletedAt),
          ),
        )
        .orderBy(desc(authorizedSignatory.authorizedAt));
      return c.json({ signatories: rows });
    });
  })

  .post(
    "/",
    ...withLabPermission({ competence: ["approve"] }),
    zValidator("json", GrantSignatorySchema),
    async (c) => {
      const memberData = c.get("member");
      const session = c.get("session");
      const input = c.req.valid("json");

      const created = await withOrg(
        memberData.organizationId,
        requestActor(c),
        async (ctx) => {
          const [targetMember] = await ctx.o
            .select({ id: member.id })
            .from(member)
            .where(
              and(
                eq(member.userId, input.userId),
                eq(member.organizationId, memberData.organizationId),
              ),
            )
            .limit(1);

          if (!targetMember) {
            throw invalid(
              "invalid_request",
              "Usuário não é membro da organização",
            );
          }

          const [row] = await ctx.o
            .insert(authorizedSignatory)
            .values({
              organizationId: memberData.organizationId,
              userId: input.userId,
              assetTypeId: input.assetTypeId ?? null,
              scopeDescription: input.scopeDescription ?? null,
              title: input.title || null,
              status: "ACTIVE",
              authorizedBy: session.user.id,
              expiresAt: calendarDateFromInput(
                input.expiresAt,
                memberTimeZone(memberData),
              ),
              notes: input.notes ?? null,
            })
            .returning();

          if (row) {
            await ctx.audit("authorizedSignatory", row.id, {
              action: "grant",
              changes: { status: { old: null, new: "ACTIVE" } },
            });
          }
          return row;
        },
      );

      return c.json({ signatory: created }, 201);
    },
  )

  .patch(
    "/:id",
    ...withLabPermission({ competence: ["approve"] }),
    zValidator("json", UpdateSignatoryTitleSchema),
    async (c) => {
      const memberData = c.get("member");
      const id = Number(c.req.param("id"));
      if (!Number.isInteger(id)) {
        throw invalid("invalid_request", "ID inválido");
      }
      const input = c.req.valid("json");

      const result = await withOrg(
        memberData.organizationId,
        requestActor(c),
        async (ctx) => {
          const [existing] = await ctx.o
            .select()
            .from(authorizedSignatory)
            .where(
              and(
                eq(authorizedSignatory.id, id),
                eq(
                  authorizedSignatory.organizationId,
                  memberData.organizationId,
                ),
                isNull(authorizedSignatory.deletedAt),
              ),
            )
            .limit(1);

          if (!existing) {
            throw notFound("not_found", "Signatário não encontrado");
          }
          if (existing.title === input.title) {
            return existing;
          }

          const [updated] = await ctx.o
            .update(authorizedSignatory)
            .set({ title: input.title })
            .where(
              and(
                eq(authorizedSignatory.id, id),
                eq(
                  authorizedSignatory.organizationId,
                  memberData.organizationId,
                ),
              ),
            )
            .returning();

          await ctx.audit("authorizedSignatory", id, {
            action: "update",
            changes: { title: { old: existing.title, new: input.title } },
          });

          return updated;
        },
      );

      return c.json({ signatory: result });
    },
  )

  .post(
    "/:id/revoke",
    ...withLabPermission({ competence: ["approve"] }),
    zValidator("json", RevokeSignatorySchema),
    async (c) => {
      const memberData = c.get("member");
      const session = c.get("session");
      const id = Number(c.req.param("id"));
      if (!Number.isInteger(id)) {
        throw invalid("invalid_request", "ID inválido");
      }
      const input = c.req.valid("json");

      const revoked = await withOrg(
        memberData.organizationId,
        requestActor(c),
        async (ctx) => {
          const [existing] = await ctx.o
            .select()
            .from(authorizedSignatory)
            .where(
              and(
                eq(authorizedSignatory.id, id),
                eq(
                  authorizedSignatory.organizationId,
                  memberData.organizationId,
                ),
                isNull(authorizedSignatory.deletedAt),
              ),
            )
            .limit(1);

          if (!existing) {
            throw notFound("not_found", "Signatário não encontrado");
          }
          if (!SIGNATORY_MACHINE.canTransition(existing.status, "revoke")) {
            throw conflict(
              "status_transition_conflict",
              "Signatário já revogado",
            );
          }

          const [updated] = await ctx.o
            .update(authorizedSignatory)
            .set({
              status: SIGNATORY_MACHINE.requireTargetOf(
                existing.status,
                "revoke",
              ),
              revokedBy: session.user.id,
              revokedAt: new Date(),
            })
            .where(
              and(
                eq(authorizedSignatory.id, id),
                eq(
                  authorizedSignatory.organizationId,
                  memberData.organizationId,
                ),
                eq(authorizedSignatory.status, existing.status),
              ),
            )
            .returning();
          if (!updated) {
            throw conflict(
              "status_transition_conflict",
              "Signatário já revogado",
            );
          }

          await ctx.audit("authorizedSignatory", id, {
            action: "revoke",
            changes: { status: { old: existing.status, new: "REVOKED" } },
            reason: input.reason || null,
          });

          return updated;
        },
      );

      return c.json({ signatory: revoked });
    },
  );
