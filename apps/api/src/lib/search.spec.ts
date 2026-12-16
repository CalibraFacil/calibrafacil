import { describe, expect, it, vi } from "vitest";
import { resolveTextSearch } from "./search";

describe("resolveTextSearch", () => {
  it("skips the candidate function for queries under three real characters", async () => {
    const searchCandidates = vi.fn(async () => [1]);
    const queries = ["ab", "%", "a_%", " %b "];
    const results = await Promise.all(
      queries.map((query) =>
        resolveTextSearch({ searchCandidates }, "calibration_job", query),
      ),
    );
    expect(results).toEqual(
      queries.map((query) => ({ kind: "broad", pattern: `%${query.trim()}%` })),
    );
    expect(searchCandidates).not.toHaveBeenCalled();
  });

  it("asks the candidate function once the query is selective enough", async () => {
    const searchCandidates = vi.fn(async () => [7, 9]);
    expect(
      await resolveTextSearch({ searchCandidates }, "calibration_job", "CAL-2"),
    ).toEqual({ kind: "candidates", ids: [7, 9] });
    expect(searchCandidates).toHaveBeenCalledOnce();
  });

  it("passes the same fixed candidate limit for every laboratory, whatever the size of the tables", async () => {
    const searchCandidates = vi.fn(async () => null);
    expect(
      await resolveTextSearch({ searchCandidates }, "asset", "Balança"),
    ).toEqual({ kind: "broad", pattern: "%Balança%" });
    expect(searchCandidates).toHaveBeenCalledWith("asset", "Balança", 20_000);
  });
});
