import { describe, expect, it } from "vitest";
import { readGoldenAct } from "./fixtures";
import { sealingPlansIn } from "./pam";

describe("sealing plans read from model-approval acts", () => {
  it("REQ-MARK-120: records each annex whose title names the sealing plan, with its models", () => {
    const plans = sealingPlansIn(readGoldenAct("portaria-342-2022.layout.txt"));
    expect(plans.map((plan) => plan.annexLabel)).toEqual(["2", "5"]);
    expect(plans[0]?.title).toMatch(/plano de selagem/i);
    expect(plans[0]?.modelNames).toEqual(["DP30-T"]);
    expect(plans.every((plan) => plan.points.length === 0)).toBe(true);
  });

  it("reads the plan of a family and of an act with split annex numbers", () => {
    expect(
      sealingPlansIn(readGoldenAct("portaria-599-2024.layout.txt")).map(
        (plan) => [plan.annexLabel, plan.modelNames],
      ),
    ).toEqual([["4", ["LAxxx/A"]]]);
    expect(
      sealingPlansIn(readGoldenAct("portaria-8-2012.pdfjs.txt")).map(
        (plan) => plan.annexLabel,
      ),
    ).toEqual(["6", "11", "14"]);
  });

  it("REQ-MARK-121: reads S<n> points under the plano de selagem heading, one per code", () => {
    const text = [
      "Anexo 3 – Plano de selagem dos modelos ABC-1 e ABC-2.",
      "Art. 2º Esta portaria entra em vigor.",
      "PLANO DE SELAGEM",
      "S1 – Gabinete do indicador",
      "S2 – Ajuste do bloco medidor",
      "S2 – Ajuste do bloco medidor",
      "S3 - Transdutor (pulser)",
    ].join("\n");
    const [plan] = sealingPlansIn(text);
    expect(plan).toMatchObject({
      annexLabel: "3",
      modelNames: ["ABC-1", "ABC-2"],
    });
    expect(plan?.points).toEqual([
      { code: "S1", label: "Gabinete do indicador" },
      { code: "S2", label: "Ajuste do bloco medidor" },
      { code: "S3", label: "Transdutor (pulser)" },
    ]);
  });

  it("has no plan when the act does not mention one", () => {
    expect(sealingPlansIn("Anexo 1 – Vista frontal do modelo X1.")).toEqual([]);
  });
});
