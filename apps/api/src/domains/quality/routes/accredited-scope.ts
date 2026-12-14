import { createRouter } from "../../../server/router";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";
import { accreditedScopeEndpoints } from "@calibra-facil/contracts";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import {
  accreditedScopeLine,
  assetType,
  calibrationMethod,
} from "@calibra-facil/db/schema";
import { eq, and, asc } from "drizzle-orm";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { unitKind } from "@calibra-facil/shared";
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

type MethodRow = {
  id: number;
  parentId: number | null;
  name: string;
  version: number;
};

function rootOf(id: number, byId: ReadonlyMap<number, MethodRow>): number {
  let current = id;
  const seen = new Set<number>();
  for (;;) {
    if (seen.has(current)) return current;
    seen.add(current);
    const parentId = byId.get(current)?.parentId;
    if (parentId == null || !byId.has(parentId)) return current;
    current = parentId;
  }
}

async function loadMethodRows(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
): Promise<Map<number, MethodRow>> {
  const rows = await executor
    .select({
      id: calibrationMethod.id,
      parentId: calibrationMethod.parentId,
      name: calibrationMethod.name,
      version: calibrationMethod.version,
    })
    .from(calibrationMethod)
    .where(eq(calibrationMethod.organizationId, organizationId));
  return new Map(rows.map((row) => [row.id, row]));
}

async function listMethodLineages(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
): Promise<Array<{ rootId: number; name: string; version: number }>> {
  const byId = await loadMethodRows(executor, organizationId);
  const latest = new Map<number, MethodRow>();
  for (const row of byId.values()) {
    const rootId = rootOf(row.id, byId);
    const current = latest.get(rootId);
    if (!current || row.version > current.version) latest.set(rootId, row);
  }
  return [...latest.entries()]
    .map(([rootId, row]) => ({ rootId, name: row.name, version: row.version }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

async function normalizeMethodRootIds(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
  ids: readonly number[] | null,
): Promise<number[] | null> {
  if (ids === null) return null;
  if (ids.length === 0) return [];
  const byId = await loadMethodRows(executor, organizationId);
  const unknown = ids.filter((id) => !byId.has(id));
  if (unknown.length > 0) {
    throw invalid(
      "scope_line_method_unknown",
      "Método não encontrado neste laboratório",
    );
  }
  return [...new Set(ids.map((id) => rootOf(id, byId)))].sort((a, b) => a - b);
}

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
    "assetTypeId",
    "methodRootIds",
  ] satisfies ReadonlyArray<keyof ScopeLineRow>;
  const changes: Record<string, { old: unknown; new: unknown }> = {};
  for (const key of keys) {
    const oldValue = before[key] ?? null;
    const newValue = after[key] ?? null;
    const oldText =
      oldValue instanceof Date
        ? oldValue.toISOString()
        : Array.isArray(oldValue)
          ? oldValue.join(",")
          : oldValue;
    const newText =
      newValue instanceof Date
        ? newValue.toISOString()
        : Array.isArray(newValue)
          ? newValue.join(",")
          : newValue;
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
      const [lines, assetTypes, methods] = await Promise.all([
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
          .select({ id: assetType.id, name: assetType.name })
          .from(assetType)
          .orderBy(asc(assetType.name)),
        listMethodLineages(tx, memberData.organizationId),
      ]);

      return { lines, unit, assetTypes, methods };
    });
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
      assetTypeId: input.assetTypeId ?? null,
      updatedBy: session.user.id,
    };

    return await withOrg(
      memberData.organizationId,
      requestActor(c),
      async (ctx) => {
        if (values.assetTypeId != null) {
          const [known] = await ctx.o
            .select({ id: assetType.id })
            .from(assetType)
            .where(eq(assetType.id, values.assetTypeId))
            .limit(1);
          if (!known) {
            throw invalid(
              "scope_line_asset_type_unknown",
              "Tipo de instrumento não encontrado",
            );
          }
        }
        const methodRootIds = await normalizeMethodRootIds(
          ctx.o,
          memberData.organizationId,
          input.methodRootIds ?? null,
        );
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
              methodRootIds,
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
            methodRootIds,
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
