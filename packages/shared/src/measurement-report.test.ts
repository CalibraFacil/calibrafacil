import { describe, expect, it } from "vitest";

import {
  combinedUncertaintyKeys,
  decimalPlacesOf,
  effectiveDegreesOfFreedomKeys,
  formatAtDecimalPlaces,
  formatCombinedUncertainty,
  formatCoverageFactorValue,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
  formatNominalPoint,
  formatOnReportGrid,
  formatReading,
  reportGrid,
  resolutionDecimalPlaces,
} from "./measurement-report";

const AUY220 = {
  m_ref: [9.9999988, 20, 50.000006, 99.999988, 200],
  indicacao: [10, 19.9999, 50.0001, 99.9999, 200],
  erro: [0.0000012, -0.0001, 0.000094, -0.000088, 0],
  u_combinada: [
    0.00010853040664563396, 0.0001970103072599756, 0.00044990628653828195,
    0.0008956038275003835, 0.0017831855390470915,
  ],
  fator_k: [
    2.018280349205883, 2.010428854013973, 2.000063463197792, 2.0000111869354855,
    2.0000026911604296,
  ],
  u_expandida: [
    0.0002190447870242066, 0.0003960752062536134, 0.0008998411255682143,
    0.0017912176740630058, 0.0035663758769325445,
  ],
  veff: [
    138.741287691084, 241.0325947404267, 40972.10211211111, 285944.169545989,
    10110814.30216711,
  ],
  resolution: 0.0001,
};

describe("rule 1: expanded uncertainty at two significant digits", () => {
  it("keeps the trailing zero rounding produces", () => {
    expect(AUY220.u_expandida.map(formatExpandedUncertainty)).toEqual([
      "0,00022",
      "0,00040",
      "0,00090",
      "0,0018",
      "0,0036",
    ]);
  });

  it("carries into the next decade with two digits (0,000996 → 0,0010)", () => {
    expect(formatExpandedUncertainty(0.000996)).toBe("0,0010");
  });

  it("rounds above the units without decimals (123 → 120)", () => {
    expect(formatExpandedUncertainty(123)).toBe("120");
    expect(reportGrid(123)).toEqual({
      uncertainty: 120,
      exponent: 1,
      decimals: 0,
    });
  });

  it("has no grid without a usable U", () => {
    expect(reportGrid(null)).toBeNull();
    expect(reportGrid(0)).toBeNull();
    expect(reportGrid(Number.NaN)).toBeNull();
    expect(formatExpandedUncertainty(undefined)).toBeNull();
  });
});

describe("rule 2: the result on U's last significant digit", () => {
  it("rounds the error to U's decimal place, zeros kept", () => {
    const errors = AUY220.erro.map((value, index) =>
      formatOnReportGrid(value, reportGrid(AUY220.u_expandida[index])),
    );
    expect(errors).toEqual([
      "0,00000",
      "-0,00010",
      "0,00009",
      "-0,0001",
      "0,0000",
    ]);
  });

  it("never prints a signed zero", () => {
    expect(formatOnReportGrid(-0.0000012, reportGrid(0.00022))).toBe("0,00000");
    expect(formatAtDecimalPlaces(-0.00004, 4)).toBe("0,0000");
    expect(formatAtDecimalPlaces(-0.00006, 4)).toBe("-0,0001");
  });

  it("rounds onto tens when U is in the tens", () => {
    expect(formatOnReportGrid(1234.5, reportGrid(123))).toBe("1230");
  });

  it("keeps the value's own digits, never padded, without U", () => {
    expect(formatOnReportGrid(0.30000000000000004, null)).toBe("0,3");
    expect(formatOnReportGrid(10, null)).toBe("10");
    expect(formatOnReportGrid(null, null)).toBeNull();
  });
});

