import {
  canonicalTextOf,
  roundsToWrittenFigure,
} from "@calibra-facil/shared/decimal";
import { isRecord } from "@calibra-facil/shared/record";
import { describe, expect, it } from "vitest";

import stored from "./independent-reference.json";
import { listTemplates } from "./registry";
import type { TemplateModule } from "./types";

type Reference = Readonly<
  Record<
    string,
    Readonly<
      Record<
        string,
        {
          inputs: Record<string, unknown>;
          figures: Readonly<Record<string, string>>;
        }
      >
    >
  >
>;

function readReference(): Reference {
  const parsed: unknown = stored;
  if (!isRecord(parsed) || !isRecord(parsed.templates)) {
    throw new Error("the independent reference has no templates");
  }
  const templates: Record<string, Record<string, unknown>> = {};
  for (const [key, scenarios] of Object.entries(parsed.templates)) {
    if (!isRecord(scenarios)) throw new Error(`${key}: no scenarios`);
    templates[key] = scenarios;
  }
  const reference: Record<
    string,
    Record<
      string,
      { inputs: Record<string, unknown>; figures: Record<string, string> }
    >
  > = {};
  for (const [key, scenarios] of Object.entries(templates)) {
    reference[key] = {};
    for (const [scenario, entry] of Object.entries(scenarios)) {
      if (!isRecord(entry) || !isRecord(entry.inputs)) {
        throw new Error(`${key}.${scenario}: unreadable`);
      }
      const figures: Record<string, string> = {};
      for (const [name, value] of Object.entries(
        isRecord(entry.figures) ? entry.figures : {},
      )) {
        if (typeof value !== "string") throw new Error(`${name}: not text`);
        figures[name] = value;
      }
      const target = reference[key];
      if (target) target[scenario] = { inputs: entry.inputs, figures };
    }
  }
  return reference;
}

const REFERENCE = readReference();

type Stated = { name: string; written: string; where: string };

function writtenOf(value: unknown): string | null {
  if (typeof value === "number") return String(value);
  return typeof value === "string" ? value : null;
}

function statedFigures(template: TemplateModule, scenarioKey: string) {
  const stated: Stated[] = [];
  const scenario = template.previewScenarios.find(
    (item) => item.key === scenarioKey,
  );
  for (const [name, values] of Object.entries(
    scenario?.expected?.formulas ?? {},
  )) {
    for (const value of Array.isArray(values) ? values : [values]) {
      const written = writtenOf(value);
      if (written !== null) stated.push({ name, written, where: "preview" });
    }
  }
  for (const [model, fields] of Object.entries(
    scenario?.expected?.measurementModels ?? {},
  )) {
    for (const [field, values] of Object.entries(fields)) {
      for (const value of Array.isArray(values) ? values : [values]) {
        const written = writtenOf(value);
        if (written !== null) {
          stated.push({ name: `${model}.${field}`, written, where: "preview" });
        }
      }
    }
  }
  const worked = template.governance?.workedExample;
  if (worked?.scenarioKey === scenarioKey) {
    for (const [name, written] of Object.entries(worked.expected)) {
      stated.push({ name, written, where: "worked example" });
    }
  }
  return stated;
}

function sameInputs(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => sameInputs(item, right[index]))
    );
  }
  if (isRecord(left) && isRecord(right)) {
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    return [...keys].every((key) => sameInputs(left[key], right[key]));
  }
  return canonicalTextOf(left) === canonicalTextOf(right);
}

function agrees(reference: string, written: string): boolean {
  if (written === "Infinity" || reference === "Infinity") {
    return written === reference;
  }
  return roundsToWrittenFigure(reference, written);
}

describe("every number a template states agrees with the independent reference to the digits stated", () => {
  const stating = listTemplates().filter((template) =>
    template.previewScenarios.some(
      (scenario) =>
        scenario.expected !== undefined ||
        template.governance?.workedExample?.scenarioKey === scenario.key,
    ),
  );

  it("covers every template that states numbers", () => {
    expect(stating.map((template) => template.key).sort()).toEqual(
      Object.keys(REFERENCE).sort(),
    );
  });

  for (const template of stating) {
    for (const scenario of template.previewScenarios) {
      const stated = statedFigures(template, scenario.key);
      if (stated.length === 0) continue;
      it(`${template.key} / ${scenario.key}`, () => {
        const reference = REFERENCE[template.key]?.[scenario.key];
        expect(reference).toBeDefined();
        if (!reference) return;
        expect(sameInputs(reference.inputs, scenario.inputs)).toBe(true);
        for (const figure of stated) {
          const value = reference.figures[figure.name];
          expect(
            value !== undefined && agrees(value, figure.written),
            `${figure.where} ${figure.name} = ${figure.written}; the reference computes ${value}`,
          ).toBe(true);
        }
      });
    }
  }
});

