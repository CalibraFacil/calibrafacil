import { describe, expect, it } from "vitest";

import {
  judgeJobAuditChain,
  jobActivityFacts,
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

describe("jobActivityFacts (QA-042)", () => {
  it("turns a submission's flags into typed facts, not a Portuguese sentence", () => {
    expect(
      jobActivityFacts("submit", {
        submission: {
          environmentOutOfLimits: true,
          scopeVerdict: "outside",
          belowCmc: true,
          backdateDays: 10,
        },
        standardsJudgedAt: {
          performedAt: "2026-06-01T12:00:00.000Z",
          standardIds: [3],
          validOnlyBecauseBackdated: ["Massa 1 kg"],
        },
      }),
    ).toEqual([
      { key: "environment_out_of_limits" },
      { key: "submitted_scope", verdict: "outside", belowCmc: true },
      { key: "backdated", days: 10 },
      {
        key: "standards_judged_at_execution",
        performedAt: "2026-06-01T12:00:00.000Z",
        standardNames: ["Massa 1 kg"],
      },
    ]);
  });

  it("names the amendment and the replacement by code", () => {
    expect(
      jobActivityFacts("amendment_started", { amendedJobCode: "CAL-2" }),
    ).toEqual([{ key: "amendment_opened", amendmentCode: "CAL-2" }]);
    expect(
      jobActivityFacts("amendment_canceled", { amendedJobCode: "CAL-2" }),
    ).toEqual([{ key: "amendment_canceled", amendmentCode: "CAL-2" }]);
    expect(
      jobActivityFacts("supersede", { supersededByJobCode: "CAL-3" }),
    ).toEqual([{ key: "superseded_by", replacementCode: "CAL-3" }]);
  });

  it("reads an approval outside the scope and a failed render's code", () => {
    expect(
      jobActivityFacts("approve", {
        outsideScopeConfirmed: true,
        scopeVerdict: "partly_outside",
      }),
    ).toEqual([{ key: "approved_outside_scope", verdict: "partly_outside" }]);
    expect(jobActivityFacts("approve", { scopeVerdict: "inside" })).toEqual([]);
    expect(
      jobActivityFacts("certificate_error", {
        failure: { code: "render_stuck", minutes: 15 },
        source: "queue-backstop",
      }),
    ).toEqual([
      { key: "render_failed", failure: { code: "render_stuck", minutes: 15 } },
    ]);
    expect(
      jobActivityFacts("certificate_error", {
        failure: {
          code: "signing_certificate_lapsed",
          lapse: "certificate_expired",
          expiredOn: "2026-03-12",
          icpBrasil: true,
        },
      }),
    ).toEqual([
      {
        key: "render_failed",
        failure: {
          code: "signing_certificate_lapsed",
          lapse: "certificate_expired",
          expiredOn: "2026-03-12",
          icpBrasil: true,
        },
      },
    ]);
    expect(
      jobActivityFacts("certificate_error", { failure: { code: "boom" } }),
    ).toEqual([]);
  });

  it("names the visit a canceled calibration was removed from, as a fact, not a sentence", () => {
    expect(
      jobActivityFacts("cancel", {
        status: { old: "DRAFT", new: "CANCELED" },
        removedFromVisitId: 12,
      }),
    ).toEqual([{ key: "removed_from_visit", visitId: 12 }]);
    expect(
      jobActivityFacts("amendment_canceled", {
        amendedJobCode: "CAL-2",
        removedFromVisitId: 12,
      }),
    ).toEqual([
      { key: "amendment_canceled", amendmentCode: "CAL-2" },
      { key: "removed_from_visit", visitId: 12 },
    ]);
    expect(
      jobActivityFacts("cancel", { status: { old: "DRAFT", new: "CANCELED" } }),
    ).toEqual([]);
  });
});
