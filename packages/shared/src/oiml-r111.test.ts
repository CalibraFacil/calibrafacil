import { describe, expect, it } from "vitest";

import { canonicalDecimalText, parseDecimal } from "./decimal";
import { withFormatLocale } from "./format";
import {
  OIML_R111_CLASSES,
  OIML_R111_MAXIMUM_PERMISSIBLE_ERRORS_MG,
  nominalMassInMilligrams,
  oimlR111ClassForError,
  oimlR111ClassOf,
  oimlR111MaximumPermissibleErrorMg,
  weightFitness,
  unfitCompositionWeights,
  weightFitnessFigure,
} from "./oiml-r111";

function mpe(nominal: string, weightClass: (typeof OIML_R111_CLASSES)[number]) {
  const nominalMg = nominalMassInMilligrams(nominal);
  if (nominalMg === null) throw new Error(nominal);
  const value = oimlR111MaximumPermissibleErrorMg(nominalMg, weightClass);
  return value === null ? null : canonicalDecimalText(value);
}

describe("OIML R 111-1:2004 Table 1, maximum permissible errors for weights in mg", () => {
  it("has the thirty nominal values from 5000 kg to 1 mg, each with nine classes", () => {
    expect(OIML_R111_MAXIMUM_PERMISSIBLE_ERRORS_MG).toHaveLength(30);
    for (const [, errors] of OIML_R111_MAXIMUM_PERMISSIBLE_ERRORS_MG) {
      expect(errors).toHaveLength(OIML_R111_CLASSES.length);
    }
  });

  it.each([
    ["5000 kg", "F1", "25000"],
    ["5000 kg", "M3", "2500000"],
    ["1000 kg", "E2", "1600"],
    ["100 kg", "M1-2", "10000"],
    ["50 kg", "E1", "25"],
    ["50 kg", "M2-3", "16000"],
    ["20 kg", "M2", "3000"],
    ["1 kg", "E1", "0.5"],
    ["1 kg", "E2", "1.6"],
    ["1 kg", "F1", "5"],
    ["1 kg", "F2", "16"],
    ["1 kg", "M1", "50"],
    ["1 kg", "M2", "160"],
    ["1 kg", "M3", "500"],
    ["500 g", "F2", "8"],
    ["100 g", "E2", "0.16"],
    ["100 g", "F1", "0.5"],
    ["50 g", "E2", "0.1"],
    ["20 g", "E1", "0.025"],
    ["10 g", "F1", "0.2"],
    ["1 g", "E2", "0.03"],
    ["1 g", "M3", "10"],
    ["500 mg", "M2", "2.5"],
    ["100 mg", "M2", "1.6"],
    ["50 mg", "M1", "0.4"],
    ["10 mg", "F1", "0.025"],
    ["1 mg", "E1", "0.003"],
    ["1 mg", "M1", "0.2"],
  ] as const)("%s, class %s: %s mg", (nominal, weightClass, expected) => {
    expect(mpe(nominal, weightClass)).toBe(expected);
  });

  it.each([
    ["5000 kg", "E2"],
    ["100 kg", "E1"],
    ["20 kg", "M1-2"],
    ["1 kg", "M2-3"],
    ["500 mg", "M3"],
    ["50 mg", "M2"],
  ] as const)("%s has no class %s weight", (nominal, weightClass) => {
    expect(mpe(nominal, weightClass)).toBeNull();
  });

  it("does not extrapolate to a nominal value the table does not list", () => {
    const nominal = nominalMassInMilligrams("3 g");
    expect(nominal).not.toBeNull();
    if (nominal === null) return;
    expect(oimlR111MaximumPermissibleErrorMg(nominal, "F1")).toBeNull();
  });

  it("finds the class whose maximum permissible error a weight states", () => {
    const nominal = nominalMassInMilligrams("100 g");
    const stated = parseDecimal("0.5");
    if (nominal === null || stated === null) throw new Error("decimal");
    expect(oimlR111ClassForError(nominal, stated)).toBe("F1");
  });

  it("reads the class names laboratories write", () => {
    expect(oimlR111ClassOf("F1")).toBe("F1");
    expect(oimlR111ClassOf("classe e2")).toBe("E2");
    expect(oimlR111ClassOf("M1–2")).toBe("M1-2");
    expect(oimlR111ClassOf("X")).toBeNull();
  });
});

