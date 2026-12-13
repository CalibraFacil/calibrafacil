import { createRouter } from "../../../server/router";
import { financeEndpoints } from "@calibra-facil/contracts";
import { organization } from "@calibra-facil/db/schema";
import { isErpSupportedCurrency } from "@calibra-facil/shared/currency";
import { eq } from "drizzle-orm";

import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import {
  requireLabProtected,
  requireOrgType,
  requireRole,
  type AuthVariables,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { readLabCurrency } from "../lab-currency";

/**
 * The laboratory's currency (ISO 4217). Every member reads it (the money forms
 * default to it); an owner or admin changes it. A change moves only the
 * records created after it: a service, material, service order or agreement
 * keeps the currency it was created in, and no amount is converted. The change
 * is audited with its before and after.
 */
const PREFIX = "/api/finance/currency";

export const financeCurrencyRouter = createRouter<{
  Variables: AuthVariables;
}>();

function answer(currency: string) {
  return { currency, erpSupported: isErpSupportedCurrency(currency) };
}

mount(
  financeCurrencyRouter,
  PREFIX,
  financeEndpoints.getLabCurrency,
  [...requireLabProtected, requireOrgType("LAB")],
  async (c) => {
    const member = c.get("member");
    const currency = await withOrg(
      member.organizationId,
      requestActor(c),
      (ctx) => readLabCurrency(ctx.o, member.organizationId),
    );
    return answer(currency);
  },
);

mount(
  financeCurrencyRouter,
  PREFIX,
  financeEndpoints.updateLabCurrency,
  [requireRole(["admin", "owner"])],
  async (c, { body }) => {
    const member = c.get("member");
    const currency = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const before = await readLabCurrency(ctx.o, member.organizationId);
        if (before === body.currency) return before;
        const [after] = await ctx.o
          .update(organization)
          .set({ currency: body.currency })
          .where(eq(organization.id, member.organizationId))
          .returning({ currency: organization.currency });
        if (!after) {
          throw notFound("not_found", "Organização não encontrada");
        }
        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: ctx.actor.userId,
            actorMemberId: member.id,
            action: "organization.currency.updated",
            entityType: "organization",
            entityId: member.organizationId,
            details: { from: before, to: after.currency },
          },
          ctx.o,
        );
        return after.currency;
      },
    );
    return answer(currency);
  },
);
