import { createRouter } from "../../../server/router";
import { customerEndpoints } from "@calibra-facil/contracts";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import {
  customer,
  customerGroup,
  user,
  customerAuditLog,
  asset,
  assetOotEvent,
  assetOotImpactAssessment,
  calibrationJob,
  partyIdentifier,
} from "@calibra-facil/db/schema";
import {
  customerIdentifierLike,
  customerPrimaryIdentifier,
  listIdentifiersByOwner,
  listPartyIdentifiers,
} from "../../../lib/party-identifiers";
import { eq, ilike, or, count, and, desc, inArray, sql } from "drizzle-orm";
import {
  withLabPermission,
  type AuthVariables,
} from "../../../middleware/permission";
import { requireLabCustomer, requireLabCustomerId } from "../customer-access";
import {
  DomainError,
  conflict,
  invalid,
  notFound,
  unprocessable,
} from "../../../lib/domain-errors";
import {
  createLabCustomer,
  deleteLabCustomer,
  groupBelongsToLab,
  updateLabCustomer,
} from "../customer-writes";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";
import { isReferencedRowViolation } from "../../../lib/db-errors";
import { fetchCnpjRegistration } from "../cnpj-lookup";
import {
  loadCustomerActiveCommercialAgreement,
  syncComplianceWithActiveAgreement,
} from "../../finance";
import {
  cancelPortalInvitation,
  customersWithPortalAccess,
  invitePortalUser,
  listPortalInvitations,
  listPortalMembers,
  revokePortalAccess,
} from "../portal-access-admin";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { orgDb } from "../../../lib/org-db";
import { resolveTextSearch, textSearchCondition } from "../../../lib/search";
import { reportServerError } from "../../../lib/observability";

const CommandPaletteCustomerSearchQuerySchema = z.object({
  query: z.string().trim().min(2),
  limit: z.coerce.number().min(1).max(10).default(5),
});

const IDENTIFIER_SEARCH_MIN_LENGTH = 3;

function normalizedIdentifierQuery(query: string): string {
  return query.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

function customerSearchCondition(query: string, organizationId: string) {
  const pattern = `%${query}%`;
  const identifierQuery = normalizedIdentifierQuery(query);
  return or(
    sql`lower(immutable_unaccent(${customer.name})) like lower(immutable_unaccent(${pattern}))`,
    sql`lower(immutable_unaccent(${customer.tradeName})) like lower(immutable_unaccent(${pattern}))`,
    customerIdentifierLike(pattern),
    ilike(customer.email, pattern),
    identifierQuery.length >= IDENTIFIER_SEARCH_MIN_LENGTH
      ? sql`${customer.id} in (select ${partyIdentifier.customerId} from ${partyIdentifier} where ${partyIdentifier.organizationId} = ${organizationId} and ${partyIdentifier.ownerKind} = 'customer' and ${partyIdentifier.value} like ${`%${identifierQuery}%`})`
      : undefined,
  );
}

async function customerSearch(o: OrgDb, query: string, organizationId: string) {
  return textSearchCondition(
    await resolveTextSearch(o, "customer", query),
    customer.id,
    () => customerSearchCondition(query, organizationId),
  );
}

const PREFIX = "/api/customers";

export const customersRouter = createRouter<{ Variables: AuthVariables }>();

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.create,
  async (c, { body: input }) => {
    const memberData = c.get("member");

    const { groupId } = input;
    if (
      groupId != null &&
      !(await orgDb(memberData.organizationId).transaction((o) =>
        groupBelongsToLab(groupId, memberData.organizationId, o),
      ))
    ) {
      throw invalid("invalid_request", "Grupo inválido");
    }

    const newCustomer = await withOrg(
      memberData.organizationId,
      requestActor(c),
      (ctx) => createLabCustomer(ctx, input),
    );

    let invitationId: string | null = null;
    if (input.email && input.email.trim() !== "") {
      try {
        const inviteResult = await invitePortalUser({
          labOrganizationId: memberData.organizationId,
          target: { customerId: newCustomer.id },
          email: input.email,
          invitedByUserId: memberData.userId,
        });
        invitationId = inviteResult.id;
      } catch (inviteError) {
        reportServerError(inviteError, {
          surface: "customers",
          tags: { step: "portal-invitation" },
        });
      }
    }

    return { ...newCustomer, invitationId };
  },
);

