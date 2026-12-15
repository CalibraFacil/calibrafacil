import { systemDb } from "@calibra-facil/db";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  asset,
  billingDocument,
  calibrationJob,
  customer,
  customerContact,
  customerContactConsent,
  customerPortalAccess,
  dataSubjectRequest,
  legalHold,
  organizationEventLog,
  portalInvitation,
  portalUser,
  serviceOrder,
  user,
} from "@calibra-facil/db/schema";
import type {
  DataSubject,
  DataSubjectKept,
  DataSubjectPlan,
  LegalHold,
} from "@calibra-facil/contracts";
import type { DataExportSection } from "@calibra-facil/documents";
import { anonymiseCustomerContacts } from "@calibra-facil/jobs-core/retention-sweep";
import type { DataSubjectKind } from "@calibra-facil/shared/country/privacy";
import {
  and,
  asc,
  count,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  like,
  ne,
  or,
} from "drizzle-orm";

import { notFound } from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import { legalHoldDto } from "./legal-holds";

export type SubjectRef = { kind: DataSubjectKind; id: string };

type ContactSubject = {
  kind: "customer_contact";
  contact: typeof customerContact.$inferSelect;
  customerName: string;
};

type PortalSubject = {
  kind: "portal_user";
  user: { id: string; name: string; email: string; createdAt: Date };
  customerIds: number[];
};

export type LoadedSubject = ContactSubject | PortalSubject;

function contactId(ref: SubjectRef): number {
  const id = Number(ref.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw notFound("data_subject_not_found", "Titular não encontrado");
  }
  return id;
}

export async function loadSubject(
  o: Pick<OrgDb, "select">,
  ref: SubjectRef,
): Promise<LoadedSubject> {
  if (ref.kind === "customer_contact") {
    const [row] = await o
      .select({ contact: customerContact, customerName: customer.name })
      .from(customerContact)
      .innerJoin(customer, eq(customer.id, customerContact.customerId))
      .where(eq(customerContact.id, contactId(ref)))
      .limit(1);
    if (!row)
      throw notFound("data_subject_not_found", "Titular não encontrado");
    return {
      kind: "customer_contact",
      contact: row.contact,
      customerName: row.customerName,
    };
  }
  const [found] = await o
    .select({
      id: portalUser.id,
      name: portalUser.name,
      email: portalUser.email,
      createdAt: portalUser.createdAt,
    })
    .from(portalUser)
    .where(eq(portalUser.id, ref.id))
    .limit(1);
  if (!found)
    throw notFound("data_subject_not_found", "Titular não encontrado");
  const accesses = await o
    .select({ customerId: customerPortalAccess.customerId })
    .from(customerPortalAccess)
    .where(eq(customerPortalAccess.portalUserId, found.id));
  const invitations = await o
    .select({ id: portalInvitation.id })
    .from(portalInvitation)
    .where(eq(portalInvitation.email, found.email.toLowerCase()))
    .limit(1);
  if (accesses.length === 0 && invitations.length === 0) {
    throw notFound("data_subject_not_found", "Titular não encontrado");
  }
  return {
    kind: "portal_user",
    user: found,
    customerIds: accesses.flatMap((row) =>
      row.customerId === null ? [] : [row.customerId],
    ),
  };
}

export function subjectDto(subject: LoadedSubject): DataSubject {
  if (subject.kind === "customer_contact") {
    return {
      subjectKind: "customer_contact",
      subjectId: String(subject.contact.id),
      name: subject.contact.name,
      email: subject.contact.email,
      customerName: subject.customerName,
      anonymised: subject.contact.anonymisedAt !== null,
    };
  }
  return {
    subjectKind: "portal_user",
    subjectId: subject.user.id,
    name: subject.user.name,
    email: subject.user.email,
    customerName: null,
    anonymised: false,
  };
}

export function subjectLabel(subject: LoadedSubject): string {
  const dto = subjectDto(subject);
  const name = dto.name ?? `#${dto.subjectId}`;
  return dto.email ? `${name} <${dto.email}>` : name;
}

export function erasedSubjectDto(ref: SubjectRef): DataSubject {
  return {
    subjectKind: ref.kind,
    subjectId: ref.id,
    name: null,
    email: null,
    customerName: null,
    anonymised: true,
  };
}

