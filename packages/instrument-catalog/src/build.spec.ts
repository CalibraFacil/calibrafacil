import { describe, expect, it } from "vitest";

import { buildCatalog, type ReadAct } from "./build";
import {
  INMETRO_FIXTURE_DIR,
  readCachedPages,
  readGoldenAct,
} from "./fixtures";
import { parseResultPage, readActText } from "./pam";
import type { PamListing } from "./types";

function listing(
  seqAto: number,
  number: number,
  year: number,
  ementa: string,
): PamListing {
  return {
    seqAto,
    number,
    year,
    date: `${year}-01-01`,
    status: "em_vigor",
    ementa,
    hasPdf: true,
  };
}

describe("buildCatalog", () => {
  it("builds brands, models and approvals from the cached pages", () => {
    const acts: ReadAct[] = readCachedPages(INMETRO_FIXTURE_DIR).flatMap(
      (page) =>
        parseResultPage(page.html).map((row) => ({
          list: page.list,
          listing: row,
        })),
    );
    const built = buildCatalog(acts);
    const unique = new Set(acts.map((act) => act.listing.seqAto));
    expect(built.counts.acts).toBe(unique.size);
    expect(unique.size).toBeGreaterThan(20);
    expect(built.approvals).toHaveLength(
      built.counts.acts - built.counts.outOfScope,
    );
    expect(built.models.length).toBeGreaterThan(10);
    const inove = built.models.find((model) => model.name.startsWith("INPSC"));
    expect(inove).toMatchObject({
      brandKey: "inove",
      family: true,
      assetTypes: ["balanca-digital"],
      part: "instrument",
      plate: { classes: ["III"] },
    });
    expect(inove?.approvals).toEqual([{ seqAto: 8894, role: "base" }]);
    expect(built.brands.find((brand) => brand.key === "inove")?.name).toBe(
      "Inove",
    );
  });

  it("gives a family's members their own rows and keeps the plate on the family", () => {
    const text = readActText(readGoldenAct("portaria-8-2012.pdfjs.txt"));
    const built = buildCatalog([
      {
        list: "balanca",
        listing: listing(
          5000,
          8,
          2012,
          "Aprovar a família de modelos AD, de instrumento de pesagem não automático, classe de exatidão II, marca MARTE",
        ),
        text,
      },
    ]);
    const family = built.models.find((model) => model.family);
    expect(family?.name).toBe("AD");
    expect(family?.plate?.classes).toEqual(["II"]);
    const member = built.models.find((model) => model.name === "AD5002");
    expect(member).toMatchObject({ family: false, plate: null });
    expect(built.brands.map((brand) => brand.name)).toEqual(["Marte"]);
  });

  it("links an aditivo to its parent and offers the parent's models under a brand it adds", () => {
    const built = buildCatalog([
      {
        list: "balanca",
        listing: listing(
          100,
          123,
          1997,
          "Aprovar o modelo 9094, de instrumento de pesagem não automático, classe de exatidão III, marca TOLEDO",
        ),
      },
      {
        list: "balanca",
        listing: {
          ...listing(
            200,
            46,
            2013,
            "Incluir a marca PRIX na Portaria Inmetro/Dimel nº 123/1997",
          ),
          date: "2013-03-08",
        },
      },
      {
        list: "balanca",
        listing: {
          ...listing(
            300,
            50,
            2014,
            "Alterar a placa de identificação dos modelos aprovados pela Portaria Inmetro/Dimel nº 123/1997",
          ),
          date: "2014-01-01",
        },
      },
    ]);
    expect(built.approvals.find((a) => a.seqAto === 200)?.parentSeqAto).toBe(
      100,
    );
    const model = built.models.find((m) => m.name === "9094");
    expect(model?.brandKey).toBe("prix");
    expect(model?.approvals).toEqual([
      { seqAto: 100, role: "base" },
      { seqAto: 200, role: "marca" },
      { seqAto: 300, role: "alteracao" },
    ]);
    expect(built.brands[0]?.aliases).toContain("Toledo");
  });

  it("leaves automatic weighing out of the catalog", () => {
    const built = buildCatalog([
      {
        list: "balanca",
        listing: listing(
          1,
          1,
          2020,
          "Aprovar o modelo AX-1 de instrumento de pesagem automático em movimento, marca X",
        ),
      },
    ]);
    expect(built.counts.outOfScope).toBe(1);
    expect(built.models).toEqual([]);
  });
});
