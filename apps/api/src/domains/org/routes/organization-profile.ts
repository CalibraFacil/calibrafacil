import { createRouter } from "../../../server/router";
import { organizationProfileEndpoints } from "@calibra-facil/contracts";
import { eq } from "drizzle-orm";
import { organization } from "@calibra-facil/db/schema";
import { writeOrganizationAuditEvent } from "../../../lib/audit";
import { writeComplianceAuditEvent } from "../../../lib/compliance-audit";
import { invalid, notFound } from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";
import {
  type AuthVariables,
  memberTimeZone,
  requireRole,
} from "../../../middleware/permission";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";
import { mount } from "../../../lib/endpoint-mount";

/**
 * The laboratory profile.
 *
 * CNPJ, the accreditation claim (accrediting body, number, active toggle,
 * vigência window), the legal-metrology repair authorization, the address, the contacts
 * and the technical manager are `input: false` in Better Auth's
 * `organization/update` and are written only here: the role is checked on the
 * server, the write is bound to the member's own laboratory, and each change
 * leaves an audit event naming the fields (and the before/after of the
 * accreditation claim).
 */
const PROFILE_COLUMNS = {
  cnpj: organization.cnpj,
  accreditationNumber: organization.accreditationNumber,
  accreditationBodyCode: organization.accreditationBodyCode,
  accreditationBody: organization.accreditationBody,
  accreditationActive: organization.accreditationActive,
  accreditationValidFrom: organization.accreditationValidFrom,
  accreditationValidUntil: organization.accreditationValidUntil,
  permissionariaAuthorizationNumber:
    organization.permissionariaAuthorizationNumber,
  permissionariaAuthorizationState:
    organization.permissionariaAuthorizationState,
  street: organization.street,
  number: organization.number,
  complement: organization.complement,
  neighbourhood: organization.neighbourhood,
  city: organization.city,
  state: organization.state,
  cep: organization.cep,
  phone: organization.phone,
  email: organization.email,
  website: organization.website,
  technicalManagerName: organization.technicalManagerName,
  technicalManagerTitle: organization.technicalManagerTitle,
  timeZone: organization.timeZone,
};

type ProfileField = keyof typeof PROFILE_COLUMNS;

/** The profile fields stored as plain text (null clears them). */
const TEXT_FIELDS = [
  "cnpj",
  "accreditationNumber",
  "accreditationBodyCode",
  "accreditationBody",
  "permissionariaAuthorizationNumber",
  "permissionariaAuthorizationState",
  "street",
  "number",
  "complement",
  "neighbourhood",
  "city",
  "state",
  "cep",
  "phone",
  "email",
  "website",
  "technicalManagerName",
  "technicalManagerTitle",
] as const satisfies readonly ProfileField[];

/**
 * The fields that are the laboratory's identity and accreditation claim, and
 * its time zone (it decides the day every date of its records is read on):
 * the audit event records their before and after (the others only by name).
 */
const CLAIM_FIELDS = [
  "cnpj",
  "accreditationNumber",
  "accreditationBodyCode",
  "accreditationBody",
  "accreditationActive",
  "accreditationValidFrom",
  "accreditationValidUntil",
  "permissionariaAuthorizationNumber",
  "permissionariaAuthorizationState",
  "timeZone",
] as const satisfies readonly ProfileField[];

/** The accreditation claim proper, for the append-only compliance trail. */
const COMPLIANCE_CLAIM_FIELDS = CLAIM_FIELDS.filter(
  (field) => field !== "timeZone",
);

function auditValue(value: Date | string | boolean | null) {
  return value instanceof Date ? value.toISOString() : value;
}

function orgNotFound() {
  return notFound("not_found", "Organização não encontrada");
}

function isoOrNull(value: Date | null) {
  return value ? value.toISOString() : null;
}

const PREFIX = "/api/organization";

export const organizationProfileRouter = createRouter<{
  Variables: AuthVariables;
}>();

