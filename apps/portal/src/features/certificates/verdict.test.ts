import { describe, expect, it } from "vitest";

import {
  buildScalarResults,
  describeDueDate,
  instrumentNextCalibration,
  summarizeConformity,
  type CertificateVerdict,
} from "./verdict";

const NOW = new Date("2026-06-14T12:00:00.000Z").getTime();

describe("instrumentNextCalibration", () => {
  const cert = {
    jobId: "CAL-2026-0094",
    performedAt: "2026-12-04T12:00:00.000Z",
  };
  const asset = {
    nextCalibrationDate: "2027-12-04",
    lastCalibrationDate: "2026-12-04",
    certificates: [{ jobId: "CAL-2026-0094" }],
  };

  it("returns the instrument's date, not anything on the certificate", () => {
    expect(instrumentNextCalibration(cert, asset)).toEqual({
      state: "ready",
      date: "2027-12-04",
    });
  });

  it("is null when the instrument has no schedule", () => {
    expect(
      instrumentNextCalibration(cert, { ...asset, nextCalibrationDate: null }),
    ).toBeNull();
  });

  it("is null for an older certificate: the schedule belongs to a newer calibration", () => {
    expect(
      instrumentNextCalibration(
        { jobId: "CAL-2025-0001", performedAt: "2025-12-01T12:00:00.000Z" },
        asset,
      ),
    ).toBeNull();
  });

  it("is null for a non-latest certificate when the instrument has no last calibration date", () => {
    expect(
      instrumentNextCalibration(
        { jobId: "CAL-2025-0001", performedAt: "2025-12-01T12:00:00.000Z" },
        { ...asset, lastCalibrationDate: null },
      ),
    ).toBeNull();
  });

  it("still shows the date for the latest certificate when the last calibration date is null", () => {
    expect(
      instrumentNextCalibration(cert, { ...asset, lastCalibrationDate: null }),
    ).toEqual({ state: "ready", date: "2027-12-04" });
  });
});

/** describeDueDate classifies an instrument's next-calibration date. */
describe("describeDueDate", () => {
  it("returns null when there is no due date", () => {
    expect(describeDueDate(null, NOW)).toBeNull();
    expect(describeDueDate("not-a-date", NOW)).toBeNull();
  });

  it("flags an overdue certificate as critical", () => {
    expect(describeDueDate("2026-05-01T00:00:00.000Z", NOW)).toEqual({
      tone: "critical",
      hint: "vencido",
    });
  });

  it("warns when the next calibration is within 30 days", () => {
    const result = describeDueDate("2026-07-01T12:00:00.000Z", NOW);
    expect(result?.tone).toBe("warning");
    expect(result?.hint).toMatch(/^vence em \d+ d$/);
  });

  it("marks a far-future due date as vigente", () => {
    expect(describeDueDate("2027-06-14T12:00:00.000Z", NOW)).toEqual({
      tone: "neutral",
      hint: "vigente",
    });
  });
});

function verdict(over: Partial<CertificateVerdict> = {}): CertificateVerdict {
  return {
    conformity: "CONFORMING",
    pointsTotal: 4,
    pointsWithin: 4,
    expandedUncertainty: "±0.1 g",
    ...over,
  };
}

const UNDECLARED = {
  tone: "neutral",
  label: "Sem declaração de conformidade",
  shortLabel: "Sem declaração",
  declared: false,
  pointsHint: undefined,
};

describe("summarizeConformity", () => {
  it("labels a conforming verdict with the points hint", () => {
    expect(summarizeConformity(verdict())).toEqual({
      tone: "ok",
      label: "Conforme",
      shortLabel: "Conforme",
      declared: true,
      pointsHint: "4/4 pontos",
    });
  });

  it("downgrades a non-conforming verdict to a warning tone", () => {
    expect(
      summarizeConformity(
        verdict({ conformity: "NON_CONFORMING", pointsWithin: 3 }),
      ),
    ).toEqual({
      tone: "warning",
      label: "Não conforme",
      shortLabel: "Não conforme",
      declared: true,
      pointsHint: "3/4 pontos",
    });
  });

  it("says 'sem declaração', never 'Aprovado', when no conformity is stated", () => {
    expect(
      summarizeConformity({
        conformity: "UNKNOWN",
        pointsTotal: 0,
        pointsWithin: 0,
        expandedUncertainty: null,
      }),
    ).toEqual(UNDECLARED);
    expect(summarizeConformity(null)).toEqual(UNDECLARED);
  });
});

describe("buildScalarResults", () => {
  const methodSnapshot = {
    name: "Massa",
    version: "1.0",
    formulas: [
      { outputKey: "erro_maximo", label: "Erro máximo", unit: "g" },
      { outputKey: "tendencia", label: "Tendência", unit: null },
      // Per-point / headline outputs are excluded from the scalar list.
      { outputKey: "margem_conformidade_apos", label: "Margem", unit: "g" },
      { outputKey: "incerteza_expandida_apos", label: "U", unit: "g" },
    ],
  };

  it("renders scalar outputs with their unit and skips margins/uncertainty", () => {
    const rows = buildScalarResults(methodSnapshot, {
      erro_maximo: 0.05,
      tendencia: -0.01,
      margem_conformidade_apos: [0.4, 1.2],
      incerteza_expandida_apos: [0.08],
    });

    expect(rows).toEqual([
      { key: "erro_maximo", label: "Erro máximo", value: "0,05 g" },
      { key: "tendencia", label: "Tendência", value: "-0,01" },
    ]);
  });

  it("drops non-numeric and missing results", () => {
    expect(buildScalarResults(methodSnapshot, { erro_maximo: "n/a" })).toEqual(
      [],
    );
    expect(buildScalarResults(null, null)).toEqual([]);
  });
});
