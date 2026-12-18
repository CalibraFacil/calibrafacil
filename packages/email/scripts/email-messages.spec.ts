import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  GENERATED_PATH,
  collectEmailMessages,
  renderGeneratedFile,
} from "./email-messages";

describe("messages.generated.ts", () => {
  it("lists every e-mail message (run pnpm --filter @calibra-facil/email gen:messages)", () => {
    expect(readFileSync(GENERATED_PATH, "utf8")).toBe(
      renderGeneratedFile(collectEmailMessages()),
    );
  });

  it("keeps one entry per message, sorted", () => {
    const file = renderGeneratedFile([
      { text: "B", file: "a.ts" },
      { text: "A {name}", file: "b.ts" },
      { text: "B", file: "c.ts" },
    ]);
    expect(file).toContain(
      '  msg({ message: "A {name}" }),\n  msg({ message: "B" }),\n];',
    );
  });
});