describe("rule 3: a reading at the instrument's resolution", () => {
  it("writes the zeros the display showed (d = 0,0001 g)", () => {
    expect(
      AUY220.indicacao.map((value) =>
        formatReading(value, { resolution: AUY220.resolution }),
      ),
    ).toEqual(["10,0000", "19,9999", "50,0001", "99,9999", "200,0000"]);
  });

  it("is not given U's finer decimals (U = 0,00022 g, d = 0,0001 g)", () => {
    expect(
      formatReading(10, {
        resolution: AUY220.resolution,
        grid: reportGrid(AUY220.u_expandida[0]),
      }),
    ).toBe("10,0000");
  });

  it("is rounded to U's place when U's grid is coarser", () => {
    expect(
      formatReading(99.9999, { resolution: 0.0001, grid: reportGrid(0.012) }),
    ).toBe("100,000");
  });

  it("keeps a recorded digit below the resolution instead of hiding it", () => {
    expect(formatReading(10.00005, { resolution: 0.0001 })).toBe("10,00005");
  });

  it("invents no zero when the resolution is unknown", () => {
    expect(formatReading(10)).toBe("10");
    expect(formatReading(19.9999)).toBe("19,9999");
    expect(formatReading(19.9999, { grid: reportGrid(0.012) })).toBe("20,000");
  });

  it("reads the decimal places of a resolution", () => {
    expect(resolutionDecimalPlaces(0.0001)).toBe(4);
    expect(resolutionDecimalPlaces(0.5)).toBe(1);
    expect(resolutionDecimalPlaces(5)).toBe(0);
    expect(resolutionDecimalPlaces(5e-7)).toBe(7);
    expect(resolutionDecimalPlaces(0)).toBeNull();
    expect(resolutionDecimalPlaces(-0.1)).toBeNull();
    expect(resolutionDecimalPlaces(0.1 + 0.2)).toBeNull();
    expect(decimalPlacesOf(9999.99)).toBe(2);
  });
});

describe("rule 4: u_c with one more significant digit than U", () => {
  it("writes three significant digits, zeros kept", () => {
    expect(AUY220.u_combinada.map(formatCombinedUncertainty)).toEqual([
      "0,000109",
      "0,000197",
      "0,000450",
      "0,000896",
      "0,00178",
    ]);
  });

  it("multiplies out to the printed U at every point of the record", () => {
    AUY220.u_combinada.forEach((uc, index) => {
      const printedUc = Number(
        formatCombinedUncertainty(uc)?.replace(",", "."),
      );
      const printedK = Number(
        formatCoverageFactorValue(AUY220.fator_k[index])?.replace(",", "."),
      );
      expect(formatExpandedUncertainty(printedK * printedUc)).toBe(
        formatExpandedUncertainty(AUY220.u_expandida[index]),
      );
    });
  });

  it("is empty when missing", () => {
    expect(formatCombinedUncertainty(null)).toBeNull();
    expect(formatCombinedUncertainty(0)).toBe("0");
  });
});

describe("rule 5: ν_eff truncated, as the engine entered the t table", () => {
  it("truncates, never rounds (38,74 → 38, not 39)", () => {
    expect(formatEffectiveDegreesOfFreedom(38.741287691084)).toBe("38");
    expect(formatEffectiveDegreesOfFreedom(8.999)).toBe("8");
    expect(formatEffectiveDegreesOfFreedom(100)).toBe("100");
  });

  it("reports a finite ν above 100 as >100, not as a long integer", () => {
    expect(AUY220.veff.map(formatEffectiveDegreesOfFreedom)).toEqual([
      ">100",
      ">100",
      ">100",
      ">100",
      "∞",
    ]);
    expect(formatEffectiveDegreesOfFreedom(1314.2)).toBe(">100");
    expect(formatEffectiveDegreesOfFreedom(19302)).toBe(">100");
  });

  it("prints ∞ for the methods' 10⁹ (no Type A term) and for Infinity", () => {
    expect(formatEffectiveDegreesOfFreedom(1e9)).toBe("∞");
    expect(formatEffectiveDegreesOfFreedom(Number.POSITIVE_INFINITY)).toBe("∞");
    expect(formatEffectiveDegreesOfFreedom("Infinity")).toBe("∞");
    expect(formatEffectiveDegreesOfFreedom("infinito")).toBe("∞");
    expect(formatEffectiveDegreesOfFreedom("15.4")).toBe("15");
  });

  it("is empty for a missing or impossible ν", () => {
    expect(formatEffectiveDegreesOfFreedom(null)).toBeNull();
    expect(formatEffectiveDegreesOfFreedom(Number.NaN)).toBeNull();
    expect(formatEffectiveDegreesOfFreedom(0)).toBeNull();
  });
});

