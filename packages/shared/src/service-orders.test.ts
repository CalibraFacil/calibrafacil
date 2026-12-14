import { describe, expect, it } from "vitest";

import { isServiceOrderStatus, SERVICE_ORDER_STATUSES } from "./service-orders";

describe("isServiceOrderStatus", () => {
  it("accepts every known status", () => {
    for (const status of SERVICE_ORDER_STATUSES) {
      expect(isServiceOrderStatus(status)).toBe(true);
    }
  });

  it("rejects values a jsonb column could plausibly hold", () => {
    for (const value of [
      undefined,
      null,
      "",
      "CLOSED",
      "not_a_status",
      42,
      { status: "closed" },
      ["closed"],
    ]) {
      expect(isServiceOrderStatus(value)).toBe(false);
    }
  });
});
