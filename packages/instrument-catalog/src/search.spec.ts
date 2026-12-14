import { describe, expect, it } from "vitest";

import { familyPattern } from "./keys";
import {
  buildSearchIndex,
  editDistance,
  searchCatalogIndex,
  soundKey,
  type SearchBrand,
  type SearchModel,
} from "./search";

const SCALE = "balanca-digital";

function brand(id: string, name: string, aliases: string[] = []): SearchBrand {
  return {
    id,
    name,
    aliases,
    manufacturer: null,
    manufacturerAliases: [],
    assetTypes: [SCALE],
  };
}

function model(
  id: string,
  brandId: string,
  name: string,
  extra: Partial<SearchModel> = {},
): SearchModel {
  return {
    id,
    brandId,
    name,
    family: false,
    pattern: null,
    aliases: [],
    assetTypes: [SCALE],
    uses: 0,
    approvals: [],
    ...extra,
  };
}

const index = buildSearchIndex(
  [
    brand("b-filizola", "Filizola", ["Oswaldo Filizola"]),
    brand("b-mettlertoledo", "Mettler Toledo", ["Mettler-Toledo", "Mettler"]),
    brand("b-prix", "Prix", ["Toledo", "Toledo do Brasil"]),
    brand("b-arco", "Arco"),
    brand("b-marte", "Marte"),
    { ...brand("b-minipa", "Minipa"), assetTypes: ["termometro-digital"] },
  ],
  [
    model("m-filizola-id1500", "b-filizola", "ID-1500"),
    model("m-mettlertoledo-vtxxxx", "b-mettlertoledo", "VTX-xxx", {
      family: true,
      pattern: familyPattern("VTX-xxx", true),
    }),
    model("m-prix-9094", "b-prix", "9094", {
      approvals: [{ number: 236, year: 1994 }],
    }),
    model("m-prix-9094c", "b-prix", "9094C"),
    model("m-arco-ae9220p", "b-arco", "AE-9220P"),
    model("m-marte-ad", "b-marte", "AD", {
      family: true,
      pattern: familyPattern("AD", true),
    }),
    model("m-minipa-mt330a", "b-minipa", "MT-330A", {
      assetTypes: ["termometro-digital"],
    }),
  ],
);

const first = (query: string, assetType: string | null = SCALE) =>
  searchCatalogIndex(index, query, { assetType })[0];

describe("search", () => {
  it("finds a brand by a typo or by ear", () => {
    expect(first("Filisola")).toMatchObject({
      kind: "brand",
      id: "b-filizola",
      brandApprox: true,
    });
    expect(first("Metler VTX-xxx")?.brandId).toBe("b-mettlertoledo");
  });

  it("finds a model without its separators", () => {
    expect(first("AE9220P")).toMatchObject({
      id: "m-arco-ae9220p",
      match: "exact",
    });
    expect(first("arco ae 9220p")).toMatchObject({ id: "m-arco-ae9220p" });
  });

  it("finds the family of a member and keeps the member typed", () => {
    expect(first("Mettler VTX-120")).toMatchObject({
      id: "m-mettlertoledo-vtxxxx",
      match: "family",
      typedModel: "VTX 120",
    });
    expect(first("AD5002")).toMatchObject({
      id: "m-marte-ad",
      typedModel: "AD5002",
    });
  });

  it("ranks the model printed in full before its longer siblings", () => {
    const hits = searchCatalogIndex(index, "Toledo 9094", { assetType: SCALE });
    expect(hits.map((hit) => hit.id).slice(0, 2)).toEqual([
      "m-prix-9094",
      "m-prix-9094c",
    ]);
  });

  it("finds a model by the act that approved it", () => {
    expect(first("236/94")).toMatchObject({
      id: "m-prix-9094",
      approvalMatched: true,
    });
  });

  it("offers a typed brand first and only the chosen type's rows", () => {
    expect(first("toledo")).toMatchObject({ kind: "brand", id: "b-prix" });
    expect(first("minipa")).toBeUndefined();
    expect(first("minipa", "termometro-digital")?.id).toBe("b-minipa");
  });

  it("never changes a digit for a typo", () => {
    expect(searchCatalogIndex(index, "9095", { assetType: SCALE })).toEqual([]);
  });

  it("answers an empty or noise-only query with nothing", () => {
    expect(searchCatalogIndex(index, "", { assetType: SCALE })).toEqual([]);
    expect(
      searchCatalogIndex(index, "balança modelo", { assetType: SCALE }),
    ).toEqual([]);
  });

  it("compares by sound and by distance", () => {
    expect(soundKey("Filisola")).toBe(soundKey("Filizola"));
    expect(editDistance("mettler", "metler", 1)).toBe(1);
    expect(editDistance("abc", "abcdef", 1)).toBe(2);
  });
});
