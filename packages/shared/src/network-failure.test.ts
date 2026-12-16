import { describe, expect, it } from "vitest";
import { isNetworkFailure } from "./network-failure";

describe("isNetworkFailure", () => {
  it("recognises a browser fetch that never reached the server", () => {
    expect(isNetworkFailure(new TypeError("Failed to fetch"))).toBe(true);
    expect(isNetworkFailure(new TypeError("Load failed"))).toBe(true);
    const named = new Error("Sem conexão");
    named.name = "CalibraNetworkError";
    expect(isNetworkFailure(named)).toBe(true);
  });

  it("leaves application errors alone", () => {
    expect(isNetworkFailure(new Error("Failed to fetch"))).toBe(false);
    expect(isNetworkFailure(new TypeError("x is undefined"))).toBe(false);
    expect(isNetworkFailure("Failed to fetch")).toBe(false);
  });
});
