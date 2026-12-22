import { createRouter } from "../../../server/router";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";
import { accreditedScopeEndpoints } from "@calibra-facil/contracts";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import {
  accreditedScopeLine,
  assetType,
  calibrationMethod,
  laboratoryAccreditation,
} from "@calibra-facil/db/schema";
import { eq, and, asc, isNull, or } from "drizzle-orm";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { accreditationNumberText, unitKind } from "@calibra-facil/shared";
import { accreditationBodyName } from "@calibra-facil/shared/accreditation";
import {
  requireLabProtected,
  requirePermission,
  memberTimeZone,
  type AuthVariables,
} from "../../../middleware/permission";
import {
  requireUnitOperationalSettingsManager,
  resolveAccessibleUnitContext,
} from "../../org";
import { invalid, notFound } from "../../../lib/domain-errors";
import { laboratoryValidatedMethodIds } from "../../methods";
import { withOrg } from "../../../lib/org-context";
import { requestActor } from "../../../middleware/request-actor";

type ScopeLineRow = typeof accreditedScopeLine.$inferSelect;

type MethodRow = {
  id: number;
  parentId: number | null;
  name: string;
  version: number;
  status: string;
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
      status: calibrationMethod.status,
    })
    .from(calibrationMethod)
    .where(eq(calibrationMethod.organizationId, organizationId));
  return new Map(rows.map((row) => [row.id, row]));
}

async function refuseUnvalidatedLineages(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
  rootIds: readonly number[] | null,
): Promise<void> {
  if (rootIds === null || rootIds.length === 0) return;
  const byId = await loadMethodRows(executor, organizationId);
  const published = new Map<number, MethodRow>();
  for (const row of byId.values()) {
    if (row.status !== "PUBLISHED") continue;
    const rootId = rootOf(row.id, byId);
    const current = published.get(rootId);
    if (!current || row.version > current.version) published.set(rootId, row);
  }
  const candidates = rootIds.flatMap((rootId) => {
    const version = published.get(rootId);
    return version ? [version.id] : [];
  });
  const validated = await laboratoryValidatedMethodIds(
    executor,
    organizationId,
    candidates,
  );
  const missing = rootIds.flatMap((rootId) => {
    const version = published.get(rootId);
    if (version && validated.has(version.id)) return [];
    const row = version ?? byId.get(rootId);
    return [row ? `${row.name} (versão ${row.version})` : String(rootId)];
  });
  if (missing.length > 0) {
    throw invalid(
      "scope_line_method_not_validated",
      `Um método entra no escopo acreditado com a validação do laboratório registrada para a versão publicada: falta para ${missing.join(", ")}. Registre-a na página do método, em Registro de validação.`,
    );
  }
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
    "accreditationId",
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

async function unitAccreditations(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
  unitId: number,
) {
  return executor
    .select({
      id: laboratoryAccreditation.id,
      bodyCode: laboratoryAccreditation.bodyCode,
      bodyName: laboratoryAccreditation.bodyName,
      number: laboratoryAccreditation.number,
      scopeLabel: laboratoryAccreditation.scopeLabel,
    })
    .from(laboratoryAccreditation)
    .where(
      and(
        eq(laboratoryAccreditation.organizationId, organizationId),
        or(
          isNull(laboratoryAccreditation.unitId),
          eq(laboratoryAccreditation.unitId, unitId),
        ),
      ),
    )
    .orderBy(
      asc(laboratoryAccreditation.position),
      asc(laboratoryAccreditation.id),
    );
}

function accreditationOptionLabel(row: {
  bodyCode: string | null;
  bodyName: string | null;
  number: string;
  scopeLabel: string | null;
}): string {
  const body = accreditationBodyName({
    accreditationBodyCode: row.bodyCode,
    accreditationBody: row.bodyName,
  });
  const number = accreditationNumberText({
    accreditationBodyCode: row.bodyCode,
    accreditationBody: row.bodyName,
    accreditationNumber: row.number,
  });
  return [[body, number].filter(Boolean).join(" "), row.scopeLabel]
    .filter(Boolean)
    .join(" · ");
}

async function checkedAccreditationId(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
  unitId: number,
  accreditationId: number | null,
): Promise<number | null> {
  if (accreditationId === null) return null;
  const known = await unitAccreditations(executor, organizationId, unitId);
  if (!known.some((row) => row.id === accreditationId)) {
    throw invalid(
      "scope_line_accreditation_unknown",
      "Acreditação não encontrada para esta unidade",
    );
  }
  return accreditationId;
}

const PREFIX = "/api/accredited-scope";

export const accreditedScopeRouter = createRouter<{
  Variables: AuthVariables;
}>();

const labMiddleware = [...requireLabProtected];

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
          .select({
            id: assetType.id,
            name: assetType.name,
            slug: assetType.slug,
          })
          .from(assetType)
          .orderBy(asc(assetType.name)),
        listMethodLineages(tx, memberData.organizationId),
      ]);
      const accreditations = await unitAccreditations(
        tx,
        memberData.organizationId,
        unit.unitId,
      );

      return {
        lines,
        accreditations: accreditations.map((row) => ({
          id: row.id,
          label: accreditationOptionLabel(row),
        })),
        unit,
        assetTypes,
        methods,
      };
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
        const accreditationId =
          input.accreditationId === undefined
            ? undefined
            : await checkedAccreditationId(
                ctx.o,
                memberData.organizationId,
                unit.unitId,
                input.accreditationId,
              );
        const methodRootIds = await normalizeMethodRootIds(
          ctx.o,
          memberData.organizationId,
          input.methodRootIds ?? null,
        );
        await refuseUnvalidatedLineages(
          ctx.o,
          memberData.organizationId,
          methodRootIds,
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
              ...(accreditationId === undefined ? {} : { accreditationId }),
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
            accreditationId: accreditationId ?? null,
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
