import { describe, expect, it } from "vitest";
import {
  VERIFY_MARKER_TOKEN,
  hasVerifyMarker,
  splitVerifyMarkers,
  withVerifyMarker,
} from "./verify-marker";

describe("verification marker", () => {
  it("writes the neutral token in the method's language", () => {
    const text = `${VERIFY_MARKER_TOKEN} Konvektion fehlt.`;
    expect(withVerifyMarker(text, "de")).toBe("[PRÜFEN] Konvektion fehlt.");
    expect(withVerifyMarker(VERIFY_MARKER_TOKEN, "en")).toBe("[VERIFY]");
    expect(withVerifyMarker(VERIFY_MARKER_TOKEN, "pt-BR")).toBe("[VERIFICAR]");
  });

  it("finds the marker of any language, and the token, in a method's text", () => {
    expect(splitVerifyMarkers("Code [PRÜFEN] und [VERIFICAR].")).toEqual([
      { kind: "text", text: "Code " },
      { kind: "marker" },
      { kind: "text", text: " und " },
      { kind: "marker" },
      { kind: "text", text: "." },
    ]);
    expect(hasVerifyMarker(`a ${VERIFY_MARKER_TOKEN}`)).toBe(true);
    expect(hasVerifyMarker("[DA VERIFICARE]")).toBe(true);
    expect(hasVerifyMarker("VERIFICAR e VALIDAR")).toBe(false);
  });
});