export async function searchSubjects(
  o: Pick<OrgDb, "select">,
  query: string,
): Promise<DataSubject[]> {
  const pattern = `%${query.replace(/[%_\\]/g, (match) => `\\${match}`)}%`;
  const contacts = await o
    .select({ contact: customerContact, customerName: customer.name })
    .from(customerContact)
    .innerJoin(customer, eq(customer.id, customerContact.customerId))
    .where(
      and(
        isNull(customerContact.anonymisedAt),
        or(
          ilike(customerContact.name, pattern),
          ilike(customerContact.email, pattern),
        ),
      ),
    )
    .orderBy(asc(customerContact.name))
    .limit(20);
  const portalUsers = await o
    .select({
      id: portalUser.id,
      name: portalUser.name,
      email: portalUser.email,
    })
    .from(customerPortalAccess)
    .innerJoin(portalUser, eq(portalUser.id, customerPortalAccess.portalUserId))
    .where(
      or(ilike(portalUser.name, pattern), ilike(portalUser.email, pattern)),
    )
    .limit(60);
  const uniquePortalUsers = [
    ...new Map(portalUsers.map((row) => [row.id, row])).values(),
  ].slice(0, 20);
  return [
    ...contacts.map((row) =>
      subjectDto({
        kind: "customer_contact",
        contact: row.contact,
        customerName: row.customerName,
      }),
    ),
    ...uniquePortalUsers.map((row) => ({
      subjectKind: "portal_user" as const,
      subjectId: row.id,
      name: row.name,
      email: row.email,
      customerName: null,
      anonymised: false,
    })),
  ];
}

export async function activeHoldsFor(
  o: Pick<OrgDb, "select">,
  subject: LoadedSubject,
): Promise<LegalHold[]> {
  const customerIds =
    subject.kind === "customer_contact"
      ? [subject.contact.customerId]
      : subject.customerIds;
  const own =
    subject.kind === "customer_contact"
      ? and(
          eq(legalHold.subjectKind, "customer_contact"),
          eq(legalHold.subjectId, String(subject.contact.id)),
        )
      : and(
          eq(legalHold.subjectKind, "portal_user"),
          eq(legalHold.subjectId, subject.user.id),
        );
  const viaCustomer =
    customerIds.length === 0
      ? undefined
      : and(
          eq(legalHold.subjectKind, "customer"),
          inArray(legalHold.subjectId, customerIds.map(String)),
        );
  const rows = await o
    .select()
    .from(legalHold)
    .where(
      and(
        eq(legalHold.status, "active"),
        viaCustomer ? or(own, viaCustomer) : own,
      ),
    )
    .orderBy(asc(legalHold.placedAt));
  return rows.map((row) => legalHoldDto(row, null, null));
}

async function countOf(promise: Promise<{ n: number }[]>): Promise<number> {
  const [row] = await promise;
  return Number(row?.n ?? 0);
}

async function regulatedKeptForCustomers(
  o: Pick<OrgDb, "select">,
  customerIds: readonly number[],
): Promise<DataSubjectKept[]> {
  if (customerIds.length === 0) return [];
  const certificates = await countOf(
    o
      .select({ n: count() })
      .from(calibrationJob)
      .innerJoin(asset, eq(asset.id, calibrationJob.assetId))
      .where(
        and(
          inArray(asset.customerId, [...customerIds]),
          eq(calibrationJob.status, "APPROVED"),
        ),
      ),
  );
  const billing = await countOf(
    o
      .select({ n: count() })
      .from(billingDocument)
      .where(
        and(
          inArray(billingDocument.customerId, [...customerIds]),
          ne(billingDocument.status, "DRAFT"),
        ),
      ),
  );
  const kept: DataSubjectKept[] = [];
  if (certificates > 0) {
    kept.push({
      record: "issued_certificates",
      count: certificates,
      reason: "issued_certificates",
    });
  }
  if (billing > 0) {
    kept.push({
      record: "billing_documents",
      count: billing,
      reason: "issued_billing_documents",
    });
  }
  return kept;
}

async function auditTrailCount(
  o: Pick<OrgDb, "select">,
  entityType: string,
  entityId: string,
): Promise<number> {
  return countOf(
    o
      .select({ n: count() })
      .from(organizationEventLog)
      .where(
        and(
          eq(organizationEventLog.entityType, entityType),
          eq(organizationEventLog.entityId, entityId),
        ),
      ),
  );
}

export async function portalUserHasOtherLaboratories(
  portalUserId: string,
  organizationId: string,
): Promise<boolean> {
  const [other] = await systemDb
    .select({ id: customerPortalAccess.id })
    .from(customerPortalAccess)
    .where(
      and(
        eq(customerPortalAccess.portalUserId, portalUserId),
        ne(customerPortalAccess.labOrganizationId, organizationId),
      ),
    )
    .limit(1);
  return other !== undefined;
}

