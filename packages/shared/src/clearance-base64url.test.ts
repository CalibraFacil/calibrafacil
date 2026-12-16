import { describe, expect, it } from "vitest";
import { sha256Base64Url } from "./clearance";

describe("sha256Base64Url", () => {
  it("turns base64 into unpadded base64url", () => {
    expect(sha256Base64Url("ab+/cd==")).toBe("ab-_cd");
    expect(sha256Base64Url("abcd")).toBe("abcd");
    expect(sha256Base64Url("====")).toBe("");
  });

  it("strips a long run of padding in linear time", () => {
    const input = `${"=".repeat(200_000)}x${"=".repeat(200_000)}`;
    const started = performance.now();
    expect(sha256Base64Url(input)).toBe(`${"=".repeat(200_000)}x`);
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});
