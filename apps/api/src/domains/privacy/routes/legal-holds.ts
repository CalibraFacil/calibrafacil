import { privacyEndpoints } from "@calibra-facil/contracts";
import { legalHold } from "@calibra-facil/db/schema";
import { LEGAL_HOLD_MACHINE } from "@calibra-facil/schemas/machines";
import { and, desc, eq } from "drizzle-orm";

import { createRouter } from "../../../server/router";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { conflict, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import type { AuthVariables } from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { assertHoldSubjectExists, holdDtos } from "../legal-holds";

const PREFIX = "/api/privacy";

export const legalHoldsRouter = createRouter<{
  Variables: AuthVariables;
}>();

mount(
  legalHoldsRouter,
  PREFIX,
  privacyEndpoints.legalHolds,
  async (c, { query }) => {
    const organizationId = c.get("member").organizationId;
    return orgDb(organizationId).transaction(async (o) => {
      const rows = await o
        .select()
        .from(legalHold)
        .where(
          and(
            query.subjectKind
              ? eq(legalHold.subjectKind, query.subjectKind)
              : undefined,
            query.subjectId
              ? eq(legalHold.subjectId, query.subjectId)
              : undefined,
            query.status ? eq(legalHold.status, query.status) : undefined,
          ),
        )
        .orderBy(desc(legalHold.placedAt), desc(legalHold.id))
        .limit(500);
      return { holds: await holdDtos(o, rows) };
    });
  },
);

mount(
  legalHoldsRouter,
  PREFIX,
  privacyEndpoints.placeLegalHold,
  async (c, { body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      await assertHoldSubjectExists(ctx.o, body.subjectKind, body.subjectId);
      const [created] = await ctx.o
        .insert(legalHold)
        .values({
          organizationId: ctx.org,
          subjectKind: body.subjectKind,
          subjectId: body.subjectId,
          reason: body.reason,
          status: LEGAL_HOLD_MACHINE.requireTransition(null, "place", "active"),
          placedByUserId: ctx.actor.userId,
        })
        .returning();
      if (!created) throw new Error("legal hold insert returned no row");
      await writeOrganizationAuditEvent(
        {
          organizationId: ctx.org,
          actorUserId: ctx.actor.userId,
          actorMemberId: member.id,
          action: "legal_hold.place",
          entityType: "legal_hold",
          entityId: String(created.id),
          details: {
            subjectKind: created.subjectKind,
            subjectId: created.subjectId,
            reason: created.reason,
          },
        },
        ctx.o,
      );
      const [dto] = await holdDtos(ctx.o, [created]);
      if (!dto) throw new Error("legal hold dto missing");
      return dto;
    });
  },
);

mount(
  legalHoldsRouter,
  PREFIX,
  privacyEndpoints.releaseLegalHold,
  async (c, { params, body }) => {
    const member = c.get("member");
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const [current] = await ctx.o
        .select()
        .from(legalHold)
        .where(eq(legalHold.id, params.id))
        .limit(1);
      if (!current)
        throw notFound("legal_hold_not_found", "Retenção legal não encontrada");
      if (!LEGAL_HOLD_MACHINE.canTransition(current.status, "release")) {
        throw conflict(
          "status_transition_conflict",
          "Esta retenção legal já foi liberada.",
        );
      }
      const [released] = await ctx.o
        .update(legalHold)
        .set({
          status: LEGAL_HOLD_MACHINE.requireTransition(
            current.status,
            "release",
            "released",
          ),
          releasedAt: new Date(),
          releasedByUserId: ctx.actor.userId,
          releaseReason: body.reason,
        })
        .where(
          and(
            eq(legalHold.id, current.id),
            eq(legalHold.status, current.status),
          ),
        )
        .returning();
      if (!released) {
        throw conflict(
          "status_transition_conflict",
          "Esta retenção legal mudou enquanto você a liberava.",
        );
      }
      await writeOrganizationAuditEvent(
        {
          organizationId: ctx.org,
          actorUserId: ctx.actor.userId,
          actorMemberId: member.id,
          action: "legal_hold.release",
          entityType: "legal_hold",
          entityId: String(released.id),
          details: {
            subjectKind: released.subjectKind,
            subjectId: released.subjectId,
            reason: body.reason,
          },
        },
        ctx.o,
      );
      const [dto] = await holdDtos(ctx.o, [released]);
      if (!dto) throw new Error("legal hold dto missing");
      return dto;
    });
  },
);
