import type { OrgDb } from "@calibra-facil/db/for-org";
import { readLabTimeZone } from "../../lib/lab-time-zone";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";
import {
  asset,
  calibrationJob,
  customer,
  serviceOrder,
} from "@calibra-facil/db/schema";
import {
  IN_FLIGHT_JOB_STATUSES,
  RegulatedIntervalSchema,
  type CreateAssetInput,
} from "@calibra-facil/schemas";
import { and, eq, inArray, isNull, notInArray, type SQL } from "drizzle-orm";
import type { ServiceOrderStatus } from "@calibra-facil/shared";
import { findAssetTypeById } from "./asset-types";
import {
  normalizeAssetSpecificationsFromInput,
  resolveAssetBaseMeasurementUnit,
} from "./asset-measurement";
import { resolveAssetRegimeWrite } from "./asset-regime";
import {
  conflict,
  DomainError,
  invalid,
  notFound,
} from "../../lib/domain-errors";
import type { OrgContext } from "../../lib/org-context";
import { deriveRegulatedNextDate } from "./regulated-interval";
import { assertLinkableCatalogModel } from "./instrument-catalog";

type AssetRow = typeof asset.$inferSelect;

export async function assertAssetTagFree(
  o: Pick<OrgDb, "select">,
  labOrganizationId: string,
  tag: string,
  message = "Tag já está em uso",
) {
  const [existing] = await o
    .select({ id: asset.id })
    .from(asset)
    .innerJoin(customer, eq(asset.customerId, customer.id))
    .where(
      and(
        eq(asset.tag, tag),
        eq(customer.labOrganizationId, labOrganizationId),
      ),
    )
    .limit(1);
  if (existing) throw invalid("asset_tag_conflict", message);
}

type CreateLabAssetOptions = {
  resolveUnitId: () => Promise<number>;
  enforceRequiredSpecifications: boolean;
};

export async function createLabAsset(
  ctx: OrgContext,
  input: CreateAssetInput,
  options: CreateLabAssetOptions,
) {
  const [foundCustomer] = await ctx.o
    .select()
    .from(customer)
    .where(
      and(
        eq(customer.id, input.customerId),
        eq(customer.labOrganizationId, ctx.org),
      ),
    )
    .limit(1);
  if (!foundCustomer) {
    throw notFound("customer_not_found", "Cliente não encontrado");
  }

  await assertLinkableCatalogModel(ctx.o, input.modelId);

  const foundAssetType = await findAssetTypeById(input.assetTypeId, ctx.o);
  if (!foundAssetType) {
    throw notFound(
      "asset_type_not_found",
      "Tipo de instrumento não encontrado",
    );
  }

  await assertAssetTagFree(ctx.o, ctx.org, input.tag);

  const unitId = await options.resolveUnitId();
  const baseMeasurementUnitResult = resolveAssetBaseMeasurementUnit(
    foundAssetType,
    input.baseMeasurementUnit,
  );
  if (!baseMeasurementUnitResult.ok) {
    throw invalid(
      "asset_base_measurement_unit_required",
      baseMeasurementUnitResult.error,
    );
  }

  if (
    options.enforceRequiredSpecifications &&
    foundAssetType.definition &&
    input.specifications
  ) {
    for (const field of foundAssetType.definition) {
      if (!field.required) continue;
      const value = input.specifications[field.key];
      if (value === undefined || value === null || value === "") {
        throw invalid("invalid_request", `Campo obrigatório: ${field.label}`);
      }
    }
  }

  const labZone = await readLabTimeZone(ctx.o, ctx.org);
  const lastCalibrationDate = calendarDateFromInput(
    input.lastCalibrationDate,
    labZone,
  );
  const installedAt = calendarDateFromInput(input.installedAt, labZone);
  const normalizedSpecifications = normalizeAssetSpecificationsFromInput({
    specifications: input.specifications || null,
    definition: foundAssetType.definition,
    baseMeasurementUnit: baseMeasurementUnitResult.baseMeasurementUnit,
  });

  const regimeWrite = resolveAssetRegimeWrite({
    metrologyRegime: input.metrologyRegime,
    regulatedInterval: input.regulatedInterval,
    current: { metrologyRegime: "INDUSTRIAL", regulatedInterval: null },
  });
  const nextLegalVerificationDate = regimeWrite.regulatedInterval
    ? deriveRegulatedNextDate(regimeWrite.regulatedInterval, {
        lastVerificationDate: lastCalibrationDate,
        firstVerificationDate: lastCalibrationDate,
        installDate: installedAt,
      }).date
    : null;

  const [created] = await ctx.o
    .insert(asset)
    .values({
      unitId,
      customerId: foundCustomer.id,
      labOrganizationId: foundCustomer.labOrganizationId,
      assetTypeId: input.assetTypeId,
      name: input.name,
      manufacturer: input.manufacturer || null,
      model: input.model || null,
      modelId: input.modelId ?? null,
      serialNumber: input.serialNumber,
      tag: input.tag,
      status: input.status || "ACTIVE",
      baseMeasurementUnit: baseMeasurementUnitResult.baseMeasurementUnit,
      lastCalibrationDate,
      installedAt,
      comments: input.comments || null,
      specifications: normalizedSpecifications.specifications || null,
      metrologyRegime: regimeWrite.metrologyRegime,
      regulatedInterval: regimeWrite.regulatedInterval,
      nextLegalVerificationDate,
    })
    .returning();

  if (!created) {
    throw new DomainError({
      code: "asset_create_failed",
      status: 500,
      message: "Erro ao criar ativo",
    });
  }

  await ctx.audit("asset", created.id, {
    action: "create",
    changes: {
      asset: { old: null, new: created },
      unitConversions:
        normalizedSpecifications.conversions.length > 0
          ? normalizedSpecifications.conversions
          : undefined,
    },
  });

  return { created, assetType: foundAssetType };
}

