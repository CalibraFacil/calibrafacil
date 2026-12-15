import { describe, expect, it } from "vitest";
import { decideAssetCalibrationAdvance } from "./asset-calibration-advance";

const BASE_ASSET = {
  lastCalibrationDate: null,
  calibrationIntervalMonths: null,
  regulatedInterval: null,
  installedAt: null,
};

describe("decideAssetCalibrationAdvance", () => {
  it("returns null when the job carries no calibration date", () => {
    expect(
      decideAssetCalibrationAdvance({
        calibrationDate: null,
        asset: BASE_ASSET,
      }),
    ).toBeNull();
  });

  it("is forward-only: an older or equal calibration never rewinds the asset", () => {
    const asset = {
      ...BASE_ASSET,
      lastCalibrationDate: new Date("2026-06-01T00:00:00.000Z"),
    };
    expect(
      decideAssetCalibrationAdvance({
        calibrationDate: new Date("2026-01-01T00:00:00.000Z"),
        asset,
      }),
    ).toBeNull();
    expect(
      decideAssetCalibrationAdvance({
        calibrationDate: new Date("2026-06-01T00:00:00.000Z"),
        asset,
      }),
    ).toBeNull();
  });

  it("REQ-CAL-003: work done later on the day already recorded is not a second advance (the stored date names a day)", () => {
    const asset = {
      ...BASE_ASSET,
      lastCalibrationDate: new Date("2026-06-15T00:00:00.000Z"),
    };
    expect(
      decideAssetCalibrationAdvance({
        calibrationDate: new Date("2026-06-15T13:00:00.000Z"),
        asset,
      }),
    ).toBeNull();
    expect(
      decideAssetCalibrationAdvance({
        calibrationDate: new Date("2026-06-16T00:30:00.000Z"),
        asset,
      }),
    ).toBeNull();
    expect(
      decideAssetCalibrationAdvance({
        calibrationDate: new Date("2026-06-16T03:10:00.000Z"),
        asset,
      }),
    ).not.toBeNull();
  });

  it("advances last_calibration_date and derives next from the customer interval", () => {
    const advance = decideAssetCalibrationAdvance({
      calibrationDate: new Date("2026-06-15T00:00:00.000Z"),
      asset: {
        ...BASE_ASSET,
        lastCalibrationDate: new Date("2025-06-15T00:00:00.000Z"),
        calibrationIntervalMonths: 12,
      },
    });
    expect(advance).toEqual({
      lastCalibrationDate: new Date("2026-06-15T00:00:00.000Z"),
      nextCalibrationDate: new Date("2027-06-15T00:00:00.000Z"),
    });
  });

  it("derives a null next date when the customer has not set an interval (REQ-INTERVAL-003 — the lab never authors one)", () => {
    const advance = decideAssetCalibrationAdvance({
      calibrationDate: new Date("2026-06-15T00:00:00.000Z"),
      asset: BASE_ASSET,
    });
    expect(advance).toEqual({
      lastCalibrationDate: new Date("2026-06-15T00:00:00.000Z"),
      nextCalibrationDate: null,
    });
  });

  it("re-derives the regulated verification date for a LEGAL asset (Track 2)", () => {
    const advance = decideAssetCalibrationAdvance({
      calibrationDate: new Date("2026-06-15T00:00:00.000Z"),
      asset: {
        ...BASE_ASSET,
        calibrationIntervalMonths: 6,
        regulatedInterval: {
          kind: "fixed_months",
          valueMonths: 12,
          anchor: "last_verification",
          regulationReference: "Portaria Inmetro nº 157/2022",
          operationalizedByDelegate: false,
        },
      },
    });
    expect(advance?.nextLegalVerificationDate).toEqual(
      new Date("2027-06-15T00:00:00.000Z"),
    );
  });

  it("does not emit a legal date for a non-regulated asset (no fabricated Track-2 write)", () => {
    const advance = decideAssetCalibrationAdvance({
      calibrationDate: new Date("2026-06-15T00:00:00.000Z"),
      asset: { ...BASE_ASSET, calibrationIntervalMonths: 12 },
    });
    expect(advance).not.toBeNull();
    expect(advance && "nextLegalVerificationDate" in advance).toBe(false);
  });

  it("Germany: a late Eichung continues the old period, in the lab's zone", () => {
    const advance = decideAssetCalibrationAdvance({
      calibrationDate: new Date("2026-02-10T09:00:00.000Z"),
      timeZone: "Europe/Berlin",
      asset: {
        ...BASE_ASSET,
        lastCalibrationDate: new Date("2023-11-02T00:00:00.000Z"),
        nextLegalVerificationDate: new Date("2025-12-31T00:00:00.000Z"),
        regulatedInterval: {
          kind: "ends_on_december_31",
          valueMonths: 24,
          continueLatePeriod: true,
          regulationReference: "Mess- und Eichverordnung (MessEV)",
          operationalizedByDelegate: false,
        },
      },
    });
    expect(advance?.nextLegalVerificationDate?.toISOString()).toBe(
      "2027-12-31T00:00:00.000Z",
    );
  });

  it("Mexico: a verification at 23:30 on 31 December in Mexico City falls in that year's window", () => {
    const advance = decideAssetCalibrationAdvance({
      calibrationDate: new Date("2026-01-01T05:30:00.000Z"),
      timeZone: "America/Mexico_City",
      asset: {
        ...BASE_ASSET,
        regulatedInterval: {
          kind: "window",
          windows: [
            { from: "01-01", to: "03-31" },
            { from: "07-01", to: "09-30" },
          ],
          regulationReference: "NOM-010-SCFI-1994",
          operationalizedByDelegate: false,
        },
      },
    });
    expect(advance?.lastCalibrationDate.toISOString()).toBe(
      "2025-12-31T00:00:00.000Z",
    );
    expect(advance?.nextLegalVerificationDate?.toISOString()).toBe(
      "2026-03-31T00:00:00.000Z",
    );
  });
});