describe("the worked examples say what their evidence is", () => {
  for (const template of listTemplates()) {
    const worked = template.governance?.workedExample;
    if (!worked) continue;
    it(template.key, () => {
      expect(REFERENCE[template.key]?.[worked.scenarioKey]).toBeDefined();
      expect(worked.source).toContain("independent-reference.py");
    });
  }
});

describe("the weighing example reproduces the digits EURAMET cg-18 v4.0 prints in Appendix H1/A, option 1, for 99,9999 g", () => {
  const printed: Readonly<Record<string, string>> = {
    "erro_indicacao.estimate": "0.0007",
    "erro_indicacao.budget.dI_rep": "0.000114",
    "erro_indicacao.budget.dI_dig0": "0.000029",
    "erro_indicacao.budget.dI_ecc": "0.000058",
    "erro_indicacao.budget.m_ref": "0.000025",
    "erro_indicacao.standardUncertainty": "0.000900",
    "erro_indicacao.effectiveDegreesOfFreedom": "15538",
    "erro_indicacao.coverageFactor": "2.00",
    "erro_indicacao.expandedUncertainty": "0.00180",
  };
  const figures =
    REFERENCE["weighing-instrument"]?.["ponto_100g_h1"]?.figures ?? {};
  for (const [name, written] of Object.entries(printed)) {
    it(`${name} = ${written}`, () => {
      const value = figures[name];
      expect(value).toBeDefined();
      if (value === undefined) return;
      const truncated = name.endsWith("effectiveDegreesOfFreedom");
      expect(
        truncated
          ? value.split(".")[0] === written
          : roundsToWrittenFigure(value, written),
      ).toBe(true);
    });
  }
});

describe("the force example reproduces the digits EURAMET cg-4 v3.0 prints in Annex B for the nominal force of 2 kN", () => {
  const printed: Readonly<Record<string, string>> = {
    "erro_forca.relative.E": "0.44",
    "erro_forca.relative.w_rep": "0.024",
    "erro_forca.relative.w_res": "0.204",
    "erro_forca.relative.w_cal": "0.160",
    "erro_forca.relative.w_temp": "0.003",
    "erro_forca.relative.w_drift": "0.058",
    "erro_forca.relative.w_c": "0.267",
    "erro_forca.relative.W_k2": "0.534",
    "erro_forca.estimate": "9",
    "erro_forca.U_k2": "11",
  };
  const figures =
    REFERENCE["force-indication"]?.["ponto_2kN_cg4_anexo_b"]?.figures ?? {};
  for (const [name, written] of Object.entries(printed)) {
    it(`${name} = ${written}`, () => {
      const value = figures[name];
      expect(value).toBeDefined();
      if (value === undefined) return;
      expect(roundsToWrittenFigure(value, written)).toBe(true);
    });
  }

  it("takes the readings the guide's three series errors give at 2 kN (0.43, 0.41 and 0.49 %), whose mean error is 0.443 % where the guide prints 0.44 %, and whose repeatability is 0.0240 %, the printed 0.024 %", () => {
    expect(
      REFERENCE["force-indication"]?.["ponto_2kN_cg4_anexo_b"]?.inputs,
    ).toMatchObject({
      pontos_forca: [
        { leitura_1: "2008.6", leitura_2: "2008.2", leitura_3: "2009.8" },
      ],
    });
    expect(
      roundsToWrittenFigure(figures["erro_forca.relative.E"] ?? "", "0.443"),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(
        figures["erro_forca.relative.w_rep"] ?? "",
        "0.0240",
      ),
    ).toBe(true);
  });
});

describe("the humidity example reproduces the digits DKD-R 5-8 prints in Appendix A for the climatic chamber at 80 % and 20 °C", () => {
  const printed: Readonly<Record<string, string>> = {
    "temperatura_gas.estimate": "19.940",
    "temperatura_gas.standardUncertainty": "0.135",
    "ponto_orvalho_camara.estimate": "16.248",
    "ponto_orvalho_camara.standardUncertainty": "0.084",
    "ur_camara.estimate": "79.28",
    "ur_camara.sensitivity.Td_S": "5.06",
    "ur_camara.standardUncertainty": "0.79",
    "erro_ur.budget.dT_sht_x": "0.28",
    "erro_ur.estimate": "0.6",
    "erro_ur.standardUncertainty": "0.84",
    "erro_ur.coverageFactor": "2.00",
    "erro_ur.expandedUncertainty": "1.7",
  };
  const figures =
    REFERENCE["humidity-magnus"]?.["camara_80ur_dkd_r_5_8"]?.figures ?? {};
  for (const [name, written] of Object.entries(printed)) {
    it(`${name} = ${written}`, () => {
      const value = figures[name];
      expect(value).toBeDefined();
      if (value === undefined) return;
      expect(roundsToWrittenFigure(value, written)).toBe(true);
    });
  }
});
