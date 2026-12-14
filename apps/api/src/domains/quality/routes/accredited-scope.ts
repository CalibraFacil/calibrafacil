import { createRouter } from "../../../server/router";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";
import { accreditedScopeEndpoints } from "@calibra-facil/contracts";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { writeComplianceAuditEvent } from "../../../lib/compliance-audit";
import {
  accreditedScopeLine,
  accreditedScopeLineAuditLog,
  organization,
} from "@calibra-facil/db/schema";
import { eq, and, asc } from "drizzle-orm";
import { resolveScopeEnforcementMode, unitKind } from "@calibra-facil/shared";
import {
  requireLabProtected,
  requireOrgType,
  requirePermission,
  memberTimeZone,
  type AuthVariables,
} from "../../../middleware/permission";
import {
  requireUnitOperationalSettingsManager,
  resolveAccessibleUnitContext,
} from "../../org";
import { invalid, notFound } from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";

type ScopeLineRow = typeof accreditedScopeLine.$inferSelect;

function diffScopeLine(
  before: ScopeLineRow,
  after: ScopeLineRow,
): Record<string, { old: unknown; new: unknown }> {
  const keys = [
    "quantityKind",
    "rangeMin",
    "rangeMax",
    "rangeUnit",
    "cmcType",
    "cmcA",
    "cmcB",
    "cmcUnit",
    "coverageFactor",
    "description",
    "validFrom",
    "validUntil",
  ] satisfies ReadonlyArray<keyof ScopeLineRow>;
  const changes: Record<string, { old: unknown; new: unknown }> = {};
  for (const key of keys) {
    const oldValue = before[key] ?? null;
    const newValue = after[key] ?? null;
    const oldText =
      oldValue instanceof Date ? oldValue.toISOString() : oldValue;
    const newText =
      newValue instanceof Date ? newValue.toISOString() : newValue;
    if (oldText !== newText) {
      changes[key] = { old: oldText, new: newText };
    }
  }
  return changes;
}

const PREFIX = "/api/accredited-scope";

export const accreditedScopeRouter = createRouter<{
  Variables: AuthVariables;
}>();

const labMiddleware = [...requireLabProtected, requireOrgType("LAB")];

mount(
  accreditedScopeRouter,
  PREFIX,
  accreditedScopeEndpoints.list,
  labMiddleware,
  async (c) => {
    const memberData = c.get("member");
    requireUnitOperationalSettingsManager(memberData);
    const unit = resolveAccessibleUnitContext(memberData);

    return await orgDb(memberData.organizationId).transaction(async (tx) => {
      const [lines, [org]] = await Promise.all([
        tx
          .select()
          .from(accreditedScopeLine)
          .where(
            and(
              eq(accreditedScopeLine.organizationId, memberData.organizationId),
              eq(accreditedScopeLine.unitId, unit.unitId),
            ),
          )
          .orderBy(
            asc(accreditedScopeLine.quantityKind),
            asc(accreditedScopeLine.rangeMin),
          ),
        tx
          .select({
            scopeEnforcementMode: organization.scopeEnforcementMode,
            accreditationActive: organization.accreditationActive,
          })
          .from(organization)
          .where(eq(organization.id, memberData.organizationId))
          .limit(1),
      ]);

      return {
        lines,
        unit,
        enforcementMode: resolveScopeEnforcementMode({
          stored: org?.scopeEnforcementMode,
          accreditationActive: org?.accreditationActive,
        }),
        enforcementModeIsDefault: !org?.scopeEnforcementMode,
      };
    });
  },
);

mount(
  accreditedScopeRouter,
  PREFIX,
  accreditedScopeEndpoints.setEnforcementMode,
  [...labMiddleware, requirePermission({ settings: ["update"] })],
  async (c, { body: input }) => {
    const memberData = c.get("member");

    await withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      const [before] = await ctx.o
        .select({
          scopeEnforcementMode: organization.scopeEnforcementMode,
          accreditationActive: organization.accreditationActive,
        })
        .from(organization)
        .where(eq(organization.id, memberData.organizationId))
        .limit(1);

      const effectiveBefore = before
        ? resolveScopeEnforcementMode({
            stored: before.scopeEnforcementMode,
            accreditationActive: before.accreditationActive,
          })
        : null;

      await ctx.o
        .update(organization)
        .set({ scopeEnforcementMode: input.mode })
        .where(eq(organization.id, memberData.organizationId));

      if (
        before &&
        (effectiveBefore !== input.mode || !before.scopeEnforcementMode)
      ) {
        await ctx.o.insert(accreditedScopeLineAuditLog).values({
          scopeLineId: null,
          organizationId: memberData.organizationId,
          action: "enforcement_mode_change",
          changes: {
            scopeEnforcementMode: {
              old: effectiveBefore,
              new: input.mode,
            },
            wasDefault: !before.scopeEnforcementMode,
          },
          performedBy: ctx.actor.userId,
          ipAddress: ctx.actor.ipAddress,
        });
        await writeComplianceAuditEvent(
          {
            organizationId: memberData.organizationId,
            action: "accreditation.scope_enforcement_changed",
            entityType: "organization",
            entityId: memberData.organizationId,
            changes: {
              before: {
                scopeEnforcementMode: effectiveBefore,
                wasDefault: !before.scopeEnforcementMode,
              },
              after: { scopeEnforcementMode: input.mode },
            },
            performedBy: ctx.actor.userId,
            ipAddress: c.req.header("x-forwarded-for") || null,
          },
          ctx.o,
        );
      }
    });

    return {
      message:
        input.mode === "enforce"
          ? "Guarda de escopo ativada: violações bloqueiam a emissão acreditada"
          : "Guarda de escopo em modo aviso",
      enforcementMode: input.mode,
    };
  },
);

