import { describe, expect, it } from "vitest";

import { digitShortcutIndex, filterPropertyOptions } from "./property-pill";

describe("filterPropertyOptions", () => {
  const options = [
    { value: "counter", label: "Balcão" },
    { value: "carrier", label: "Transportadora", detail: "Braspress" },
  ];

  it("matches label and detail without accents or case", () => {
    expect(
      filterPropertyOptions(options, "balcao").map((o) => o.value),
    ).toEqual(["counter"]);
    expect(filterPropertyOptions(options, "BRAS").map((o) => o.value)).toEqual([
      "carrier",
    ]);
    expect(filterPropertyOptions(options, "  ")).toHaveLength(2);
  });
});

describe("digitShortcutIndex", () => {
  const plain = { ctrlKey: false, metaKey: false, altKey: false };

  it("maps 1-9 to the option index, and nothing with a modifier", () => {
    expect(digitShortcutIndex({ ...plain, key: "1" })).toBe(0);
    expect(digitShortcutIndex({ ...plain, key: "9" })).toBe(8);
    expect(digitShortcutIndex({ ...plain, key: "0" })).toBeNull();
    expect(digitShortcutIndex({ ...plain, key: "a" })).toBeNull();
    expect(
      digitShortcutIndex({ ...plain, key: "2", ctrlKey: true }),
    ).toBeNull();
  });
});
