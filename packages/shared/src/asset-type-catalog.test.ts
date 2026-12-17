import { afterEach, describe, expect, it } from "vitest";
import {
  assetTypeDescription,
  assetTypeFieldLabel,
  assetTypeLabel,
  assetTypeOptionLabel,
  localizeAssetTypeDefinition,
} from "./asset-type-catalog";
import { lowercaseInSentence } from "./text";
import { installUiTextTranslator } from "./ui-text";

const GERMAN: Record<string, string> = {
  "asset type paquimetro\u0004Paquímetro": "Messschieber",
  "asset type paquimetro\u0004Paquímetros analógicos e digitais para medição dimensional linear":
    "Analoge und digitale Messschieber für Längenmessungen",
  "asset type paquimetro\u0004Capacidade": "Messbereich",
  "asset type paquimetro\u0004Tipo": "Bauart",
  "asset type paquimetro\u0004Analógico": "Analog",
  "asset type paquimetro\u0004Digital": "Digital",
};

function speakGerman() {
  installUiTextTranslator(
    (text, context) => GERMAN[`${context ?? ""}\u0004${text}`] ?? text,
  );
}

afterEach(() => installUiTextTranslator(null));

describe("the system asset-type catalog", () => {
  it("translates a system type by its slug and keeps a lab's own type as written", () => {
    speakGerman();
    expect(assetTypeLabel("paquimetro", "Paquímetro")).toBe("Messschieber");
    expect(assetTypeLabel("paquimetro", "Paquimetro renomeado")).toBe(
      "Messschieber",
    );
    expect(assetTypeLabel("paquimetro-da-casa", "Paquímetro")).toBe(
      "Paquímetro",
    );
    expect(assetTypeLabel(null, null)).toBeNull();
    expect(assetTypeDescription("paquimetro", null)).toBe(
      "Analoge und digitale Messschieber für Längenmessungen",
    );
  });

  it("translates a system field label and its option values, never a stored value of another field", () => {
    speakGerman();
    expect(
      assetTypeFieldLabel("paquimetro", { key: "capacity", label: "X" }),
    ).toBe("Messbereich");
    expect(
      assetTypeFieldLabel("paquimetro", { key: "custom", label: "Cor" }),
    ).toBe("Cor");
    expect(
      assetTypeOptionLabel("paquimetro", "instrumentType", "Analógico"),
    ).toBe("Analog");
    expect(assetTypeOptionLabel("paquimetro", "jawType", "Analógico")).toBe(
      "Analógico",
    );
  });

  it("localizes a definition and keeps the source label and the stored option values", () => {
    speakGerman();
    const [capacity, type] = localizeAssetTypeDefinition("paquimetro", [
      { key: "capacity", label: "Capacidade", type: "number" },
      {
        key: "instrumentType",
        label: "Tipo",
        type: "select",
        options: ["Analógico", "Digital"],
      },
    ]);
    expect(capacity).toMatchObject({
      label: "Messbereich",
      sourceLabel: "Capacidade",
    });
    expect(type?.options).toEqual(["Analógico", "Digital"]);
    expect(type?.optionLabels).toEqual({
      Analógico: "Analog",
      Digital: "Digital",
    });
  });

  it("leaves a definition in pt-BR when no translator is installed", () => {
    const [capacity] = localizeAssetTypeDefinition("paquimetro", [
      { key: "capacity", label: "Capacidade Antiga" },
    ]);
    expect(capacity).toMatchObject({
      label: "Capacidade",
      sourceLabel: "Capacidade",
    });
  });
});

describe("lowercaseInSentence", () => {
  it("keeps German nouns capitalized", () => {
    expect(lowercaseInSentence("Messschieber", "de")).toBe("Messschieber");
    expect(lowercaseInSentence("Paquímetro", "pt-BR")).toBe("paquímetro");
  });
});
