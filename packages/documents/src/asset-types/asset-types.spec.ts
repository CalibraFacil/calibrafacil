import { describe, expect, it } from "vitest";

import { documentAssetSpecs, documentAssetTypeName } from "./index.js";

describe("the asset-type document text", () => {
  it("prints a system type and its specifications in the document's language", () => {
    expect(documentAssetTypeName("de", "paquimetro", "Paquímetro")).toBe(
      "Messschieber",
    );
    expect(
      documentAssetSpecs("de", "paquimetro", [
        { key: "instrumentType", label: "Tipo", value: "Analógico" },
        { key: "capacity", label: "Capacidade", value: "150 mm" },
      ]),
    ).toEqual([
      { key: "instrumentType", label: "Bauart", value: "Analog" },
      { key: "capacity", label: "Messbereich", value: "150 mm" },
    ]);
  });

  it("keeps the pt-BR text, a lab's own type and a spec without a key as stored", () => {
    expect(documentAssetTypeName("pt-BR", "paquimetro", "Paquímetro")).toBe(
      "Paquímetro",
    );
    expect(documentAssetTypeName("en", "minha-balanca", "Minha balança")).toBe(
      "Minha balança",
    );
    expect(
      documentAssetSpecs("en", "paquimetro", [
        { label: "Capacidade", value: "150 mm" },
      ]),
    ).toEqual([{ label: "Capacidade", value: "150 mm" }]);
  });
});
