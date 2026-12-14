import { describe, expect, it } from "vitest";

import {
  judgeJobAuditChain,
  summarizeJobAuditChanges,
} from "./job-activity-summary";

describe("summarizeJobAuditChanges", () => {
  it("keeps scalar changes, names the structured ones and lifts the status", () => {
    expect(
      summarizeJobAuditChanges({
        status: { old: "IN_PROGRESS", new: "REVIEW" },
        dueDate: { old: "2026-12-10", new: "2026-12-12" },
        data: { old: {}, new: { points: [1, 2] } },
        officialExecution: { methodFingerprint: "x" },
        source: "desktop_sync",
      }),
    ).toEqual({
      status: { from: "IN_PROGRESS", to: "REVIEW" },
      changes: [{ field: "dueDate", from: "2026-12-10", to: "2026-12-12" }],
      changedFields: ["data"],
      channel: "desktop_sync",
      certificateInputSha256: null,
      signed: null,
      commentId: null,
    });
  });

  it("reads the approval's certificate hash, the API-key channel and the signature", () => {
    const summary = summarizeJobAuditChanges({
      status: { old: "REVIEW", new: "GENERATING_PDF" },
      certificateInputSha256: "58406a41",
      approvedVia: { channel: "api_key" },
      signatureMetadata: { signed: true, signerName: "Ana" },
    });
    expect(summary.certificateInputSha256).toBe("58406a41");
    expect(summary.channel).toBe("api_key");
    expect(summary.signed).toBe(true);
  });

  it("reads a comment's id and ignores anything that is not an object", () => {
    expect(
      summarizeJobAuditChanges({ commentId: 7, bodySha256: "ab" }).commentId,
    ).toBe(7);
    expect(summarizeJobAuditChanges(null).changes).toEqual([]);
  });
});

describe("judgeJobAuditChain", () => {
  const link = (seq: number, hash: string, prev: string | null) => ({
    chainSeq: seq,
    rowHash: hash,
    recomputed: hash,
    prevHash: prev,
    previousLinkHash: prev,
  });

  it("is intact when every link recomputes and points at its predecessor", () => {
    expect(judgeJobAuditChain([link(1, "a", null), link(4, "d", "c")])).toEqual(
      { state: "intact", links: 2, firstBreakSeq: null },
    );
  });

  it("is broken at the first link whose content no longer hashes to its row hash", () => {
    expect(
      judgeJobAuditChain([
        link(3, "c", "b"),
        { ...link(5, "e", "d"), recomputed: "tampered" },
        { ...link(9, "i", "h"), previousLinkHash: "other" },
      ]),
    ).toEqual({ state: "broken", links: 3, firstBreakSeq: 5 });
  });

  it("is broken when a link's predecessor is missing", () => {
    expect(
      judgeJobAuditChain([{ ...link(6, "f", "e"), previousLinkHash: null }])
        .state,
    ).toBe("broken");
  });

  it("says unchained when a row predates the chain", () => {
    expect(
      judgeJobAuditChain([
        {
          chainSeq: null,
          rowHash: null,
          recomputed: null,
          prevHash: null,
          previousLinkHash: null,
        },
      ]),
    ).toEqual({ state: "unchained", links: 0, firstBreakSeq: null });
  });
});
