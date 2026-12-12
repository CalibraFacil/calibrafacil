import { describe, expect, it } from "vitest";

import { cn } from "./utils";

describe("cn", () => {
  it("keeps a text colour next to a type preset", () => {
    expect(cn("text-muted-foreground", "text-label")).toBe(
      "text-muted-foreground text-label",
    );
    expect(cn("text-label", "text-ink-2")).toBe("text-label text-ink-2");
    expect(cn("text-readout", "text-destructive-foreground")).toBe(
      "text-readout text-destructive-foreground",
    );
  });

  it("lets the last type preset win over another size", () => {
    expect(cn("text-sm", "text-label")).toBe("text-label");
    expect(cn("text-label", "text-readout")).toBe("text-readout");
    expect(cn("text-readout", "text-xs")).toBe("text-xs");
  });

  it("keeps weight and tracking utilities beside a preset", () => {
    expect(cn("text-label", "font-semibold", "tracking-tight")).toBe(
      "text-label font-semibold tracking-tight",
    );
  });

  it("merges ordinary heights", () => {
    expect(cn("h-9", "h-8")).toBe("h-8");
  });
});
