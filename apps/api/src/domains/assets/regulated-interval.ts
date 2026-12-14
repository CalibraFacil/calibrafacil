import type { RegulatedInterval } from "@calibra-facil/schemas";

import { deriveNextCalibrationDate } from "./portal-asset-interval.js";

export type RegulatedIntervalAnchors = {
  lastVerificationDate: Date | null;
  firstVerificationDate: Date | null;
  installDate: Date | null;
};

export type RegulatedNextDate = {
  date: Date | null;
  indicative: boolean;
  isCeiling: boolean;
};

export function deriveRegulatedNextDate(
  regulated: RegulatedInterval,
  anchors: RegulatedIntervalAnchors,
): RegulatedNextDate {
  const indicative =
    regulated.operationalizedByDelegate ||
    regulated.kind === "not_nationally_fixed";

  switch (regulated.kind) {
    case "not_nationally_fixed":
      return { date: null, indicative: true, isCeiling: false };

    case "fixed_months": {
      if (regulated.anchor === "calendar_year") {
        const anchorDate = anchors.lastVerificationDate;
        if (!anchorDate) return { date: null, indicative, isCeiling: false };
        const date = new Date(
          Date.UTC(anchorDate.getUTCFullYear() + 1, 11, 31),
        );
        return { date, indicative, isCeiling: false };
      }
      return {
        date: deriveNextCalibrationDate(
          anchors.lastVerificationDate,
          regulated.valueMonths,
        ),
        indicative,
        isCeiling: false,
      };
    }

    case "max_months_from_install":
      return {
        date: deriveNextCalibrationDate(
          anchors.installDate,
          regulated.valueMonths,
        ),
        indicative,
        isCeiling: true,
      };

    case "per_technology":
      return {
        date: deriveNextCalibrationDate(
          regulated.anchor === "first_verification"
            ? anchors.firstVerificationDate
            : anchors.lastVerificationDate,
          regulated.valueMonths,
        ),
        indicative,
        isCeiling: false,
      };
  }
}
