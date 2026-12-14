import { describe, expect, it } from "vitest";

import { familyStem } from "./keys";
import {
  actCategoryOf,
  annexModelLists,
  brandsIn,
  familyMembersIn,
  htmlText,
  modelsIn,
  parseResultPage,
  splitModels,
} from "./pam";
import { minimumLoadInE } from "./plate";

const LONG = 50_000;
const BUDGET_MS = 250;

function timed<T>(run: () => T): { value: T; ms: number } {
  const started = performance.now();
  const value = run();
  return { value, ms: performance.now() - started };
}

function expectFast<T>(run: () => T): T {
  const { value, ms } = timed(run);
  expect(ms).toBeLessThan(BUDGET_MS);
  return value;
}

describe("the reader stays linear on pathological input", () => {
  it("strips tags from a run of unclosed '<'", () => {
    expect(expectFast(() => htmlText("<".repeat(LONG)))).toBe("<".repeat(LONG));
    expect(htmlText("a<b>c<d")).toBe("a c<d");
    expect(htmlText("<<x>y")).toBe("y");
  });

  it("reads a result page whose header never ends", () => {
    const html = `seq_ato=0"><strong>Portaria numero0${" ".repeat(LONG)}`;
    expect(expectFast(() => parseResultPage(html))).toEqual([]);
    const many = 'seq_ato=1"><strong>Portaria número 2 '.repeat(LONG / 40);
    expect(expectFast(() => parseResultPage(many))).toEqual([]);
  });

  it("reads the category of a summary after a long run of spaces", () => {
    expect(expectFast(() => actCategoryOf(`!${" ".repeat(LONG)}x`))).toBe(
      "outro",
    );
    expect(
      expectFast(() => actCategoryOf(`Aprovar${" ".repeat(LONG)}, a inclusão`)),
    ).toBe("inclusao");
  });

  it("reads brands among long runs of spaces and quotes", () => {
    expect(expectFast(() => brandsIn(`marca a${" ".repeat(LONG)}x`))).toEqual([
      `a x`,
    ]);
    expect(expectFast(() => brandsIn(`marca X${'"'.repeat(LONG)}y`))).toEqual(
      [],
    );
    expect(
      expectFast(() =>
        brandsIn(`marca XY${" ".repeat(LONG)}-${" ".repeat(LONG)}portaria`),
      ),
    ).toEqual(["XY"]);
    expect(
      brandsIn("Aprovar o modelo X1, marca Datalogic - Portaria retificada"),
    ).toEqual(["Datalogic"]);
    expect(brandsIn("Aprovar o modelo X1, marca “TOLEDO”.")).toEqual([
      "TOLEDO",
    ]);
  });

  it("splits model lists padded with tabs and spaces", () => {
    expect(
      expectFast(() => splitModels(`${"\t".repeat(LONG)}AB1, AB2`, false)),
    ).toEqual([
      { name: "AB1", family: false },
      { name: "AB2", family: false },
    ]);
    expect(
      expectFast(() => splitModels(`AB1${", ".repeat(LONG)}x`, false)),
    ).toEqual([
      { name: "AB1", family: false },
      { name: "x", family: false },
    ]);
  });

  it("finds where a model list ends and what an inclusion names", () => {
    expect(
      expectFast(() => modelsIn(`os modelos A1${" ".repeat(LONG)}x`)),
    ).toEqual([{ name: "A1 x", family: false }]);
    expect(
      expectFast(() =>
        modelsIn(`Incluir${" ".repeat(LONG)}que aprova os modelos B2`),
      ),
    ).toEqual([{ name: "B2", family: false }]);
  });

  it("reads the annex captions of a family without a table", () => {
    const repeated = "anexo 0-".repeat(LONG / 8);
    expect(
      expectFast(() =>
        familyMembersIn(repeated, [{ name: "AD", family: true }]),
      ),
    ).toEqual([]);
    expect(expectFast(() => annexModelLists(" ".repeat(LONG)))).toEqual([]);
    expect(
      familyMembersIn(
        "Anexo 1 – Vista frontal dos modelos M5-RB16001, M5-RB6501 e M5-RB3201. Anexo 2 – Placa.",
        [{ name: "M5-RB", family: true }],
      ),
    ).toEqual(["M5-RB16001", "M5-RB6501", "M5-RB3201"]);
    expect(
      annexModelLists(
        "Anexo 1 – vista dos modelos AB100, AB200 Anexo 2 – vista dos modelos AB300.",
      ),
    ).toEqual(["AB100, AB200"]);
    expect(
      annexModelLists(
        "Anexo 1 - placa dos modelos AB 4.0 e AB500. Anexo 2 – vista dos modelos AB600",
      ),
    ).toEqual(["AB600"]);
    expect(
      annexModelLists(
        "Anexo 3 – sem lista. Anexo 4 – foto dos MODELOS CD1 e CD2",
      ),
    ).toEqual(["CD1 e CD2"]);
    expect(annexModelLists("anexo 7 – ver modelos .")).toEqual([""]);
  });

  it("reads a minimum load in e after a long run of spaces", () => {
    expect(
      expectFast(() => minimumLoadInE(`0${" ".repeat(LONG)}x`)),
    ).toBeNull();
    expect(minimumLoadInE("20 .  e 1")).toBe(20);
  });

  it("takes a family's trailing wildcard off after a long run of tabs", () => {
    expect(expectFast(() => familyStem(`xx${"\t".repeat(LONG)}y`))).toBe(
      `xx${"\t".repeat(LONG)}y`.replace(/x{2,}/gi, "…").replace(/\s+/g, " "),
    );
    const cases: Record<string, string> = {
      "VTX-xxx": "VTX",
      "LAxxx/A": "LA…/A",
      "AB....": "AB",
      "AB -...": "AB",
      "ABxx…": "AB…",
      "AB...xx": "AB",
      "A..x": "A..x",
      "AB.-..": "AB.-..",
      "INPSC-XXXX-ID-12B 4.0": "INPSC-…-ID-12B 4.0",
      "AP...W ex": "AP…W ex",
      "Tendal X xxx": "Tendal X",
      xx: "xx",
      "AB_\tXX": "AB",
    };
    for (const [name, stem] of Object.entries(cases)) {
      expect(familyStem(name), name).toBe(stem);
    }
  });
});
