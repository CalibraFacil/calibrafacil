import { describe, expect, it } from "vitest";
import { detectStaleDesktopBase } from "./";

describe("detectStaleDesktopBase — millisecond ISO comparison", () => {
  it("REQ-REL-SYNC-201: server updatedAt strictly after base → diverged", () => {
    const result = detectStaleDesktopBase({
      baseUpdatedAt: "2026-06-01T00:00:00.000Z",
      serverUpdatedAt: new Date("2026-06-01T00:00:00.001Z"),
    });

    expect(result).toEqual({
      diverged: true,
      serverUpdatedAtIso: "2026-06-01T00:00:00.001Z",
      baseUpdatedAt: "2026-06-01T00:00:00.000Z",
    });
  });

  it("REQ-REL-SYNC-202: base equal to server updatedAt (to the ms) → NOT diverged", () => {
    expect(
      detectStaleDesktopBase({
        baseUpdatedAt: "2026-06-01T12:30:00.000Z",
        serverUpdatedAt: new Date("2026-06-01T12:30:00.000Z"),
      }),
    ).toEqual({ diverged: false });
  });

  it("REQ-REL-SYNC-202: server updatedAt before base → NOT diverged", () => {
    expect(
      detectStaleDesktopBase({
        baseUpdatedAt: "2026-06-01T12:30:00.000Z",
        serverUpdatedAt: new Date("2026-05-01T12:30:00.000Z"),
      }),
    ).toEqual({ diverged: false });
  });

  it("REQ-REL-SYNC-203: null base → NOT diverged (legacy desktop)", () => {
    expect(
      detectStaleDesktopBase({
        baseUpdatedAt: null,
        serverUpdatedAt: new Date("2026-06-01T12:30:00.000Z"),
      }),
    ).toEqual({ diverged: false });
  });

  it("REQ-REL-SYNC-203: absent (undefined) base → NOT diverged (older build)", () => {
    expect(
      detectStaleDesktopBase({
        baseUpdatedAt: undefined,
        serverUpdatedAt: new Date("2026-06-01T12:30:00.000Z"),
      }),
    ).toEqual({ diverged: false });
  });

  it("unparseable base → NOT diverged (cannot check, apply as today)", () => {
    expect(
      detectStaleDesktopBase({
        baseUpdatedAt: "not-a-date",
        serverUpdatedAt: new Date("2026-06-01T12:30:00.000Z"),
      }),
    ).toEqual({ diverged: false });
  });

  it("accepts an ISO string server updatedAt (not only a Date)", () => {
    expect(
      detectStaleDesktopBase({
        baseUpdatedAt: "2026-06-01T00:00:00.000Z",
        serverUpdatedAt: "2026-07-01T00:00:00.000Z",
      }),
    ).toEqual({
      diverged: true,
      serverUpdatedAtIso: "2026-07-01T00:00:00.000Z",
      baseUpdatedAt: "2026-06-01T00:00:00.000Z",
    });
  });
});
