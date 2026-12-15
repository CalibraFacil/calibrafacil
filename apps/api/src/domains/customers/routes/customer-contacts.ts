import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import {
  customerContactEndpoints,
  type CustomerContact,
} from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  customerContact,
  customerContactConsent,
  legalHold,
  organization,
  user,
} from "@calibra-facil/db/schema";
import { marketingDecision } from "@calibra-facil/shared/country/privacy";
import type { CustomerContactInput } from "@calibra-facil/schemas";

import { createRouter } from "../../../server/router";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { conflict, notFound } from "../../../lib/domain-errors";
import { mount } from "../../../lib/endpoint-mount";
import { withOrg, type OrgContext } from "../../../lib/org-context";
import { orgDb } from "../../../lib/org-db";
import type { AuthVariables } from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { requireLabCustomerId } from "../customer-access";

const PREFIX = "/api/customers";

export const customerContactsRouter = createRouter<{
  Variables: AuthVariables;
}>();

type ContactRow = typeof customerContact.$inferSelect;

async function labCountry(
  o: Pick<OrgDb, "select">,
  organizationId: string,
): Promise<string | null> {
  const [row] = await o
    .select({ country: organization.country })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return row?.country ?? null;
}

async function heldContactIds(
  o: Pick<OrgDb, "select">,
  customerId: number,
  contactIds: readonly number[],
): Promise<{ customerHeld: boolean; contacts: Set<number> }> {
  const holds = await o
    .select({ kind: legalHold.subjectKind, subjectId: legalHold.subjectId })
    .from(legalHold)
    .where(eq(legalHold.status, "active"));
  const contactKeys = new Set(contactIds.map(String));
  return {
    customerHeld: holds.some(
      (hold) =>
        hold.kind === "customer" && hold.subjectId === String(customerId),
    ),
    contacts: new Set(
      holds
        .filter(
          (hold) =>
            hold.kind === "customer_contact" && contactKeys.has(hold.subjectId),
        )
        .map((hold) => Number(hold.subjectId)),
    ),
  };
}

