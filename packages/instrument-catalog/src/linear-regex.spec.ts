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
const SMALL = 20_000;
const LARGE = 32 * SMALL;
const MAX_GROWTH = 160;
const NOISE_FLOOR_MS = 20;
const MEASURABLE_MS = 2;
const CEILING_MS = 3_000;

function bestOfFive(run: () => unknown): number {
  run();
  let best = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const started = performance.now();
    run();
    best = Math.min(best, performance.now() - started);
  }
  return best;
}

function expectLinear(runWith: (size: number) => unknown): void {
  const small = bestOfFive(() => runWith(SMALL));
  const large = bestOfFive(() => runWith(LARGE));
  expect(large).toBeLessThan(CEILING_MS);
  if (large < NOISE_FLOOR_MS || small < MEASURABLE_MS) return;
  expect(large / Math.max(small, 1)).toBeLessThan(MAX_GROWTH);
}

const unendedHeader = (size: number) =>
  `seq_ato=0"><strong>Portaria numero0${" ".repeat(size)}`;

const repeatedHeaders = (size: number) =>
  'seq_ato=1"><strong>Portaria número 2 '.repeat(size / 40);

const spacedBrand = (size: number) => `marca a${" ".repeat(size)}x`;

const quotedBrand = (size: number) => `marca X${'"'.repeat(size)}y`;

const dashedBrand = (size: number) =>
  `marca XY${" ".repeat(size)}-${" ".repeat(size)}portaria`;

const tabbedList = (size: number) => `${"\t".repeat(size)}AB1, AB2`;

const commaList = (size: number) => `AB1${", ".repeat(size)}x`;

const spacedModels = (size: number) => `os modelos A1${" ".repeat(size)}x`;

const spacedInclusion = (size: number) =>
  `Incluir${" ".repeat(size)}que aprova os modelos B2`;

const repeatedAnnexes = (size: number) => "anexo 0-".repeat(size / 8);

const tabbedFamily = (size: number) => `xx${"\t".repeat(size)}y`;

describe(
  "the reader stays linear on pathological input",
  { timeout: 60_000 },
  () => {
    it("strips tags from a run of unclosed '<'", () => {
      expectLinear((size) => htmlText("<".repeat(size)));
      expect(htmlText("<".repeat(LONG))).toBe("<".repeat(LONG));
      expect(htmlText("a<b>c<d")).toBe("a c<d");
      expect(htmlText("<<x>y")).toBe("y");
    });

    it("reads a result page whose header never ends", () => {
      expectLinear((size) => parseResultPage(unendedHeader(size)));
      expectLinear((size) => parseResultPage(repeatedHeaders(size)));
      expect(parseResultPage(unendedHeader(LONG))).toEqual([]);
      expect(parseResultPage(repeatedHeaders(LONG))).toEqual([]);
    });

    it("reads the category of a summary after a long run of spaces", () => {
      expectLinear((size) => actCategoryOf(`!${" ".repeat(size)}x`));
      expectLinear((size) =>
        actCategoryOf(`Aprovar${" ".repeat(size)}, a inclusão`),
      );
      expect(actCategoryOf(`!${" ".repeat(LONG)}x`)).toBe("outro");
      expect(actCategoryOf(`Aprovar${" ".repeat(LONG)}, a inclusão`)).toBe(
        "inclusao",
      );
    });

    it("reads brands among long runs of spaces and quotes", () => {
      expectLinear((size) => brandsIn(spacedBrand(size)));
      expectLinear((size) => brandsIn(quotedBrand(size)));
      expectLinear((size) => brandsIn(dashedBrand(size)));
      expect(brandsIn(spacedBrand(LONG))).toEqual(["a x"]);
      expect(brandsIn(quotedBrand(LONG))).toEqual([]);
      expect(brandsIn(dashedBrand(LONG))).toEqual(["XY"]);
      expect(
        brandsIn("Aprovar o modelo X1, marca Datalogic - Portaria retificada"),
      ).toEqual(["Datalogic"]);
      expect(brandsIn("Aprovar o modelo X1, marca “TOLEDO”.")).toEqual([
        "TOLEDO",
      ]);
    });

    it("splits model lists padded with tabs and spaces", () => {
      expectLinear((size) => splitModels(tabbedList(size), false));
      expectLinear((size) => splitModels(commaList(size), false));
      expect(splitModels(tabbedList(LONG), false)).toEqual([
        { name: "AB1", family: false },
        { name: "AB2", family: false },
      ]);
      expect(splitModels(commaList(LONG), false)).toEqual([
        { name: "AB1", family: false },
        { name: "x", family: false },
      ]);
    });

    it("finds where a model list ends and what an inclusion names", () => {
      expectLinear((size) => modelsIn(spacedModels(size)));
      expectLinear((size) => modelsIn(spacedInclusion(size)));
      expect(modelsIn(spacedModels(LONG))).toEqual([
        { name: "A1 x", family: false },
      ]);
      expect(modelsIn(spacedInclusion(LONG))).toEqual([
        { name: "B2", family: false },
      ]);
    });

    it("reads the annex captions of a family without a table", () => {
      expectLinear((size) =>
        familyMembersIn(repeatedAnnexes(size), [{ name: "AD", family: true }]),
      );
      expectLinear((size) => annexModelLists(" ".repeat(size)));
      expect(
        familyMembersIn(repeatedAnnexes(LONG), [{ name: "AD", family: true }]),
      ).toEqual([]);
      expect(annexModelLists(" ".repeat(LONG))).toEqual([]);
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
      expectLinear((size) => minimumLoadInE(`0${" ".repeat(size)}x`));
      expect(minimumLoadInE(`0${" ".repeat(LONG)}x`)).toBeNull();
      expect(minimumLoadInE("20 .  e 1")).toBe(20);
    });

    it("takes a family's trailing wildcard off after a long run of tabs", () => {
      expectLinear((size) => familyStem(tabbedFamily(size)));
      expect(familyStem(tabbedFamily(LONG))).toBe(`… y`);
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
  },
);
