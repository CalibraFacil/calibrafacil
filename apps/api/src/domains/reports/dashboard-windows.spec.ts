import { describe, expect, it } from "vitest";
import { getDashboardWindows } from "./dashboard-windows";

describe("dashboard windows (REQ-DATE-009)", () => {
  const lastEveningOfMay = new Date("2026-05-31T23:30:00-03:00");

  it("keeps the month and today on the laboratory calendar late in the evening", () => {
    const windows = getDashboardWindows(lastEveningOfMay);

    expect(windows.startOfMonth.toISOString()).toBe("2026-05-01T03:00:00.000Z");
    expect(windows.endOfToday.toISOString()).toBe("2026-06-01T02:59:59.999Z");
  });

  it("offsets the rolling windows from the same instant", () => {
    const windows = getDashboardWindows(lastEveningOfMay);

    expect(windows.thirtyDaysFromNow.toISOString()).toBe(
      "2026-07-01T02:30:00.000Z",
    );
    expect(windows.sevenDaysFromNow.toISOString()).toBe(
      "2026-06-08T02:30:00.000Z",
    );
    expect(windows.ninetyDaysAgo.toISOString()).toBe(
      "2026-03-03T02:30:00.000Z",
    );
  });
});