function serialize(
  row: ContactRow,
  country: string | null,
  onLegalHold: boolean,
  now: Date,
): CustomerContact {
  const decision = marketingDecision(
    country,
    {
      status: row.marketingStatus,
      basis: row.marketingBasis,
      recordedAt: row.marketingRecordedAt,
    },
    now,
  );
  return {
    id: row.id,
    publicId: row.publicId,
    name: row.name,
    email: row.email,
    phone: row.phone,
    jobTitle: row.jobTitle,
    isPrimary: row.isPrimary,
    marketingStatus: row.marketingStatus,
    marketingBasis: row.marketingBasis,
    marketingRecordedAt: row.marketingRecordedAt?.toISOString() ?? null,
    marketingAllowed: row.anonymisedAt === null && decision.allowed,
    marketingReason: decision.reason,
    anonymisedAt: row.anonymisedAt?.toISOString() ?? null,
    onLegalHold,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadContact(
  o: Pick<OrgDb, "select">,
  customerId: number,
  contactId: number,
): Promise<ContactRow> {
  const [row] = await o
    .select()
    .from(customerContact)
    .where(
      and(
        eq(customerContact.id, contactId),
        eq(customerContact.customerId, customerId),
      ),
    )
    .limit(1);
  if (!row)
    throw notFound("customer_contact_not_found", "Contato não encontrado");
  return row;
}

async function serializeOne(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  row: ContactRow,
): Promise<CustomerContact> {
  const country = await labCountry(o, organizationId);
  const holds = await heldContactIds(o, row.customerId, [row.id]);
  return serialize(
    row,
    country,
    holds.customerHeld || holds.contacts.has(row.id),
    new Date(),
  );
}

async function clearOtherPrimary(
  ctx: OrgContext,
  customerId: number,
  keepId: number,
) {
  await ctx.o
    .update(customerContact)
    .set({ isPrimary: false })
    .where(
      and(
        eq(customerContact.customerId, customerId),
        ne(customerContact.id, keepId),
        eq(customerContact.isPrimary, true),
      ),
    );
}

async function audit(
  ctx: OrgContext,
  memberId: string,
  action: string,
  contactId: number,
  details: Record<string, unknown>,
) {
  await writeOrganizationAuditEvent(
    {
      organizationId: ctx.org,
      actorUserId: ctx.actor.userId,
      actorMemberId: memberId,
      action,
      entityType: "customer_contact",
      entityId: String(contactId),
      details,
    },
    ctx.o,
  );
}

function valuesOf(input: CustomerContactInput) {
  return {
    name: input.name,
    email: input.email,
    phone: input.phone,
    jobTitle: input.jobTitle,
    isPrimary: input.isPrimary,
  };
}

mount(
  customerContactsRouter,
  PREFIX,
  customerContactEndpoints.list,
  async (c, { params }) => {
    const organizationId = c.get("member").organizationId;
    const customerId = await requireLabCustomerId(params.id, organizationId);
    return orgDb(organizationId).transaction(async (o) => {
      const rows = await o
        .select()
        .from(customerContact)
        .where(eq(customerContact.customerId, customerId))
        .orderBy(desc(customerContact.isPrimary), asc(customerContact.id));
      const country = await labCountry(o, organizationId);
      const holds = await heldContactIds(
        o,
        customerId,
        rows.map((row) => row.id),
      );
      const now = new Date();
      return {
        contacts: rows.map((row) =>
          serialize(
            row,
            country,
            holds.customerHeld || holds.contacts.has(row.id),
            now,
          ),
        ),
      };
    });
  },
);

mount(
  customerContactsRouter,
  PREFIX,
  customerContactEndpoints.create,
  async (c, { params, body }) => {
    const member = c.get("member");
    const customerId = await requireLabCustomerId(
      params.id,
      member.organizationId,
    );
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const [created] = await ctx.o
        .insert(customerContact)
        .values({
          ...valuesOf(body),
          customerId,
          organizationId: ctx.org,
          createdBy: ctx.actor.userId,
        })
        .returning();
      if (!created) throw new Error("customer contact insert returned no row");
      if (created.isPrimary)
        await clearOtherPrimary(ctx, customerId, created.id);
      await audit(ctx, member.id, "customer_contact.create", created.id, {
        customerId,
      });
      return serializeOne(ctx.o, ctx.org, created);
    });
  },
);

mount(
  customerContactsRouter,
  PREFIX,
  customerContactEndpoints.update,
  async (c, { params, body }) => {
    const member = c.get("member");
    const customerId = await requireLabCustomerId(
      params.id,
      member.organizationId,
    );
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const current = await loadContact(ctx.o, customerId, params.contactId);
      if (current.anonymisedAt) {
        throw conflict(
          "customer_contact_anonymised",
          "Este contato foi anonimizado e não pode ser editado.",
        );
      }
      const values = valuesOf(body);
      const changed = Object.entries(values)
        .filter(([key, value]) => Reflect.get(current, key) !== value)
        .map(([key]) => key);
      const [updated] = await ctx.o
        .update(customerContact)
        .set({ ...values, lastActivityAt: new Date() })
        .where(eq(customerContact.id, current.id))
        .returning();
      if (!updated)
        throw notFound("customer_contact_not_found", "Contato não encontrado");
      if (updated.isPrimary)
        await clearOtherPrimary(ctx, customerId, updated.id);
      await audit(ctx, member.id, "customer_contact.update", updated.id, {
        customerId,
        fields: changed,
      });
      return serializeOne(ctx.o, ctx.org, updated);
    });
  },
);