mount(
  organizationProfileRouter,
  PREFIX,
  organizationProfileEndpoints.update,
  [requireRole(["admin", "owner"])],
  async (c, { body }) => {
    const member = c.get("member");
    const input = body;

    const set: Partial<typeof organization.$inferInsert> = {};
    for (const key of TEXT_FIELDS) {
      const value = input[key];
      if (value !== undefined) set[key] = value;
    }
    if (input.accreditationActive !== undefined) {
      set.accreditationActive = input.accreditationActive;
    }
    // Changing the zone moves how instants are shown and which day they fall
    // on from now on; no stored value is rewritten, and an approved
    // certificate keeps the zone frozen in its input.
    if (input.timeZone !== undefined) set.timeZone = input.timeZone;
    // The vigência bounds are calendar days ("2026-10-15"); an instant from an
    // older client is read as the laboratory's day, in the zone this same
    // request may be setting.
    const boundZone = input.timeZone ?? memberTimeZone(member);
    if (input.accreditationValidFrom !== undefined) {
      set.accreditationValidFrom = calendarDateFromInput(
        input.accreditationValidFrom,
        boundZone,
      );
    }
    if (input.accreditationValidUntil !== undefined) {
      set.accreditationValidUntil = calendarDateFromInput(
        input.accreditationValidUntil,
        boundZone,
      );
    }
    const fields = Object.keys(set).filter(
      (key): key is ProfileField => key in PROFILE_COLUMNS,
    );

    const outcome = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [before] = await ctx.o
          .select(PROFILE_COLUMNS)
          .from(organization)
          .where(eq(organization.id, member.organizationId))
          .limit(1);
        if (!before) throw orgNotFound();
        if (fields.length === 0) return before;

        // The window must stay ordered once the change is merged with what is
        // stored (the schema checks it only when both bounds are sent).
        const from =
          set.accreditationValidFrom === undefined
            ? before.accreditationValidFrom
            : set.accreditationValidFrom;
        const until =
          set.accreditationValidUntil === undefined
            ? before.accreditationValidUntil
            : set.accreditationValidUntil;
        if (from && until && from.getTime() > until.getTime()) {
          throw invalid(
            "invalid_request",
            "O início da vigência não pode ser posterior ao fim",
          );
        }

        const [after] = await ctx.o
          .update(organization)
          .set(set)
          .where(eq(organization.id, member.organizationId))
          .returning(PROFILE_COLUMNS);
        if (!after) throw orgNotFound();

        await writeOrganizationAuditEvent(
          {
            organizationId: member.organizationId,
            actorUserId: ctx.actor.userId,
            actorMemberId: member.id,
            action: "organization.profile.updated",
            entityType: "organization",
            entityId: member.organizationId,
            details: {
              fields,
              claims: CLAIM_FIELDS.filter((field) =>
                fields.includes(field),
              ).map((field) => ({
                field,
                from: auditValue(before[field]),
                to: auditValue(after[field]),
              })),
            },
          },
          ctx.o,
        );

        // The append-only compliance trail records the accreditation claim
        // (body, number, active toggle, vigência window = the seal's settings)
        // with before and after, in this same transaction.
        const changedClaims = COMPLIANCE_CLAIM_FIELDS.filter((field) =>
          fields.includes(field),
        );
        if (changedClaims.length > 0) {
          await writeComplianceAuditEvent(
            {
              organizationId: member.organizationId,
              action: "accreditation.profile_changed",
              entityType: "organization",
              entityId: member.organizationId,
              changes: {
                fields: changedClaims,
                before: Object.fromEntries(
                  changedClaims.map((field) => [
                    field,
                    auditValue(before[field]),
                  ]),
                ),
                after: Object.fromEntries(
                  changedClaims.map((field) => [
                    field,
                    auditValue(after[field]),
                  ]),
                ),
              },
              performedBy: ctx.actor.userId,
              ipAddress: c.req.header("x-forwarded-for") ?? null,
            },
            ctx.o,
          );
        }
        return after;
      },
    );

    return {
      ...outcome,
      accreditationValidFrom: isoOrNull(outcome.accreditationValidFrom),
      accreditationValidUntil: isoOrNull(outcome.accreditationValidUntil),
    };
  },
);
