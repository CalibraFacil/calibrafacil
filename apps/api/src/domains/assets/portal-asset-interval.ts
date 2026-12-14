export type PortalIntervalWriteInput = {
  asset: { customerId: number } | null;
  scopedCustomerIds: readonly number[];
};

export type PortalIntervalWriteDecision =
  | { allowed: true }
  | { allowed: false; status: 404; reason: "asset_not_found" };

export function decidePortalIntervalWrite(
  input: PortalIntervalWriteInput,
): PortalIntervalWriteDecision {
  const { asset, scopedCustomerIds } = input;

  if (!asset || !scopedCustomerIds.includes(asset.customerId)) {
    return { allowed: false, status: 404, reason: "asset_not_found" };
  }

  return { allowed: true };
}

export function deriveNextCalibrationDate(
  lastCalibrationDate: Date | null,
  intervalMonths: number,
): Date | null {
  if (!lastCalibrationDate) return null;

  const year = lastCalibrationDate.getUTCFullYear();
  const month = lastCalibrationDate.getUTCMonth();
  const day = lastCalibrationDate.getUTCDate();

  const absoluteMonth = month + intervalMonths;
  const targetYear = year + Math.floor(absoluteMonth / 12);
  const targetMonth = ((absoluteMonth % 12) + 12) % 12;

  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, targetMonth + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      clampedDay,
      lastCalibrationDate.getUTCHours(),
      lastCalibrationDate.getUTCMinutes(),
      lastCalibrationDate.getUTCSeconds(),
      lastCalibrationDate.getUTCMilliseconds(),
    ),
  );
}
