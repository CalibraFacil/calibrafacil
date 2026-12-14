import { describe, expect, it, vi } from "vitest";

vi.mock("@calibra-facil/db", () => ({ db: {}, systemDb: {} }));
vi.mock("@calibra-facil/db/schema", () => ({
  emailSuppression: { id: "id", email: "email", scope: "scope" },
}));

import {
  normalizeSuppressionEmail,
  suppressionScopesToCheck,
} from "./suppression";

describe("REQ-SUP-002: normalization + scope fallback (pure)", () => {
  it("REQ-SUP-002 normalizes the address to lowercase + trimmed", () => {
    expect(normalizeSuppressionEmail("  USER@Example.COM ")).toBe(
      "user@example.com",
    );
  });

  it("REQ-SUP-002 checking 'marketing' also checks the broader 'all' scope", () => {
    expect(suppressionScopesToCheck("marketing")).toEqual(["marketing", "all"]);
  });

  it("REQ-SUP-002 checking 'all' only checks 'all'", () => {
    expect(suppressionScopesToCheck("all")).toEqual(["all"]);
  });
});