export async function erasurePlan(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  subject: LoadedSubject,
): Promise<DataSubjectPlan> {
  const holds = await activeHoldsFor(o, subject);
  if (subject.kind === "customer_contact") {
    const id = subject.contact.id;
    const snapshots = await countOf(
      o
        .select({ n: count() })
        .from(serviceOrder)
        .where(
          and(
            eq(serviceOrder.clientContactId, id),
            isNotNull(serviceOrder.clientContactSnapshot),
          ),
        ),
    );
    const orders = await countOf(
      o
        .select({ n: count() })
        .from(serviceOrder)
        .where(eq(serviceOrder.clientContactId, id)),
    );
    const consents = await countOf(
      o
        .select({ n: count() })
        .from(customerContactConsent)
        .where(eq(customerContactConsent.contactId, id)),
    );
    const audits = await auditTrailCount(o, "customer_contact", String(id));
    const erase =
      subject.contact.anonymisedAt === null
        ? [
            { record: "customer_contact", count: 1 },
            ...(snapshots > 0
              ? [{ record: "service_order_contact_snapshot", count: snapshots }]
              : []),
          ]
        : [];
    const keep: DataSubjectKept[] = [
      ...(orders > 0
        ? [
            {
              record: "service_orders",
              count: orders,
              reason: "service_order_record" as const,
            },
          ]
        : []),
      ...(consents > 0
        ? [
            {
              record: "marketing_consent_records",
              count: consents,
              reason: "audit_trail" as const,
            },
          ]
        : []),
      ...(audits > 0
        ? [
            {
              record: "audit_trail",
              count: audits,
              reason: "audit_trail" as const,
            },
          ]
        : []),
      ...(await regulatedKeptForCustomers(o, [subject.contact.customerId])),
    ];
    if (holds.length > 0) {
      return {
        erase: [],
        keep: [
          ...erase.map((item) => ({ ...item, reason: "legal_hold" as const })),
          ...keep,
        ],
        holds,
      };
    }
    return { erase, keep, holds };
  }
  const accesses = await countOf(
    o
      .select({ n: count() })
      .from(customerPortalAccess)
      .where(eq(customerPortalAccess.portalUserId, subject.user.id)),
  );
  const invitations = await countOf(
    o
      .select({ n: count() })
      .from(portalInvitation)
      .where(eq(portalInvitation.email, subject.user.email.toLowerCase())),
  );
  const elsewhere = await portalUserHasOtherLaboratories(
    subject.user.id,
    organizationId,
  );
  const erase = [
    ...(accesses > 0 ? [{ record: "portal_access", count: accesses }] : []),
    ...(invitations > 0
      ? [{ record: "portal_invitations", count: invitations }]
      : []),
    ...(elsewhere ? [] : [{ record: "portal_account", count: 1 }]),
  ];
  const keep: DataSubjectKept[] = [
    ...(elsewhere
      ? [
          {
            record: "portal_account",
            count: 1,
            reason: "other_laboratories" as const,
          },
        ]
      : []),
    ...(await regulatedKeptForCustomers(o, subject.customerIds)),
  ];
  if (holds.length > 0) {
    return {
      erase: [],
      keep: [
        ...erase.map((item) => ({ ...item, reason: "legal_hold" as const })),
        ...keep,
      ],
      holds,
    };
  }
  return { erase, keep, holds };
}

export async function executeErasure(
  ctx: OrgContext,
  subject: LoadedSubject,
  plan: DataSubjectPlan,
): Promise<{ erased: { record: string; count: number }[] }> {
  if (plan.holds.length > 0 || plan.erase.length === 0) return { erased: [] };
  if (subject.kind === "customer_contact") {
    await anonymiseCustomerContacts(ctx.tx, ctx.org, [subject.contact.id]);
    return { erased: plan.erase };
  }
  await ctx.o
    .delete(customerPortalAccess)
    .where(eq(customerPortalAccess.portalUserId, subject.user.id));
  await ctx.o
    .delete(portalInvitation)
    .where(eq(portalInvitation.email, subject.user.email.toLowerCase()));
  if (plan.erase.some((item) => item.record === "portal_account")) {
    await ctx.o.delete(portalUser).where(eq(portalUser.id, subject.user.id));
    await ctx.o
      .update(user)
      .set({ name: "Portal", image: null })
      .where(
        and(
          eq(user.id, subject.user.id),
          like(user.email, "%@portal-actor.invalid"),
        ),
      );
  }
  return { erased: plan.erase };
}

