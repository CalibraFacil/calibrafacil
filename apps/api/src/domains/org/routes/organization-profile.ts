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
    if (input.timeZone !== undefined) set.timeZone = input.timeZone;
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