describe("rule 6: k at two decimals", () => {
  it("formats k", () => {
    expect(formatCoverageFactorValue(2.018280349205883)).toBe("2,02");
    expect(formatCoverageFactorValue(2)).toBe("2,00");
    expect(formatCoverageFactorValue(null)).toBeNull();
  });
});

describe("which outputs are ν_eff and u_c", () => {
  const formulas = [
    {
      outputKey: "u_repetibilidade",
      reporting: { role: "uncertainty_component" },
    },
    {
      outputKey: "u_combinada",
      expression: "sqrt(u_repetibilidade ^ 2 + u_res ^ 2)",
      reporting: { role: "uncertainty_component" },
    },
    {
      outputKey: "veff",
      expression: "if_zero(u_repetibilidade, 1000000000, u_combinada ^ 4)",
      reporting: { role: "auxiliary" },
    },
    { outputKey: "veff_total", reporting: { role: "auxiliary" } },
    {
      outputKey: "fator_k",
      expression:
        "if_zero(u_repetibilidade, 2, student_t_inverse_2t(0.0455, veff))",
      reporting: { role: "coverage_factor" },
    },
    {
      outputKey: "u_expandida",
      expression: "fator_k * u_combinada",
      reporting: { role: "expanded_uncertainty" },
    },
  ];

  it("finds ν_eff as the auxiliary output k reads, by whole name", () => {
    expect([...effectiveDegreesOfFreedomKeys(formulas)]).toEqual(["veff"]);
  });

  it("finds u_c as what U multiplies, k excepted", () => {
    expect([...combinedUncertaintyKeys(formulas)]).toEqual(["u_combinada"]);
  });

  it("finds nothing for a method with a fixed k", () => {
    expect(
      effectiveDegreesOfFreedomKeys([
        {
          outputKey: "fator_k",
          expression: "2",
          reporting: { role: "coverage_factor" },
        },
      ]).size,
    ).toBe(0);
  });
});

describe("nominal points at the instrument's resolution", () => {
  it("labels a point by the division, not by the reference mass's digits", () => {
    expect(formatNominalPoint(19.9999976, { resolution: 0.001 })).toBe(
      "20,000",
    );
    expect(formatNominalPoint(100.000012, { resolution: 0.001 })).toBe(
      "100,000",
    );
    expect(formatNominalPoint(500, { resolution: 0.1 })).toBe("500,0");
    expect(formatNominalPoint(1500, { resolution: 20 })).toBe("1500");
  });

  it("without a division, puts the point on the uncertainty's grid", () => {
    expect(formatNominalPoint(4.9999994, { grid: reportGrid(0.00016) })).toBe(
      "5,00000",
    );
    expect(
      formatNominalPoint(19.9999976, {
        resolution: null,
        grid: reportGrid(0.0014),
      }),
    ).toBe("20,0000");
  });

  it("prints the value as recorded when nothing sets the precision", () => {
    expect(formatNominalPoint(20)).toBe("20");
    expect(formatNominalPoint(1000.5)).toBe("1000,5");
    expect(formatNominalPoint(null, { resolution: 0.001 })).toBeNull();
  });
});