customersRouter.get(
  "/search",
  ...withLabPermission({ client: ["read"] }),
  zValidator("query", CommandPaletteCustomerSearchQuerySchema),
  async (c) => {
    const memberData = c.get("member");
    const { query, limit } = c.req.valid("query");

    const results = await orgDb(memberData.organizationId).transaction(
      async (o) =>
        o
          .select({
            id: customer.id,
            name: customer.name,
            email: customer.email,
            taxId: customerPrimaryIdentifier,
          })
          .from(customer)
          .where(
            and(
              eq(customer.labOrganizationId, memberData.organizationId),
              await customerSearch(o, query, memberData.organizationId),
            ),
          )
          .orderBy(customer.name)
          .limit(limit),
    );

    return c.json(results);
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.lookupCnpj,
  async (c, { params }) => {
    const outcome = await fetchCnpjRegistration(params.cnpj);
    switch (outcome.status) {
      case "ok":
        return outcome.result;
      case "invalid":
        throw unprocessable("cnpj_invalid", "CNPJ inválido");
      case "not-found":
        throw notFound(
          "cnpj_not_found",
          "CNPJ não encontrado na Receita Federal",
        );
      case "error":
        throw new DomainError({
          code: "cnpj_lookup_unavailable",
          status: 502,
          message: "Não foi possível consultar o CNPJ agora. Tente novamente.",
        });
    }
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.list,
  async (c, { query: { page, limit, query } }) => {
    const memberData = c.get("member");

    const offset = (page - 1) * limit;

    return await orgDb(memberData.organizationId).transaction(async (o) => {
      const conditions = [
        eq(customer.labOrganizationId, memberData.organizationId),
      ];
      if (query) {
        const searchCondition = await customerSearch(
          o,
          query,
          memberData.organizationId,
        );
        if (searchCondition) conditions.push(searchCondition);
      }

      const customers = await o
        .select()
        .from(customer)
        .where(and(...conditions))
        .orderBy(customer.name)
        .limit(limit)
        .offset(offset);

      const countResult = await o
        .select({ total: count() })
        .from(customer)
        .where(and(...conditions));

      const total = countResult[0]?.total ?? 0;

      const pageGroupIds = [
        ...new Set(
          customers
            .map((row) => row.groupId)
            .filter((groupId): groupId is number => groupId !== null),
        ),
      ];
      const groupNameById = new Map<number, string>();
      if (pageGroupIds.length > 0) {
        const groups = await o
          .select({ id: customerGroup.id, name: customerGroup.name })
          .from(customerGroup)
          .where(
            and(
              eq(customerGroup.labOrganizationId, memberData.organizationId),
              inArray(customerGroup.id, pageGroupIds),
            ),
          );
        for (const group of groups) {
          groupNameById.set(group.id, group.name);
        }
      }

      const identifiersByCustomer = await listIdentifiersByOwner(
        o,
        "customer",
        customers.map((row) => row.id),
      );
      const linked = await customersWithPortalAccess(o, customers);

      const data = customers.map((row) => ({
        ...row,
        identifiers: identifiersByCustomer.get(row.id) ?? [],
        hasPortalAccess: linked.has(row.id),
        groupName:
          row.groupId === null
            ? null
            : (groupNameById.get(row.groupId) ?? null),
      }));

      return {
        data,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    });
  },
);

customersRouter.get(
  "/:id/label",
  ...withLabPermission({ client: ["read"] }),
  async (c) => {
    const memberData = c.get("member");
    const id = await requireLabCustomerId(
      c.req.param("id"),
      memberData.organizationId,
    );

    return await orgDb(memberData.organizationId).transaction(async (o) => {
      const [foundCustomer] = await o
        .select({
          id: customer.id,
          label: customer.name,
        })
        .from(customer)
        .where(
          and(
            eq(customer.id, id),
            eq(customer.labOrganizationId, memberData.organizationId),
          ),
        )
        .limit(1);

      if (!foundCustomer) {
        throw notFound("customer_not_found", "Cliente não encontrado");
      }

      return c.json(foundCustomer);
    });
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.ootEvents,
  async (c, { params }) => {
    const memberData = c.get("member");
    const id = await requireLabCustomerId(params.id, memberData.organizationId);

    return await orgDb(memberData.organizationId).transaction(async (o) => {
      const [foundCustomer] = await o
        .select({ id: customer.id })
        .from(customer)
        .where(
          and(
            eq(customer.id, id),
            eq(customer.labOrganizationId, memberData.organizationId),
          ),
        )
        .limit(1);
      if (!foundCustomer) {
        throw notFound("customer_not_found", "Cliente não encontrado");
      }

      const events = await o
        .select({
          id: assetOotEvent.id,
          status: assetOotEvent.status,
          detectedAt: assetOotEvent.detectedAt,
          assetId: assetOotEvent.assetId,
          assetPublicId: asset.publicId,
          assetTag: asset.tag,
          assetName: asset.name,
          jobId: assetOotEvent.jobId,
          jobPublicId: calibrationJob.publicId,
          jobIdentifier: calibrationJob.jobId,
          assessmentDecision: assetOotImpactAssessment.decision,
          assessmentCreatedAt: assetOotImpactAssessment.createdAt,
        })
        .from(assetOotEvent)
        .innerJoin(asset, eq(assetOotEvent.assetId, asset.id))
        .innerJoin(calibrationJob, eq(assetOotEvent.jobId, calibrationJob.id))
        .leftJoin(
          assetOotImpactAssessment,
          eq(assetOotImpactAssessment.eventId, assetOotEvent.id),
        )
        .where(
          and(
            eq(assetOotEvent.customerId, id),
            eq(assetOotEvent.labOrganizationId, memberData.organizationId),
          ),
        )
        .orderBy(desc(assetOotEvent.detectedAt));

      return { data: events };
    });
  },
);

mount(customersRouter, PREFIX, customerEndpoints.get, async (c, { params }) => {
  const labOrganizationId = c.get("member").organizationId;
  const found = await requireLabCustomer(params.id, labOrganizationId);
  const linked = await orgDb(labOrganizationId).transaction((o) =>
    customersWithPortalAccess(o, [found]),
  );
  return { ...found, hasPortalAccess: linked.has(found.id) };
});

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.update,
  async (c, { params, body: input }) => {
    const memberData = c.get("member");
    const existingCustomer = await requireLabCustomer(
      params.id,
      memberData.organizationId,
    );

    const updatedCustomer = await withOrg(
      memberData.organizationId,
      requestActor(c),
      (ctx) => updateLabCustomer(ctx, existingCustomer, input),
    );
    if (!updatedCustomer) {
      throw notFound("customer_not_found", "Cliente não encontrado");
    }

    return updatedCustomer;
  },
);

customersRouter.delete(
  "/:id",
  ...withLabPermission({ client: ["delete"] }),
  async (c) => {
    const memberData = c.get("member");
    const existingCustomer = await requireLabCustomer(
      c.req.param("id"),
      memberData.organizationId,
    );

    try {
      await withOrg(memberData.organizationId, requestActor(c), (ctx) =>
        deleteLabCustomer(ctx, existingCustomer),
      );
    } catch (error) {
      if (isReferencedRowViolation(error)) {
        throw conflict(
          "customer_has_retained_records",
          "Cliente possui registros regulados retidos (calibrações, ordens de serviço, documentos financeiros) e não pode ser excluído",
        );
      }
      throw error;
    }

    return c.json({ success: true });
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.listMembers,
  async (c, { params }) => {
    const memberData = c.get("member");
    const foundCustomer = await requireLabCustomer(
      params.id,
      memberData.organizationId,
    );
    return listPortalMembers(memberData.organizationId, {
      customerId: foundCustomer.id,
    });
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.listInvitations,
  async (c, { params }) => {
    const memberData = c.get("member");
    const foundCustomer = await requireLabCustomer(
      params.id,
      memberData.organizationId,
    );
    return listPortalInvitations(memberData.organizationId, {
      customerId: foundCustomer.id,
    });
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.createInvitation,
  async (c, { params, body: { email } }) => {
    const memberData = c.get("member");
    const foundCustomer = await requireLabCustomer(
      params.id,
      memberData.organizationId,
    );

    const inviteResult = await invitePortalUser({
      labOrganizationId: memberData.organizationId,
      target: { customerId: foundCustomer.id },
      email,
      invitedByUserId: memberData.userId,
    });

    await withOrg(memberData.organizationId, requestActor(c), (ctx) =>
      ctx.audit("customer", foundCustomer.id, {
        action: "user_invited",
        changes: {
          email: inviteResult.email,
          invitationId: inviteResult.id,
        },
      }),
    );

    return {
      id: inviteResult.id,
      email: inviteResult.email,
    };
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.resendInvitation,
  async (c, { params: { id, invId } }) => {
    const memberData = c.get("member");
    const foundCustomer = await requireLabCustomer(
      id,
      memberData.organizationId,
    );
    const target = { customerId: foundCustomer.id };
    const cancelled = await cancelPortalInvitation(
      memberData.organizationId,
      target,
      invId,
    );
    const newInvite = await invitePortalUser({
      labOrganizationId: memberData.organizationId,
      target,
      email: cancelled.email,
      invitedByUserId: memberData.userId,
    });
    return { id: newInvite.id, email: newInvite.email };
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.cancelInvitation,
  async (c, { params: { id, invId } }) => {
    const memberData = c.get("member");
    const foundCustomer = await requireLabCustomer(
      id,
      memberData.organizationId,
    );

    const cancelled = await cancelPortalInvitation(
      memberData.organizationId,
      { customerId: foundCustomer.id },
      invId,
    );

    await withOrg(memberData.organizationId, requestActor(c), (ctx) =>
      ctx.audit("customer", foundCustomer.id, {
        action: "invitation_canceled",
        changes: { email: cancelled.email, invitationId: invId },
      }),
    );

    return { success: true as const };
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.removeMember,
  async (c, { params: { id, memberId } }) => {
    const memberData = c.get("member");
    const foundCustomer = await requireLabCustomer(
      id,
      memberData.organizationId,
    );

    const removed = await revokePortalAccess({
      labOrganizationId: memberData.organizationId,
      target: { customerId: foundCustomer.id },
      accessId: memberId,
      revokedByUserId: memberData.userId,
    });

    await withOrg(memberData.organizationId, requestActor(c), (ctx) =>
      ctx.audit("customer", foundCustomer.id, {
        action: "user_removed",
        changes: {
          email: removed.email,
          name: removed.name,
          memberId,
        },
      }),
    );

    return { success: true as const };
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.updateCompliance,
  async (c, { params, body: { compliance, reason } }) => {
    const memberData = c.get("member");
    const existingCustomer = await requireLabCustomer(
      params.id,
      memberData.organizationId,
    );
    const id = existingCustomer.id;

    const baseCompliance = existingCustomer.compliance ?? {
      qualificationStatus: "pending" as const,
      qualityRequirementsAcknowledged: false,
    };

    const mergedCompliance = {
      ...baseCompliance,
      ...compliance,
      qualificationStatus:
        compliance.qualificationStatus ??
        baseCompliance.qualificationStatus ??
        ("pending" as const),
      qualityRequirementsAcknowledged:
        compliance.qualityRequirementsAcknowledged ??
        baseCompliance.qualityRequirementsAcknowledged ??
        false,
      ...(compliance.qualityRequirementsAcknowledged &&
      !baseCompliance.qualityRequirementsAcknowledged
        ? { qualityRequirementsAcknowledgedAt: new Date().toISOString() }
        : {}),
    };

    const updatedCustomer = await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) => {
        const activeCommercialAgreement =
          await loadCustomerActiveCommercialAgreement(
            memberData.organizationId,
            id,
            ctx.o,
          );
        const updatedCompliance = syncComplianceWithActiveAgreement(
          mergedCompliance,
          activeCommercialAgreement,
        );

        const [updated] = await ctx.o
          .update(customer)
          .set({ compliance: updatedCompliance, updatedAt: new Date() })
          .where(
            and(
              eq(customer.id, id),
              eq(customer.labOrganizationId, memberData.organizationId),
            ),
          )
          .returning();

        await ctx.audit("customer", id, {
          action: "compliance_change",
          changes: {
            old: existingCustomer.compliance,
            new: updatedCompliance,
          },
          reason,
        });
        return updated
          ? {
              ...updated,
              identifiers: await listPartyIdentifiers(ctx.o, {
                kind: "customer",
                customerId: id,
              }),
            }
          : undefined;
      },
    );
    if (!updatedCustomer) {
      throw notFound("customer_not_found", "Cliente não encontrado");
    }

    return updatedCustomer;
  },
);

mount(
  customersRouter,
  PREFIX,
  customerEndpoints.auditLog,
  async (c, { params, query: { page, limit } }) => {
    const memberData = c.get("member");
    const foundCustomer = await requireLabCustomer(
      params.id,
      memberData.organizationId,
    );
    const id = foundCustomer.id;

    const offset = (page - 1) * limit;

    return await orgDb(memberData.organizationId).transaction(async (o) => {
      const entries = await o
        .select({
          id: customerAuditLog.id,
          action: customerAuditLog.action,
          changes: customerAuditLog.changes,
          performedAt: customerAuditLog.performedAt,
          reason: customerAuditLog.reason,
          performedByName: user.name,
          performedByEmail: user.email,
        })
        .from(customerAuditLog)
        .innerJoin(user, eq(customerAuditLog.performedBy, user.id))
        .where(eq(customerAuditLog.customerId, id))
        .orderBy(desc(customerAuditLog.performedAt))
        .limit(limit)
        .offset(offset);

      const countResult = await o
        .select({ total: count() })
        .from(customerAuditLog)
        .where(eq(customerAuditLog.customerId, id));

      const total = countResult[0]?.total ?? 0;

      return {
        data: entries,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    });
  },
);