mount(
  customerContactsRouter,
  PREFIX,
  customerContactEndpoints.delete,
  async (c, { params }) => {
    const member = c.get("member");
    const customerId = await requireLabCustomerId(
      params.id,
      member.organizationId,
    );
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const current = await loadContact(ctx.o, customerId, params.contactId);
      const holds = await heldContactIds(ctx.o, customerId, [current.id]);
      if (holds.customerHeld || holds.contacts.has(current.id)) {
        throw conflict(
          "legal_hold_active",
          "Há uma retenção legal ativa: o contato não pode ser removido.",
        );
      }
      const [consent] = await ctx.o
        .select({ id: customerContactConsent.id })
        .from(customerContactConsent)
        .where(eq(customerContactConsent.contactId, current.id))
        .limit(1);
      if (consent) {
        throw conflict(
          "customer_contact_has_consent_history",
          "O contato tem histórico de consentimento. Registre um pedido de eliminação para anonimizá-lo.",
        );
      }
      await ctx.o
        .delete(customerContact)
        .where(eq(customerContact.id, current.id));
      await audit(ctx, member.id, "customer_contact.delete", current.id, {
        customerId,
      });
      return { deleted: true as const };
    });
  },
);

mount(
  customerContactsRouter,
  PREFIX,
  customerContactEndpoints.consentHistory,
  async (c, { params }) => {
    const organizationId = c.get("member").organizationId;
    const customerId = await requireLabCustomerId(params.id, organizationId);
    return orgDb(organizationId).transaction(async (o) => {
      const contact = await loadContact(o, customerId, params.contactId);
      const events = await o
        .select({
          id: customerContactConsent.id,
          status: customerContactConsent.status,
          basis: customerContactConsent.basis,
          source: customerContactConsent.source,
          sourceDetail: customerContactConsent.sourceDetail,
          recordedAt: customerContactConsent.recordedAt,
          recordedByUserId: customerContactConsent.recordedByUserId,
        })
        .from(customerContactConsent)
        .where(eq(customerContactConsent.contactId, contact.id))
        .orderBy(desc(customerContactConsent.recordedAt));
      const userIds = [
        ...new Set(
          events.flatMap((event) =>
            event.recordedByUserId ? [event.recordedByUserId] : [],
          ),
        ),
      ];
      const names =
        userIds.length === 0
          ? []
          : await o
              .select({ id: user.id, name: user.name })
              .from(user)
              .where(inArray(user.id, userIds));
      return {
        events: events.map((event) => ({
          id: event.id,
          status: event.status,
          basis: event.basis,
          source: event.source,
          sourceDetail: event.sourceDetail,
          recordedAt: event.recordedAt.toISOString(),
          recordedBy:
            names.find((entry) => entry.id === event.recordedByUserId)?.name ??
            null,
        })),
      };
    });
  },
);

mount(
  customerContactsRouter,
  PREFIX,
  customerContactEndpoints.recordConsent,
  async (c, { params, body }) => {
    const member = c.get("member");
    const customerId = await requireLabCustomerId(
      params.id,
      member.organizationId,
    );
    return withOrg(member.organizationId, requestActor(c), async (ctx) => {
      const current = await loadContact(ctx.o, customerId, params.contactId);
      if (current.anonymisedAt) {
        throw conflict(
          "customer_contact_anonymised",
          "Este contato foi anonimizado e não pode ser editado.",
        );
      }
      const recordedAt = new Date();
      await ctx.o.insert(customerContactConsent).values({
        organizationId: ctx.org,
        contactId: current.id,
        status: body.status,
        basis: body.basis,
        source: body.source,
        sourceDetail: body.sourceDetail,
        recordedAt,
        recordedByUserId: ctx.actor.userId,
      });
      const [updated] = await ctx.o
        .update(customerContact)
        .set({
          marketingStatus: body.status,
          marketingBasis: body.basis,
          marketingRecordedAt: recordedAt,
          lastActivityAt: recordedAt,
        })
        .where(eq(customerContact.id, current.id))
        .returning();
      if (!updated)
        throw notFound("customer_contact_not_found", "Contato não encontrado");
      await audit(
        ctx,
        member.id,
        "customer_contact.marketing_consent",
        updated.id,
        {
          customerId,
          status: body.status,
          basis: body.basis,
          source: body.source,
        },
      );
      return serializeOne(ctx.o, ctx.org, updated);
    });
  },
);
