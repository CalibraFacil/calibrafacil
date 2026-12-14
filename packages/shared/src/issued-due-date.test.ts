import { describe, expect, it } from "vitest";
import { resolveIssuedDueDate } from "./finance";

describe("resolveIssuedDueDate", () => {
  const lateEvening = new Date("2026-10-16T02:30:00.000Z");

  it("keeps a due date of tomorrow in the laboratory when issuing between 21:00 and 24:00", () => {
    const tomorrow = new Date("2026-10-16T00:00:00.000Z");
    expect(resolveIssuedDueDate(tomorrow, lateEvening)).toBe(tomorrow);
  });

  it("keeps a later due date", () => {
    const later = new Date("2026-11-20T00:00:00.000Z");
    expect(resolveIssuedDueDate(later, lateEvening)).toBe(later);
  });

  it("replaces a due date that is today or earlier with the default terms", () => {
    const today = new Date("2026-10-15T00:00:00.000Z");
    const replaced = resolveIssuedDueDate(today, lateEvening);
    expect(replaced).not.toBe(today);
    expect(replaced.getTime()).toBeGreaterThan(lateEvening.getTime());
    expect(
      resolveIssuedDueDate(
        new Date("2026-10-01T00:00:00.000Z"),
        lateEvening,
      ).getTime(),
    ).toBeGreaterThan(lateEvening.getTime());
  });

  it("uses the default terms when there is no due date", () => {
    expect(resolveIssuedDueDate(null, lateEvening).getTime()).toBeGreaterThan(
      lateEvening.getTime(),
    );
  });
});
