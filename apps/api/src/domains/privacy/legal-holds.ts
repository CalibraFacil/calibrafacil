import type { LegalHold } from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  customer,
  customerContact,
  customerPortalAccess,
  legalHold,
  portalUser,
  serviceOrder,
  user,
} from "@calibra-facil/db/schema";
import type { LegalHoldSubjectKind } from "@calibra-facil/shared/country/privacy";
import { eq, inArray } from "drizzle-orm";

import { notFound } from "../../lib/domain-errors";

type HoldRow = typeof legalHold.$inferSelect;

export function legalHoldDto(
  row: HoldRow,
  subjectLabel: string | null,
  names: { placedBy: string | null; releasedBy: string | null } | null,
): LegalHold {
  return {
    id: row.id,
    subjectKind: row.subjectKind,
    subjectId: row.subjectId,
    subjectLabel,
    reason: row.reason,
    status: row.status,
    placedAt: row.placedAt.toISOString(),
    placedBy: names?.placedBy ?? null,
    releasedAt: row.releasedAt?.toISOString() ?? null,
    releasedBy: names?.releasedBy ?? null,
    releaseReason: row.releaseReason,
  };
}

function numericId(value: string): number | null {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function subjectLabelOf(
  o: Pick<OrgDb, "select">,
  kind: LegalHoldSubjectKind,
  subjectId: string,
): Promise<string | null> {
  if (kind === "portal_user") {
    const [access] = await o
      .select({ email: portalUser.email })
      .from(customerPortalAccess)
      .innerJoin(
        portalUser,
        eq(portalUser.id, customerPortalAccess.portalUserId),
      )
      .where(eq(customerPortalAccess.portalUserId, subjectId))
      .limit(1);
    return access?.email ?? null;
  }
  const id = numericId(subjectId);
  if (id === null) return null;
  if (kind === "customer") {
    const [row] = await o
      .select({ name: customer.name })
      .from(customer)
      .where(eq(customer.id, id))
      .limit(1);
    return row?.name ?? null;
  }
  if (kind === "customer_contact") {
    const [row] = await o
      .select({ name: customerContact.name, email: customerContact.email })
      .from(customerContact)
      .where(eq(customerContact.id, id))
      .limit(1);
    if (!row) return null;
    return row.name ?? row.email ?? null;
  }
  const [row] = await o
    .select({ number: serviceOrder.serviceOrderNumber })
    .from(serviceOrder)
    .where(eq(serviceOrder.id, id))
    .limit(1);
  return row?.number ?? null;
}

export async function assertHoldSubjectExists(
  o: Pick<OrgDb, "select">,
  kind: LegalHoldSubjectKind,
  subjectId: string,
): Promise<string | null> {
  const label = await subjectLabelOf(o, kind, subjectId);
  if (label === null && kind !== "customer_contact") {
    throw notFound("legal_hold_subject_not_found", "Registro não encontrado");
  }
  if (kind === "customer_contact") {
    const id = numericId(subjectId);
    const [row] =
      id === null
        ? []
        : await o
            .select({ id: customerContact.id })
            .from(customerContact)
            .where(eq(customerContact.id, id))
            .limit(1);
    if (!row) {
      throw notFound("legal_hold_subject_not_found", "Registro não encontrado");
    }
  }
  return label;
}

export async function holdDtos(
  o: Pick<OrgDb, "select">,
  rows: readonly HoldRow[],
): Promise<LegalHold[]> {
  const userIds = [
    ...new Set(
      rows.flatMap((row) =>
        [row.placedByUserId, row.releasedByUserId].filter(
          (id): id is string => id !== null,
        ),
      ),
    ),
  ];
  const people =
    userIds.length === 0
      ? []
      : await o
          .select({ id: user.id, name: user.name })
          .from(user)
          .where(inArray(user.id, userIds));
  const nameOf = (id: string | null) =>
    id === null
      ? null
      : (people.find((person) => person.id === id)?.name ?? null);
  const result: LegalHold[] = [];
  for (const row of rows) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const label = await subjectLabelOf(o, row.subjectKind, row.subjectId);
    result.push(
      legalHoldDto(row, label, {
        placedBy: nameOf(row.placedByUserId),
        releasedBy: nameOf(row.releasedByUserId),
      }),
    );
  }
  return result;
}
