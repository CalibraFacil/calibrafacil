import { certificateLanguageEndpoints } from "@calibra-facil/contracts";
import { organization } from "@calibra-facil/db/schema";
import { certificateLanguageOrDefault } from "@calibra-facil/shared/certificate-language";
import { eq } from "drizzle-orm";

import { createRouter } from "../../../server/router";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import { type AuthVariables } from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";

const PREFIX = "/api/certificate-language";

export const certificateLanguageRouter = createRouter<{
  Variables: AuthVariables;
}>();

function orgNotFound() {
  return notFound("not_found", "Organização não encontrada");
}

mount(
  certificateLanguageRouter,
  PREFIX,
  certificateLanguageEndpoints.get,
  async (c) => {
    const organizationId = c.get("member").organizationId;
    const [row] = await orgDb(organizationId).transaction((o) =>
      o
        .select({ language: organization.certificateLanguage })
        .from(organization)
        .where(eq(organization.id, organizationId))
        .limit(1),
    );
    if (!row) throw orgNotFound();
    return { language: certificateLanguageOrDefault(row.language) };
  },
);

mount(
  certificateLanguageRouter,
  PREFIX,
  certificateLanguageEndpoints.update,
  async (c, { body }) => {
    const member = c.get("member");
    const language = body.language;

    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const [before] = await ctx.o
        .select({ language: organization.certificateLanguage })
        .from(organization)
        .where(eq(organization.id, member.organizationId))
        .limit(1);
      if (!before) throw orgNotFound();
      if (before.language === language) return { language };

      await ctx.o
        .update(organization)
        .set({ certificateLanguage: language })
        .where(eq(organization.id, member.organizationId));

      await writeOrganizationAuditEvent(
        {
          organizationId: member.organizationId,
          actorUserId: ctx.actor.userId,
          actorMemberId: member.id,
          action: "organization.certificate_language.updated",
          entityType: "organization",
          entityId: member.organizationId,
          details: { from: before.language, to: language },
        },
        ctx.o,
      );
      return { language };
    });
  },
);