describe("OIML R 111-1:2004 5.2: U (k = 2) of a weight's conventional mass is at most one third of its maximum permissible error", () => {
  it("a 100 g F1 weight with U = 0.15 mg at k = 2 fits (limit 0.1666… mg)", () => {
    const fitness = weightFitness({
      nominal: "100 g",
      unit: "g",
      uncertainty: "0.00015",
      coverageFactor: 2,
      maxError: "0.0005",
    });
    expect(fitness).toMatchObject({
      kind: "fits",
      weightClass: "F1",
      maximumPermissibleErrorMg: "0.5",
      uncertaintyAtTwoMg: "0.15",
      basis: "stated_error",
    });
  });

  it("the same weight with U = 0.17 mg exceeds the third", () => {
    expect(
      weightFitness({
        nominal: "100 g",
        unit: "g",
        uncertainty: "0.00017",
        coverageFactor: 2,
        maxError: "0.0005",
      }).kind,
    ).toBe("exceeds");
  });

  it("exactly one third fits, as the inequality allows equality", () => {
    expect(
      weightFitness({
        nominal: "1 kg",
        unit: "g",
        uncertainty: "0.0005",
        coverageFactor: 2,
        weightClass: "E2",
      }).kind,
    ).toBe("fits");
    expect(
      weightFitness({
        nominal: "1 kg",
        unit: "g",
        uncertainty: "0.00054",
        coverageFactor: 2,
        weightClass: "E2",
      }),
    ).toMatchObject({ kind: "exceeds", basis: "class_table" });
  });

  it("brings a certificate's U to k = 2 before comparing", () => {
    expect(
      weightFitness({
        nominal: "100 g",
        unit: "g",
        uncertainty: "0.00024",
        coverageFactor: 3,
        weightClass: "F1",
      }),
    ).toMatchObject({ kind: "fits", uncertaintyAtTwoMg: "0.16" });
  });

  it("says when it cannot judge", () => {
    expect(
      weightFitness({
        nominal: "100 g",
        unit: "g",
        uncertainty: "0.0001",
        coverageFactor: 2,
      }),
    ).toEqual({ kind: "unknown", reason: "no_error" });
    expect(
      weightFitness({
        nominal: "100 g",
        unit: "g",
        uncertainty: "0.0001",
        coverageFactor: null,
        maxError: "0.0005",
      }),
    ).toEqual({ kind: "unknown", reason: "no_uncertainty" });
  });
});

describe("a weight in a job's composition, against the bound its method takes", () => {
  const dataFields = [
    {
      key: "pontos",
      type: "table",
      columns: [
        { key: "carga", type: "number" },
        {
          key: "composicao",
          type: "text",
          massComposition: { referenceBasis: "nominal_tolerance" },
        },
      ],
    },
  ];
  const composition = (uncertainty: string) => ({
    kind: "mass_standard_composition",
    items: [
      {
        nominal: "100",
        unit: "g",
        uncertainty,
        coverageFactor: 2,
        profileClass: "E2",
      },
    ],
  });

  it("finds a weight whose U at k = 2 exceeds a third of its class MPE in a nominal-tolerance column, with its row", () => {
    const unfit = unfitCompositionWeights(dataFields, {
      pontos: [
        { carga: "50", composicao: composition("0.00002") },
        { carga: "100", composicao: composition("0.00006") },
      ],
    });
    expect(unfit).toEqual([
      expect.objectContaining({
        table: "pontos",
        row: 1,
        column: "composicao",
        basis: "nominal_tolerance",
        weightClass: "E2",
      }),
    ]);
  });

  it("states the basis a certificate-basis column declares, and reads nothing from a column with no composition", () => {
    const certificate = [
      {
        ...dataFields[0],
        columns: [
          {
            key: "composicao",
            massComposition: { referenceBasis: "certificate" },
          },
        ],
      },
    ];
    expect(
      unfitCompositionWeights(certificate, {
        pontos: [{ composicao: composition("0.00006") }],
      }).map((weight) => weight.basis),
    ).toEqual(["certificate"]);
    expect(unfitCompositionWeights(dataFields, { pontos: [{}] })).toEqual([]);
    expect(unfitCompositionWeights(null, null)).toEqual([]);
  });

  it("prints the figure at two significant digits, ties to even, in the reader's notation", () => {
    expect(weightFitnessFigure("0.05333333333333333333333333333333333")).toBe(
      "0,053",
    );
    expect(withFormatLocale("en", () => weightFitnessFigure("0.0533333"))).toBe(
      "0.053",
    );
  });
});
