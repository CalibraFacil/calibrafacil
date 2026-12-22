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

  it("fits E(R) = a1·R by weighted least squares over the four loads of H1, weighted by 1/u²(E) of each point's model: a1 = 6,7096 × 10⁻⁶, which rounds to 6,710 × 10⁻⁶ where the guide prints 6,709 × 10⁻⁶, because the guide weights by the u(E) its table prints to three digits and the model by the unrounded u(E)", () => {
    expect(preview?.diagnostics).toEqual([]);
    expect(fit?.points.map((point) => [point.x, point.y])).toEqual([
      ["50.0004", "0.0004"],
      ["100.0006", "0.0007"],
      ["150.0009", "0.001"],
      ["220.0014", "0.0013"],
    ]);
    const [a1] = fit?.parameters ?? [];
    expect(a1?.power).toBe(1);
    expect(roundsToWrittenFigure(a1?.value ?? "", "0.0000067096")).toBe(true);
    expect(roundsToWrittenFigure(a1?.value ?? "", "0.000006709")).toBe(false);
    expect(fit?.degreesOfFreedom).toBe("Infinity");
    expect(fit?.residualDegreesOfFreedom).toBe("3");
    expect(fit?.range).toEqual({ low: "50.0004", high: "220.0014" });
  });

  it("the fit with independent weights gives u(a1) = 1,2426 × 10⁻⁶ (the guide prints 1,242 × 10⁻⁶ from its three-digit u(E)); the shared reference masses, fully correlated as C2.2-3b takes them, add g = 2,083 × 10⁻⁶ and the stated u(a1) is 2,4255 × 10⁻⁶", () => {
    const [a1] = fit?.parameters ?? [];
    expect(
      roundsToWrittenFigure(a1?.fitStandardUncertainty ?? "", "0.0000012426"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(fit?.fitCovariance?.[0]?.[0] ?? "", "1.5440E-12"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(fit?.sharedSensitivity?.[0] ?? "", "0.000002083"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(a1?.standardUncertainty ?? "", "0.0000024255"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(fit?.covariance[0]?.[0] ?? "", "5.8828E-12"),
    ).toBe(true);
    expect(
      fit?.points.map((point) =>
        roundsToWrittenFigure(point.standardUncertainty ?? "", "0.0001"),
      ),
    ).toEqual([false, false, false, false]);
  });

  it("passes the chi-squared test of the stated uncertainties (C2.2-2a: χ²obs ≤ ν)", () => {
    expect(fit?.consistent).toBe(true);
    expect(
      roundsToWrittenFigure(fit?.residualSumOfSquares ?? "", "0.298"),
    ).toBe(true);
  });

  it("says how much of each point's variance comes from the reference masses the points share, which the fit takes as independent (C2.2-3b, C2.2-3d)", () => {
    expect(
      fit?.points.map((point) => Number(point.sharedVariance).toFixed(2)),
    ).toEqual(["0.42", "0.70", "0.81", "0.87"]);
  });

  it("evaluates the approximated error at each calibration point, its uncertainty with the shared part added back: at 100 g U = 0,000485 g beside the point's own U(E) = 0,00050 g, where the fit with independent weights alone gave 0,00025 g", () => {
    expect(fit?.predictions.map((prediction) => prediction.atPoint)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    const at100 = fit?.predictions[1];
    expect(roundsToWrittenFigure(at100?.value ?? "", "0.000671")).toBe(true);
    expect(
      roundsToWrittenFigure(at100?.fitStandardUncertainty ?? "", "0.000124"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(at100?.standardUncertainty ?? "", "0.000243"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(at100?.expandedUncertainty ?? "", "0.000485"),
    ).toBe(true);
  });

  it("with the u(E) the guide's table prints (the column of 7.1.2-5e), the same request reproduces every figure H1.4/A prints: a1, u²(a1) and u(a1)", () => {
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
        ...point,
        standardUncertainty: printed[index] ?? point.y,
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

describe("a fit over every table the method accepts: the predictions at the points go in requests of at most 64, one engine call", () => {
  const template = TEMPLATE_REGISTRY["weighing-instrument"];
  const scenario = template.previewScenarios.find(
    (candidate) => candidate.key === "aproximacao_h1",
  );
  const four = scenario?.inputs.pontos_pesagem;
  if (!Array.isArray(four)) throw new Error("no H1 points");
  const [fourPointFit] = previewOf("aproximacao_h1")?.fitResults ?? [];

  it.each([200, 800])(
    "%i points: one fit, its prediction at every point, the four-load a1",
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
      expect(fit?.parameters[0]?.value).toBe(
        fourPointFit?.parameters[0]?.value,
      );
      const fitCalls = (preview?.calls ?? []).filter(
        (call) => call.op === "curve.fit",
      );
      expect(fitCalls).toHaveLength(Math.ceil(count / 64));
      expect(
        fitCalls.every(
          (call) =>
            "inputFingerprint" in call &&
            call.inputFingerprint !== fit?.inputFingerprint,
        ),
      ).toBe(false);
    },
    120_000,
  );
});
