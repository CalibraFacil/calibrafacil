import type {
  JobActivityChange,
  JobActivityEntry,
  JobActivityFact,
} from "@calibra-facil/contracts";
import { readCertificateRenderFailure } from "@calibra-facil/contracts/certificate-render-failure";
import { isRecord } from "@calibra-facil/shared/record";

type Summary = Pick<
  JobActivityEntry,
  | "status"
  | "changes"
  | "changedFields"
  | "channel"
  | "certificateInputSha256"
  | "signed"
  | "commentId"
>;

const META_KEYS = new Set([
  "source",
  "channel",
  "deviceClockSkewMs",
  "apiKeyId",
  "apiKeyName",
  "apiKeyPrefix",
  "approvedVia",
  "officialExecution",
  "standardsJudgedAt",
  "standardsWarnings",
  "desktopSubmittedResults",
  "clientSubmittedResults",
  "unitConversions",
  "certificateInputSha256",
  "signatureMetadata",
  "commentId",
  "bodySha256",
  "initial",
  "technicianId",
  "status",
]);

function scalarText(value: unknown): string | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return undefined;
}

function isChange(value: unknown): value is { old: unknown; new: unknown } {
  return isRecord(value) && "old" in value && "new" in value;
}

function channelOf(changes: Record<string, unknown>): Summary["channel"] {
  if (changes.channel === "api_key" || isRecord(changes.approvedVia)) {
    return "api_key";
  }
  if (changes.source === "desktop_sync") return "desktop_sync";
  if (changes.source === "public_api") return "public_api";
  if (changes.source === "worker") return "worker";
  return null;
}

function statusOf(value: unknown): Summary["status"] {
  if (isChange(value)) {
    const from = scalarText(value.old);
    const to = scalarText(value.new);
    return { from: from ?? null, to: to ?? null };
  }
  return null;
}

function signedOf(value: unknown): boolean | null {
  if (!isRecord(value)) return null;
  return typeof value.signed === "boolean" ? value.signed : null;
}

export function summarizeJobAuditChanges(changes: unknown): Summary {
  const empty: Summary = {
    status: null,
    changes: [],
    changedFields: [],
    channel: null,
    certificateInputSha256: null,
    signed: null,
    commentId: null,
  };
  if (!isRecord(changes)) return empty;

  const scalarChanges: JobActivityChange[] = [];
  const changedFields: string[] = [];
  for (const [field, value] of Object.entries(changes)) {
    if (META_KEYS.has(field) || !isChange(value)) continue;
    const from = scalarText(value.old);
    const to = scalarText(value.new);
    if (from === undefined || to === undefined) {
      changedFields.push(field);
      continue;
    }
    if (from === to) continue;
    scalarChanges.push({ field, from, to });
  }

  return {
    status: statusOf(changes.status),
    changes: scalarChanges,
    changedFields,
    channel: channelOf(changes),
    certificateInputSha256:
      typeof changes.certificateInputSha256 === "string"
        ? changes.certificateInputSha256
        : null,
    signed: signedOf(changes.signatureMetadata),
    commentId:
      typeof changes.commentId === "number" &&
      Number.isInteger(changes.commentId)
        ? changes.commentId
        : null,
  };
}

type ChainRow = {
  chainSeq: number | null;
  prevHash: string | null;
  rowHash: string | null;
  recomputed: string | null;
  previousLinkHash: string | null;
};

export function judgeJobAuditChain(rows: readonly ChainRow[]): {
  state: "intact" | "broken" | "unchained";
  links: number;
  firstBreakSeq: number | null;
} {
  let links = 0;
  let unchained = false;
  let firstBreakSeq: number | null = null;
  for (const row of rows) {
    if (row.chainSeq === null) {
      unchained = true;
      continue;
    }
    links += 1;
    const expectedPrev = row.chainSeq === 1 ? null : row.previousLinkHash;
    const broken =
      row.rowHash === null ||
      row.rowHash !== row.recomputed ||
      (row.chainSeq > 1 && expectedPrev === null) ||
      row.prevHash !== expectedPrev;
    if (broken && (firstBreakSeq === null || row.chainSeq < firstBreakSeq)) {
      firstBreakSeq = row.chainSeq;
    }
  }
  if (firstBreakSeq !== null) return { state: "broken", links, firstBreakSeq };
  if (unchained) return { state: "unchained", links, firstBreakSeq: null };
  return { state: "intact", links, firstBreakSeq: null };
}

type SubmissionVerdict = "outside" | "partly_outside" | "unverified";

function submissionVerdictOf(value: unknown): SubmissionVerdict | null {
  return value === "outside" ||
    value === "partly_outside" ||
    value === "unverified"
    ? value
    : null;
}

function stringOf(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function submissionFacts(changes: Record<string, unknown>): JobActivityFact[] {
  const facts: JobActivityFact[] = [];
  const submission = changes.submission;
  if (isRecord(submission)) {
    if (submission.environmentOutOfLimits === true) {
      facts.push({ key: "environment_out_of_limits" });
    }
    const verdict = submissionVerdictOf(submission.scopeVerdict);
    if (verdict) {
      facts.push({
        key: "submitted_scope",
        verdict,
        belowCmc: submission.belowCmc === true,
      });
    }
    if (typeof submission.backdateDays === "number") {
      facts.push({ key: "backdated", days: submission.backdateDays });
    }
  }
  const judged = changes.standardsJudgedAt;
  if (isRecord(judged) && Array.isArray(judged.validOnlyBecauseBackdated)) {
    const standardNames = judged.validOnlyBecauseBackdated.filter(
      (name): name is string => typeof name === "string",
    );
    const performedAt = stringOf(judged.performedAt);
    if (standardNames.length > 0 && performedAt) {
      facts.push({
        key: "standards_judged_at_execution",
        performedAt,
        standardNames,
      });
    }
  }
  return facts;
}

function visitRemovalFacts(
  changes: Record<string, unknown>,
): JobActivityFact[] {
  const visitId = changes.removedFromVisitId;
  return typeof visitId === "number" && Number.isInteger(visitId)
    ? [{ key: "removed_from_visit", visitId }]
    : [];
}

export function jobActivityFacts(
  action: string,
  changes: unknown,
): JobActivityFact[] {
  if (!isRecord(changes)) return [];
  switch (action) {
    case "submit":
      return submissionFacts(changes);
    case "approve": {
      const verdict = submissionVerdictOf(changes.scopeVerdict);
      return changes.outsideScopeConfirmed === true && verdict
        ? [{ key: "approved_outside_scope", verdict }]
        : [];
    }
    case "approve_reverted":
      return [{ key: "approval_reverted" }];
    case "amendment_started": {
      const amendmentCode = stringOf(changes.amendedJobCode);
      return amendmentCode ? [{ key: "amendment_opened", amendmentCode }] : [];
    }
    case "cancel":
      return visitRemovalFacts(changes);
    case "amendment_canceled": {
      const amendmentCode = stringOf(changes.amendedJobCode);
      return [
        ...(amendmentCode
          ? [{ key: "amendment_canceled" as const, amendmentCode }]
          : []),
        ...visitRemovalFacts(changes),
      ];
    }
    case "supersede": {
      const replacementCode = stringOf(changes.supersededByJobCode);
      return replacementCode ? [{ key: "superseded_by", replacementCode }] : [];
    }
    case "certificate_error": {
      const failure = readCertificateRenderFailure(changes.failure);
      return failure ? [{ key: "render_failed", failure }] : [];
    }
    default:
      return [];
  }
}
