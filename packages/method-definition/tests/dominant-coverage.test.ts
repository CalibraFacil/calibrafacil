import type { ModelInput, Quantity } from "@calibra-facil/math-engine";
import { describe, expect, it } from "vitest";

import { dominantCoverages, enlargedFrom } from "../src/dominant-coverage";
import type {
  DominantDistributionCoverage,
  EngineCallRecord,
} from "../src/types";
import { engine } from "./support";

type Shape = "rectangular" | "triangular" | "uShaped";
type Part = {
  readonly u: string;
  readonly degreesOfFreedom?: string;
};

const UNIT_HALF_WIDTH: Readonly<Record<Shape, string>> = {
  rectangular: "1.7320508075688772935274463415058723669",
  triangular: "2.4494897427831780981972840747058913920",
  uShaped: "1.4142135623730950488016887242096980786",
};

function requestFor(
  shape: Shape,
  probability: string,
  parts: readonly Part[],
  related = false,
  degreesOfFreedomRule: "truncated" | "fractional" = "truncated",
): ModelInput {
  const quantities: Record<string, Quantity> = {
    d: {
      estimate: "0",
      uncertainty: { kind: shape, halfWidth: UNIT_HALF_WIDTH[shape] },
    },
  };
  parts.forEach((part, index) => {
    quantities[`x${index}`] = {
      estimate: "0",
      uncertainty: { kind: "standard", standardUncertainty: part.u },
      ...(part.degreesOfFreedom === undefined
        ? {}
        : { degreesOfFreedom: part.degreesOfFreedom }),
    };
  });
  return {
    formula: ["d", ...parts.map((_, index) => `x${index}`)].join("+"),
    quantities,
    coverageProbability: probability,
    degreesOfFreedomRule,
    ...(related
      ? {
          relationships: [
            { kind: "correlation", between: ["x0", "x1"], value: "0.5" },
          ],
        }
      : {}),
  };
}

function coverageOf(
  request: ModelInput,
  calls: EngineCallRecord[] = [],
): DominantDistributionCoverage {
  const [outcome] = engine.batch([{ op: "model.evaluate", input: request }]);
  if (!outcome?.ok) throw new Error("the model was refused");
  const [answer] = dominantCoverages(
    engine,
    [{ request, result: outcome.result, taken: "distribution_factor" }],
    calls,
  );
  if (!answer) throw new Error("no dominant contribution");
  return answer;
}

describe("the factor that covers the probability beside a dominant contribution, against mpmath at 30 digits", () => {
  const cases: {
    name: string;
    shape: Shape;
    probability: string;
    parts: Part[];
    related?: boolean;
    factor: string;
    enlarged: string[];
  }[] = [
    {
      name: "a term of three readings is enlarged by t(2)/z beside a normal one",
      shape: "rectangular",
      probability: "0.95",
      parts: [{ u: "0.1", degreesOfFreedom: "2" }, { u: "0.2" }],
      factor: "1.7589769979715241939",
      enlarged: ["x0"],
    },
    {
      name: "the expanded uncertainty of a term of two readings is added",
      shape: "rectangular",
      probability: "0.9545",
      parts: [
        { u: "0.05", degreesOfFreedom: "1" },
        { u: "0.1", degreesOfFreedom: "4" },
        { u: "0.1" },
      ],
      factor: "2.3863499066946659447",
      enlarged: ["x0", "x1"],
    },
    {
      name: "a rest that is only a term of two readings is added to the distribution's own interval",
      shape: "triangular",
      probability: "0.95",
      parts: [{ u: "0.1", degreesOfFreedom: "1" }],
      factor: "3.1566437023642063026",
      enlarged: ["x0"],
    },
    {
      name: "a U-shaped contribution beside four readings",
      shape: "uShaped",
      probability: "0.95",
      parts: [{ u: "0.2", degreesOfFreedom: "3" }],
      factor: "1.6880409033632198745",
      enlarged: ["x0"],
    },
    {
      name: "below 95 % a term is added under 7 degrees of freedom",
      shape: "rectangular",
      probability: "0.9",
      parts: [
        { u: "0.1", degreesOfFreedom: "6" },
        { u: "0.1", degreesOfFreedom: "9" },
      ],
      factor: "1.7389336384433812288",
      enlarged: ["x0", "x1"],
    },
    {
      name: "where the engine withholds the convolution's factor, the rest's expanded uncertainty is added",
      shape: "uShaped",
      probability: "0.9545",
      parts: [{ u: "0.00001" }],
      factor: "1.4106231012114962537",
      enlarged: [],
    },
    {
      name: "a rest whose few-readings term is correlated is enlarged as a whole",
      shape: "rectangular",
      probability: "0.95",
      parts: [{ u: "0.1", degreesOfFreedom: "2" }, { u: "0.2" }],
      related: true,
      factor: "2.0532682966731577305",
      enlarged: ["x0"],
    },
  ];
  it.each(cases)("$name", (item) => {
    const answer = coverageOf(
      requestFor(item.shape, item.probability, item.parts, item.related),
    );
    expect(answer.coverageFactor.slice(0, 19)).toBe(item.factor.slice(0, 19));
    expect(answer.enlargedQuantities).toEqual(item.enlarged);
  });

  it("is the engine's own figure, with no further request, where every other contribution is normal", () => {
    const calls: EngineCallRecord[] = [];
    const answer = coverageOf(
      requestFor("rectangular", "0.9545", [{ u: "0.299" }]),
      calls,
    );
    expect(calls).toEqual([]);
    expect(answer.enlargedQuantities).toEqual([]);
    expect(answer.coverageFactor.startsWith("1.7478008945")).toBe(true);
  });

  it("states a factor beside a term of less than one degree of freedom", () => {
    const answer = coverageOf(
      requestFor("rectangular", "0.95", [{ u: "0.1", degreesOfFreedom: "3" }]),
    );
    const fewer = coverageOf(
      requestFor(
        "rectangular",
        "0.95",
        [{ u: "0.1", degreesOfFreedom: "0.9" }],
        false,
        "fractional",
      ),
    );
    expect(Number(fewer.coverageFactor)).toBeGreaterThan(
      Number(answer.coverageFactor),
    );
  });

  it("enlarges from 2 degrees of freedom at 95 % and above, and from 7 below", () => {
    expect(enlargedFrom("0.95")).toBe("2");
    expect(enlargedFrom("0.9973")).toBe("2");
    expect(enlargedFrom("0.9499")).toBe("7");
  });
});

