import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GENERATED_PATH,
  collectUiTextLiterals,
  renderGeneratedFile,
} from "./ui-text-messages";

describe("ui-text.generated.ts", () => {
  it("lists every uiText literal of the shared packages (run gen:ui-text)", () => {
    expect(readFileSync(GENERATED_PATH, "utf8")).toBe(
      renderGeneratedFile(collectUiTextLiterals()),
    );
  });

  it("escapes template syntax in a literal", () => {
    expect(
      renderGeneratedFile([{ text: "a `b` $c \\ d", file: "x.ts" }]),
    ).toContain("msg`a \\`b\\` $c \\\\ d`,");
  });

  it("refuses ICU braces in shared vocabulary", () => {
    expect(() =>
      renderGeneratedFile([{ text: "{n} itens", file: "x.ts" }]),
    ).toThrow(/braces/);
  });
});

describe("uiText contexts", () => {
  it("keeps the same text under two contexts as two messages", () => {
    const file = renderGeneratedFile([
      { text: "Recebido", context: "payment status", file: "a.ts" },
      { text: "Recebido", file: "b.ts" },
    ]);
    expect(file).toContain("msg`Recebido`,");
    expect(file).toContain(
      'msg({ message: "Recebido", context: "payment status" }),',
    );
  });
});