mount(
  accreditedScopeRouter,
  PREFIX,
  accreditedScopeEndpoints.save,
  labMiddleware,
  async (c, { body: input }) => {
    const memberData = c.get("member");
    const session = c.get("session");
    requireUnitOperationalSettingsManager(memberData);
    const unit = resolveAccessibleUnitContext(memberData);

    if (
      unitKind(input.rangeUnit) !== input.quantityKind ||
      unitKind(input.cmcUnit) !== input.quantityKind
    ) {
      throw invalid(
        "scope_line_unit_mismatch",
        "Unidades incompatíveis com a grandeza da linha",
      );
    }

    const values = {
      quantityKind: input.quantityKind,
      rangeMin: input.rangeMin,
      rangeMax: input.rangeMax,
      rangeUnit: input.rangeUnit,
      cmcType: input.cmcType,
      cmcA: input.cmcA,
      cmcB: input.cmcType === "linear" ? (input.cmcB ?? null) : null,
      cmcUnit: input.cmcUnit,
      description: input.description ?? null,
      validFrom: calendarDateFromInput(
        input.validFrom,
        memberTimeZone(memberData),
      ),
      validUntil: calendarDateFromInput(
        input.validUntil,
        memberTimeZone(memberData),
      ),
      updatedBy: session.user.id,
    };

    return await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) => {
        if (input.id != null) {
          const [existing] = await ctx.o
            .select()
            .from(accreditedScopeLine)
            .where(
              and(
                eq(accreditedScopeLine.id, input.id),
                eq(
                  accreditedScopeLine.organizationId,
                  memberData.organizationId,
                ),
                eq(accreditedScopeLine.unitId, unit.unitId),
              ),
            )
            .limit(1);
          if (!existing) {
            throw notFound(
              "scope_line_not_found",
              "Linha de escopo não encontrada",
            );
          }

          const [updated] = await ctx.o
            .update(accreditedScopeLine)
            .set({
              ...values,
              coverageFactor: input.coverageFactor ?? existing.coverageFactor,
            })
            .where(eq(accreditedScopeLine.id, existing.id))
            .returning();

          if (!updated) {
            throw notFound(
              "scope_line_not_found",
              "Linha de escopo não encontrada",
            );
          }
          await ctx.audit("accreditedScopeLine", existing.id, {
            action: "update",
            changes: diffScopeLine(existing, updated),
          });

          return {
            message: "Linha de escopo atualizada",
            data: updated,
            unit,
          };
        }

        const [created] = await ctx.o
          .insert(accreditedScopeLine)
          .values({
            organizationId: memberData.organizationId,
            unitId: unit.unitId,
            ...values,
            coverageFactor: input.coverageFactor ?? 2,
          })
          .returning();

        if (!created) throw new Error("Falha ao criar linha de escopo");
        await ctx.audit("accreditedScopeLine", created.id, {
          action: "create",
          changes: null,
        });

        return {
          message: "Linha de escopo adicionada",
          data: created,
          unit,
        };
      },
    );
  },
);

mount(
  accreditedScopeRouter,
  PREFIX,
  accreditedScopeEndpoints.delete,
  labMiddleware,
  async (c, { params }) => {
    const memberData = c.get("member");
    const { id } = params;
    requireUnitOperationalSettingsManager(memberData);
    const unit = resolveAccessibleUnitContext(memberData);

    await withOrg(memberData.organizationId, requestActor(c), async (ctx) => {
      const [deleted] = await ctx.o
        .delete(accreditedScopeLine)
        .where(
          and(
            eq(accreditedScopeLine.id, id),
            eq(accreditedScopeLine.organizationId, memberData.organizationId),
            eq(accreditedScopeLine.unitId, unit.unitId),
          ),
        )
        .returning();

      if (!deleted) {
        throw notFound(
          "scope_line_not_found",
          "Linha de escopo não encontrada",
        );
      }

      await ctx.audit("accreditedScopeLine", deleted.id, {
        action: "delete",
        changes: null,
      });
    });
    return { message: "Linha de escopo removida" };
  },
);