describe("the coverage the factor gives when the other contribution is a Student t of few degrees of freedom", () => {
  const NODES = 400;

  function dominantValues(shape: Shape): number[] {
    return Array.from({ length: NODES }, (_, index) => {
      const p = (index + 0.5) / NODES;
      switch (shape) {
        case "rectangular":
          return Math.sqrt(3) * (2 * p - 1);
        case "triangular":
          return (
            Math.sqrt(6) *
            (p < 0.5 ? Math.sqrt(2 * p) - 1 : 1 - Math.sqrt(2 * (1 - p)))
          );
        case "uShaped":
          return Math.SQRT2 * Math.cos(Math.PI * p);
      }
    });
  }

  function coverage(
    shape: Shape,
    expanded: number,
    ratio: number,
    degreesOfFreedom: string,
  ): number {
    const values = dominantValues(shape);
    const outcomes = engine.batch(
      values.map((value) => ({
        op: "statistics.studentTCdf" as const,
        input: {
          t: ((expanded - value) / ratio).toFixed(12),
          degreesOfFreedom,
        },
      })),
    );
    const below = outcomes.map((outcome) =>
      outcome.ok ? Number(outcome.result.cdf) : Number.NaN,
    );
    return (2 * below.reduce((sum, value) => sum + value, 0)) / NODES - 1;
  }

  const shapes: Shape[] = ["rectangular", "triangular", "uShaped"];
  it.each(
    shapes.flatMap((shape) =>
      ["1", "2", "4"].map((degreesOfFreedom) => ({ shape, degreesOfFreedom })),
    ),
  )(
    "is not below 95 % by more than 0.5 points: $shape, $degreesOfFreedom degrees of freedom",
    ({ shape, degreesOfFreedom }) => {
      for (const u of ["0.05", "0.299"]) {
        const ratio = Number(u);
        const answer = coverageOf(
          requestFor(shape, "0.95", [{ u, degreesOfFreedom }]),
        );
        const expanded =
          Number(answer.coverageFactor) * Math.sqrt(1 + ratio * ratio);
        expect(
          coverage(shape, expanded, ratio, degreesOfFreedom),
        ).toBeGreaterThan(0.945);
      }
    },
    120_000,
  );

  it("would be about 90.5 % at 95 % with the rest taken as normal, beside a rectangular term of three readings at the engine's threshold", () => {
    const normal = coverageOf(
      requestFor("rectangular", "0.95", [{ u: "0.299" }]),
    );
    expect(
      coverage(
        "rectangular",
        Number(normal.coverageFactor) * Math.hypot(1, 0.299),
        0.299,
        "2",
      ),
    ).toBeCloseTo(0.904, 2);
  });
});
