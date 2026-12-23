import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  curveFitRequest,
} from "@calibra-facil/method-definition";
import { isDecimalText, loadMathEngine } from "@calibra-facil/math-engine";
import { roundsToWrittenFigure } from "@calibra-facil/shared/decimal";

import { TEMPLATE_REGISTRY } from "./index";

const engine = await loadMathEngine();

const template = TEMPLATE_REGISTRY["weighing-instrument"];
const compiled = compileMethodDraft(
  {
    ...template.buildDraft(),
    previewScenarios: [...template.previewScenarios],
  },
  { engine },
);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
const method = compiled.method;
const previewOf = (key: string) =>
  compiled.previewResults.find((item) => item.scenarioKey === key);

describe("the weighing template's approximation of the error of indication by a straight line through zero (EURAMET cg-18 v4.0 C2.2-16, H1.4/A)", () => {
  const preview = previewOf("aproximacao_h1");
  const [fit] = preview?.fitResults ?? [];

  it("fits E(R) = a1·R by generalised least squares over the four loads of H1, with what the points share stated: a1 = 6,4297 × 10⁻⁶, where the guide's own weighted fit, which leaves the correlation out, prints 6,709 × 10⁻⁶", () => {
    expect(preview?.diagnostics).toEqual([]);
    expect(fit?.points.map((point) => [point.x, point.y])).toEqual([
      ["50.0004", "0.0004"],
      ["100.0006", "0.0007"],
      ["150.0009", "0.001"],
      ["220.0014", "0.0013"],
    ]);
    const [a1] = fit?.parameters ?? [];
    expect(a1?.power).toBe(1);
    expect(a1?.value.slice(0, 32)).toBe("0.000006429709215285958713947167");
    expect(fit?.degreesOfFreedom).toBe("Infinity");
    expect(fit?.residualDegreesOfFreedom).toBe("3");
    expect(fit?.range).toEqual({ low: "50.0004", high: "220.0014" });
  });

  it("states the reference masses, their buoyancy and their drift as influences the points share, and gives u(a1) = 2,1524 × 10⁻⁶, as an independent calculation (mpmath, 60 digits)", () => {
    expect(fit?.sharedQuantities).toEqual([
      { symbol: "dm_B", degreesOfFreedom: "Infinity" },
      { symbol: "dm_D", degreesOfFreedom: "Infinity" },
      { symbol: "m_ref", degreesOfFreedom: "Infinity" },
    ]);
    const [a1] = fit?.parameters ?? [];
    expect(a1?.standardUncertainty.slice(0, 32)).toBe(
      "0.000002152379544008805166724348",
    );
  });

  it("passes the chi-squared test of the stated uncertainties (C2.2-2a: χ²obs ≤ ν)", () => {
    expect(fit?.consistent).toBe(true);
    expect(fit?.residualSumOfSquares.slice(0, 16)).toBe("1.06102406353998");
  });

  it("says how much of each point's variance comes from the reference masses the points share (C2.2-3b)", () => {
    expect(
      fit?.points.map((point) => Number(point.sharedVariance).toFixed(2)),
    ).toEqual(["0.42", "0.70", "0.81", "0.87"]);
  });

  it("evaluates the approximated error at each calibration point: at 100 g U = 0,000430 g beside the point's own U(E) = 0,00050 g, where a fit that takes the points as independent would give 0,00025 g", () => {
    expect(fit?.predictions.map((prediction) => prediction.atPoint)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    const at100 = fit?.predictions[1];
    expect(at100?.value.slice(0, 18)).toBe("0.0006429747793541");
    expect(at100?.standardUncertainty.slice(0, 18)).toBe("0.0002152392458286");
    expect(at100?.expandedUncertainty?.slice(0, 18)).toBe("0.0004304790176803");
  });

  it("with the u(E) the guide's table prints (the column of 7.1.2-5e) and nothing shared, the same request reproduces every figure H1.4/A prints: a1, u²(a1) and u(a1)", () => {
    const definition = method.curveFits?.[0];
    if (!definition) throw new Error("no fit");
    const printed = ["0.000164", "0.000245", "0.000346", "0.000491"].map(
      (text) => {
        if (!isDecimalText(text)) throw new Error(text);
        return text;
      },
    );
    const request = curveFitRequest(
      definition,
      (fit?.points ?? []).map((point, index) => ({
        row: point.row,
        x: point.x,
        y: point.y,
        ownStandardUncertainty: printed[index] ?? point.y,
      })),
    );
    const result = engine.fitCurve(request);
    const [a1] = result.parameters;
    expect(roundsToWrittenFigure(a1?.value ?? "", "0.000006709")).toBe(true);
    expect(
      roundsToWrittenFigure(result.covariance[0]?.[0] ?? "", "1.543E-12"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(a1?.standardUncertainty ?? "", "0.000001242"),
    ).toBe(true);
  });

  it("is not made at the template's one-point example, which says so and blocks nothing", () => {
    const single = previewOf("ponto_100g_h1");
    expect(single?.fitResults).toBeUndefined();
    expect(single?.diagnostics).toEqual([
      expect.objectContaining({
        code: "CURVE_FIT_TOO_FEW_POINTS",
        severity: "warning",
        details: { points: 1, minimum: 2 },
      }),
    ]);
  });
});

describe("a fit over every table the method accepts: the fit gives its value at every point itself", () => {
  const template = TEMPLATE_REGISTRY["weighing-instrument"];
  const scenario = template.previewScenarios.find(
    (candidate) => candidate.key === "aproximacao_h1",
  );
  const four = scenario?.inputs.pontos_pesagem;
  if (!Array.isArray(four)) throw new Error("no H1 points");
  const [fourPointFit] = previewOf("aproximacao_h1")?.fitResults ?? [];

  it.each([200, 800])(
    "%i points: one request, the value at every point",
    (count) => {
      const points = Array.from({ length: count }, (_, index) => ({
        ...four[index % four.length],
      }));
      const replicated = compileMethodDraft(
        {
          ...template.buildDraft(),
          previewScenarios: [
            {
              key: "many",
              label: "many",
              inputs: { ...scenario?.inputs, pontos_pesagem: points },
            },
          ],
        },
        { engine },
      );
      if (!replicated.ok)
        throw new Error(JSON.stringify(replicated.diagnostics));
      const [preview] = replicated.previewResults;
      expect(
        preview?.diagnostics.filter((item) => item.severity === "error"),
      ).toEqual([]);
      const [fit] = preview?.fitResults ?? [];
      expect(fit?.predictions).toHaveLength(count);
      expect(fit?.predictions.every((prediction) => prediction.atPoint)).toBe(
        true,
      );
      expect(fit?.sharedQuantities).toEqual(fourPointFit?.sharedQuantities);
      expect(
        (preview?.calls ?? []).filter((call) => call.op === "curve.fit"),
      ).toHaveLength(1);
    },
    120_000,
  );
});