type AssetRegimeAnchors = Pick<
  AssetRow,
  | "metrologyRegime"
  | "regulatedInterval"
  | "lastCalibrationDate"
  | "installedAt"
>;

export function planAssetRegimeUpdate(
  existing: AssetRegimeAnchors,
  input: {
    metrologyRegime: AssetRow["metrologyRegime"] | undefined;
    regulatedInterval: Parameters<
      typeof resolveAssetRegimeWrite
    >[0]["regulatedInterval"];
    lastCalibrationDate: Date | null | undefined;
    installedAt: Date | null | undefined;
  },
) {
  const touched =
    input.metrologyRegime !== undefined ||
    input.regulatedInterval !== undefined ||
    input.installedAt !== undefined ||
    input.lastCalibrationDate !== undefined;
  if (!touched) return null;

  const parsedCurrent = RegulatedIntervalSchema.safeParse(
    existing.regulatedInterval,
  );
  const regimeWrite = resolveAssetRegimeWrite({
    metrologyRegime: input.metrologyRegime,
    regulatedInterval: input.regulatedInterval,
    current: {
      metrologyRegime: existing.metrologyRegime,
      regulatedInterval: parsedCurrent.success ? parsedCurrent.data : null,
    },
  });
  const anchorDate =
    (input.lastCalibrationDate !== undefined
      ? input.lastCalibrationDate
      : existing.lastCalibrationDate) ?? null;
  const installAnchor =
    (input.installedAt !== undefined
      ? input.installedAt
      : existing.installedAt) ?? null;
  return {
    metrologyRegime: regimeWrite.metrologyRegime,
    regulatedInterval: regimeWrite.regulatedInterval,
    nextLegalVerificationDate: regimeWrite.regulatedInterval
      ? deriveRegulatedNextDate(regimeWrite.regulatedInterval, {
          lastVerificationDate: anchorDate,
          firstVerificationDate: anchorDate,
          installDate: installAnchor,
        }).date
      : null,
  };
}

export async function deleteLabAsset(
  ctx: OrgContext,
  existing: AssetRow,
  scope?: SQL,
) {
  const [deleted] = await ctx.o
    .update(asset)
    .set({ deletedAt: new Date() })
    .where(and(eq(asset.id, existing.id), scope, isNull(asset.deletedAt)))
    .returning();
  if (!deleted) throw notFound("asset_not_found", "Ativo nao encontrado");

  await assertNoOpenWork(ctx, existing);
  await ctx.audit("asset", existing.id, {
    action: "delete",
    changes: { asset: { old: existing, new: null } },
  });
}

const FINISHED_SERVICE_ORDER_STATUSES: ServiceOrderStatus[] = [
  "delivered",
  "closed",
  "canceled",
];

async function assertNoOpenWork(ctx: OrgContext, existing: AssetRow) {
  const [openJob] = await ctx.o
    .select({ id: calibrationJob.id })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.organizationId, existing.labOrganizationId),
        eq(calibrationJob.assetId, existing.id),
        inArray(calibrationJob.status, [...IN_FLIGHT_JOB_STATUSES]),
      ),
    )
    .limit(1);
  const [openOrder] = openJob
    ? []
    : await ctx.o
        .select({ id: serviceOrder.id })
        .from(serviceOrder)
        .where(
          and(
            eq(serviceOrder.organizationId, existing.labOrganizationId),
            eq(serviceOrder.assetId, existing.id),
            notInArray(serviceOrder.status, FINISHED_SERVICE_ORDER_STATUSES),
          ),
        )
        .limit(1);
  if (openJob || openOrder) {
    throw conflict(
      "asset_has_open_work",
      "O ativo possui calibrações ou ordens de serviço em andamento e não pode ser excluído",
    );
  }
}
