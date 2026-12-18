import { describe, expect, it } from "vitest";

import {
  combinedUncertaintyKeys,
  effectiveDegreesOfFreedomKeys,
} from "./measurement-report";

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
