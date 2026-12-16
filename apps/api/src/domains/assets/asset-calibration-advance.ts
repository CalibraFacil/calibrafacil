import type { AuditFact } from "@calibra-facil/contracts/audit-facts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { asset, assetAuditLog } from "@calibra-facil/db/schema";
import { RegulatedIntervalSchema } from "@calibra-facil/schemas";
import { calendarDateKey, toCalendarDate } from "@calibra-facil/shared";
import { and, eq, isNull } from "drizzle-orm";
import { readLabTimeZone } from "../../lib/lab-time-zone";
import { deriveNextCalibrationDate } from "./portal-asset-interval";
import { deriveRegulatedNextDate } from "./regulated-interval";

export type AssetCalibrationAdvanceInput = {
  calibrationDate: Date | null;
  timeZone?: string;
  asset: {
    lastCalibrationDate: Date | null;
    calibrationIntervalMonths: number | null;
    regulatedInterval: unknown;
    installedAt: Date | null;
    nextLegalVerificationDate?: Date | null;
  };
};

export type AssetCalibrationAdvance = {
  lastCalibrationDate: Date;
  nextCalibrationDate: Date | null;
  nextLegalVerificationDate?: Date | null;
};

export function decideAssetCalibrationAdvance(
  input: AssetCalibrationAdvanceInput,
): AssetCalibrationAdvance | null {
  if (!input.calibrationDate) return null;
  const calibrationDate = toCalendarDate(input.calibrationDate, input.timeZone);

  const { lastCalibrationDate, calibrationIntervalMonths } = input.asset;
  if (
    lastCalibrationDate !== null &&
    calendarDateKey(lastCalibrationDate, input.timeZone) >=
      calendarDateKey(calibrationDate, input.timeZone)
  ) {
    return null;
  }

  const advance: AssetCalibrationAdvance = {
    lastCalibrationDate: calibrationDate,
    nextCalibrationDate:
      calibrationIntervalMonths === null
        ? null
        : deriveNextCalibrationDate(calibrationDate, calibrationIntervalMonths),
  };

  const parsedRegulated = RegulatedIntervalSchema.safeParse(
    input.asset.regulatedInterval,
  );
  if (parsedRegulated.success && parsedRegulated.data !== null) {
    advance.nextLegalVerificationDate = deriveRegulatedNextDate(
      parsedRegulated.data,
      {
        lastVerificationDate: calibrationDate,
        firstVerificationDate: calibrationDate,
        installDate: input.asset.installedAt,
        previousDueDate: input.asset.nextLegalVerificationDate ?? null,
      },
    ).date;
  }

  return advance;
}

export type AssetCalibrationAdvanceApplied = {
  assetId: number;
  labOrganizationId: string;
  previous: {
    lastCalibrationDate: Date | null;
    nextCalibrationDate: Date | null;
    nextLegalVerificationDate: Date | null;
  };
  next: AssetCalibrationAdvance;
};

export async function advanceAssetCalibrationDates(
  o: OrgDb,
  input: {
    assetId: number | null;
    calibrationDate: Date | null;
    performedBy: string;
    source: "job_approval" | "job_approval_reconciliation";
  },
): Promise<AssetCalibrationAdvanceApplied | null> {
  if (input.assetId === null) return null;
  const assetId = input.assetId;

  const [existing] = await o
    .select({
      id: asset.id,
      labOrganizationId: asset.labOrganizationId,
      lastCalibrationDate: asset.lastCalibrationDate,
      nextCalibrationDate: asset.nextCalibrationDate,
      nextLegalVerificationDate: asset.nextLegalVerificationDate,
      calibrationIntervalMonths: asset.calibrationIntervalMonths,
      regulatedInterval: asset.regulatedInterval,
      installedAt: asset.installedAt,
    })
    .from(asset)
    .where(and(eq(asset.id, assetId), isNull(asset.deletedAt)))
    .limit(1);
  if (!existing) return null;

  const advance = decideAssetCalibrationAdvance({
    calibrationDate: input.calibrationDate,
    asset: existing,
    timeZone: await readLabTimeZone(o, existing.labOrganizationId),
  });
  if (!advance) return null;

  await o
    .update(asset)
    .set({ ...advance, updatedAt: new Date() })
    .where(eq(asset.id, existing.id));

  const changes: Record<string, { old: unknown; new: unknown }> = {
    lastCalibrationDate: {
      old: existing.lastCalibrationDate,
      new: advance.lastCalibrationDate,
    },
    nextCalibrationDate: {
      old: existing.nextCalibrationDate,
      new: advance.nextCalibrationDate,
    },
  };
  if (advance.nextLegalVerificationDate !== undefined) {
    changes.nextLegalVerificationDate = {
      old: existing.nextLegalVerificationDate,
      new: advance.nextLegalVerificationDate,
    };
  }
  await o.insert(assetAuditLog).values({
    organizationId: existing.labOrganizationId,
    assetId: existing.id,
    action: "update",
    changes: { source: input.source, ...changes },
    performedBy: input.performedBy,
  });

  return {
    assetId: existing.id,
    labOrganizationId: existing.labOrganizationId,
    previous: {
      lastCalibrationDate: existing.lastCalibrationDate,
      nextCalibrationDate: existing.nextCalibrationDate,
      nextLegalVerificationDate: existing.nextLegalVerificationDate,
    },
    next: advance,
  };
}

export async function revertAssetCalibrationAdvance(
  o: OrgDb,
  applied: AssetCalibrationAdvanceApplied,
  params: { performedBy: string; fact: AuditFact },
): Promise<void> {
  const restored = await o
    .update(asset)
    .set({
      lastCalibrationDate: applied.previous.lastCalibrationDate,
      nextCalibrationDate: applied.previous.nextCalibrationDate,
      ...(applied.next.nextLegalVerificationDate !== undefined
        ? {
            nextLegalVerificationDate:
              applied.previous.nextLegalVerificationDate,
          }
        : {}),
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(asset.id, applied.assetId),
        eq(asset.lastCalibrationDate, applied.next.lastCalibrationDate),
      ),
    )
    .returning({ id: asset.id });
  if (restored.length === 0) return;

  await o.insert(assetAuditLog).values({
    organizationId: applied.labOrganizationId,
    assetId: applied.assetId,
    action: "update",
    changes: {
      source: "job_approval_reverted",
      fact: params.fact,
      lastCalibrationDate: {
        old: applied.next.lastCalibrationDate,
        new: applied.previous.lastCalibrationDate,
      },
      nextCalibrationDate: {
        old: applied.next.nextCalibrationDate,
        new: applied.previous.nextCalibrationDate,
      },
    },
    performedBy: params.performedBy,
  });
}
