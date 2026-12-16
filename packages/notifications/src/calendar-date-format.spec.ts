import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { formatCalendarDate } from "@calibra-facil/shared/format";

describe("formatCalendarDate", () => {
  const originalTimeZone = process.env.TZ;

  beforeAll(() => {
    process.env.TZ = "America/Sao_Paulo";
  });

  afterAll(() => {
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
  });

  it("prints the day a stored calendar date names", () => {
    const stored = new Date("2026-10-15T00:00:00.000Z");
    expect(stored.toLocaleDateString("pt-BR")).toBe("14/10/2026");
    expect(formatCalendarDate(stored)).toBe("15/10/2026");
  });

  it("reads a value stored at another hour by the same rule (São Paulo day)", () => {
    expect(formatCalendarDate(new Date("2026-10-15T15:00:00.000Z"))).toBe(
      "15/10/2026",
    );
    expect(formatCalendarDate(new Date("2026-10-15T01:30:00.000Z"))).toBe(
      "14/10/2026",
    );
  });
});
