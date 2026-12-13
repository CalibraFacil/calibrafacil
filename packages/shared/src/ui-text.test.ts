import { afterEach, describe, expect, it } from "vitest";
import {
  installUiTextTranslator,
  translateUiText,
  uiText,
  uiTextOptions,
  uiTextRecord,
} from "./ui-text";

const english: Record<string, string> = {
  Rascunho: "Draft",
  Emitido: "Issued",
};

afterEach(() => installUiTextTranslator(null));

describe("uiText", () => {
  it("returns the text unchanged and translates on read", () => {
    expect(uiText("Rascunho")).toBe("Rascunho");
    expect(translateUiText("Rascunho")).toBe("Rascunho");
    installUiTextTranslator((text) => english[text] ?? text);
    expect(translateUiText("Rascunho")).toBe("Draft");
    expect(translateUiText("Desconhecido")).toBe("Desconhecido");
  });
});

describe("uiTextRecord", () => {
  const LABELS = uiTextRecord({
    draft: uiText("Rascunho"),
    issued: uiText("Emitido"),
  } satisfies Record<"draft" | "issued", string>);

  it("reads pt-BR when no locale is active (the server)", () => {
    expect(LABELS.draft).toBe("Rascunho");
    expect({ ...LABELS }).toEqual({ draft: "Rascunho", issued: "Emitido" });
  });

  it("translates every read, after the map was built", () => {
    installUiTextTranslator((text) => english[text] ?? text);
    expect(LABELS.draft).toBe("Draft");
    expect(Object.entries(LABELS)).toEqual([
      ["draft", "Draft"],
      ["issued", "Issued"],
    ]);
    expect(Object.keys(LABELS)).toEqual(["draft", "issued"]);
  });
});

describe("uiTextOptions", () => {
  const OPTIONS = uiTextOptions([
    { value: "draft", label: uiText("Rascunho") },
    { value: "issued", label: uiText("Emitido") },
  ]);

  it("keeps the other fields and translates the label on read", () => {
    expect(OPTIONS.map((option) => option.label)).toEqual([
      "Rascunho",
      "Emitido",
    ]);
    installUiTextTranslator((text) => english[text] ?? text);
    expect(OPTIONS.map((option) => option.label)).toEqual(["Draft", "Issued"]);
    expect(OPTIONS[0]?.value).toBe("draft");
    expect({ ...OPTIONS[1] }).toEqual({ value: "issued", label: "Issued" });
  });
});
