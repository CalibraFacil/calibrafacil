import { describe, expect, it } from "vitest";

import { ootNoticeAnchor } from "./status";

describe("ootNoticeAnchor", () => {
  it("is built from the notice and certificate numbers, never the acknowledgement token", () => {
    expect(
      ootNoticeAnchor({
        ncNumber: "NC-2026-0007",
        certificateNumber: "CAL-2026/9006",
      }),
    ).toBe("aviso-NC-2026-0007-CAL-2026-9006");
    expect(
      ootNoticeAnchor({ ncNumber: "NC-2026-0008", certificateNumber: null }),
    ).toBe("aviso-NC-2026-0008");
  });
});