export async function exportSections(
  o: Pick<OrgDb, "select">,
  subject: LoadedSubject,
  ref: SubjectRef,
): Promise<{
  json: Record<string, unknown>;
  sections: DataExportSection[];
}> {
  const requests = await o
    .select({
      kind: dataSubjectRequest.kind,
      status: dataSubjectRequest.status,
      receivedAt: dataSubjectRequest.receivedAt,
      completedAt: dataSubjectRequest.completedAt,
    })
    .from(dataSubjectRequest)
    .where(
      and(
        eq(dataSubjectRequest.subjectKind, ref.kind),
        eq(dataSubjectRequest.subjectId, ref.id),
      ),
    )
    .orderBy(asc(dataSubjectRequest.receivedAt));
  const requestRows = requests.map((row) => ({
    kind: row.kind,
    status: row.status,
    receivedAt: row.receivedAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  }));
  if (subject.kind === "customer_contact") {
    const contact = subject.contact;
    const consents = await o
      .select({
        status: customerContactConsent.status,
        basis: customerContactConsent.basis,
        source: customerContactConsent.source,
        sourceDetail: customerContactConsent.sourceDetail,
        recordedAt: customerContactConsent.recordedAt,
      })
      .from(customerContactConsent)
      .where(eq(customerContactConsent.contactId, contact.id))
      .orderBy(asc(customerContactConsent.recordedAt));
    const orders = await o
      .select({
        number: serviceOrder.serviceOrderNumber,
        status: serviceOrder.status,
        openedAt: serviceOrder.openedAt,
      })
      .from(serviceOrder)
      .where(eq(serviceOrder.clientContactId, contact.id))
      .orderBy(asc(serviceOrder.openedAt));
    const contactRow = {
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      jobTitle: contact.jobTitle,
      customer: subject.customerName,
      primary: contact.isPrimary,
      createdAt: contact.createdAt.toISOString(),
      anonymisedAt: contact.anonymisedAt?.toISOString() ?? null,
    };
    const consentRows = consents.map((row) => ({
      status: row.status,
      basis: row.basis,
      source: row.source,
      detail: row.sourceDetail,
      recordedAt: row.recordedAt.toISOString(),
    }));
    const orderRows = orders.map((row) => ({
      number: row.number,
      status: row.status,
      openedAt: row.openedAt.toISOString(),
    }));
    return {
      json: {
        subject: { kind: ref.kind, id: ref.id },
        contact: contactRow,
        marketingConsent: consentRows,
        serviceOrders: orderRows,
        requests: requestRows,
      },
      sections: [
        { key: "contact", rows: [contactRow] },
        { key: "consent", rows: consentRows },
        { key: "serviceOrders", rows: orderRows },
        { key: "requests", rows: requestRows },
      ],
    };
  }
  const accesses = await o
    .select({
      customer: customer.name,
      status: customerPortalAccess.status,
      invitedAt: customerPortalAccess.invitedAt,
      acceptedAt: customerPortalAccess.acceptedAt,
      revokedAt: customerPortalAccess.revokedAt,
    })
    .from(customerPortalAccess)
    .leftJoin(customer, eq(customer.id, customerPortalAccess.customerId))
    .where(eq(customerPortalAccess.portalUserId, subject.user.id));
  const invitations = await o
    .select({
      email: portalInvitation.email,
      status: portalInvitation.status,
      createdAt: portalInvitation.createdAt,
      acceptedAt: portalInvitation.acceptedAt,
    })
    .from(portalInvitation)
    .where(eq(portalInvitation.email, subject.user.email.toLowerCase()));
  const accountRow = {
    name: subject.user.name,
    email: subject.user.email,
    createdAt: subject.user.createdAt.toISOString(),
  };
  const accessRows = accesses.map((row) => ({
    customer: row.customer ?? null,
    status: row.status,
    invitedAt: row.invitedAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  }));
  const invitationRows = invitations.map((row) => ({
    email: row.email,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null,
  }));
  return {
    json: {
      subject: { kind: ref.kind, id: ref.id },
      account: accountRow,
      portalAccess: accessRows,
      invitations: invitationRows,
      requests: requestRows,
    },
    sections: [
      { key: "contact", rows: [accountRow] },
      { key: "portalAccess", rows: accessRows },
      { key: "invitations", rows: invitationRows },
      { key: "requests", rows: requestRows },
    ],
  };
}
