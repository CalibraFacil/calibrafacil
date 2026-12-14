import { z } from "zod";
import { syncBootstrapResponseSchema } from "./sync";

export const SYNC_CHANGE_SEQ_PROTOCOL_VERSION = 3;

export const SYNC_PULL_PROTOCOL_PARAM = "protocolVersion";

const CURSOR_PATTERN = /^v3\|(\d{1,20})\|(\d{1,19})(?:\|([0-9a-z]{1,16}))?$/;
const MAX_XID = 18_446_744_073_709_551_615n;
const MAX_SEQ = 9_223_372_036_854_775_807n;

export type SyncChangePosition = { xid: bigint; seq: bigint };

export function formatSyncChangeCursor(
  position: SyncChangePosition,
  scope?: string,
): string {
  const base = `v3|${position.xid}|${position.seq}`;
  return scope ? `${base}|${scope}` : base;
}

export type ParsedSyncChangeCursor =
  | {
      kind: "position";
      position: SyncChangePosition;
      scope?: string;
    }
  | { kind: "absent" }
  | { kind: "foreign" };

export function parseSyncChangeCursor(
  cursor: string | null | undefined,
): ParsedSyncChangeCursor {
  if (cursor === null || cursor === undefined || cursor === "") {
    return { kind: "absent" };
  }
  const match = CURSOR_PATTERN.exec(cursor);
  if (!match) return { kind: "foreign" };
  const [, rawXid, rawSeq, scope] = match;
  if (rawXid === undefined || rawSeq === undefined) return { kind: "foreign" };
  const xid = BigInt(rawXid);
  const seq = BigInt(rawSeq);
  if (xid > MAX_XID || seq > MAX_SEQ) return { kind: "foreign" };
  return scope
    ? { kind: "position", position: { xid, seq }, scope }
    : { kind: "position", position: { xid, seq } };
}

export function compareSyncChangePositions(
  left: SyncChangePosition,
  right: SyncChangePosition,
): -1 | 0 | 1 {
  if (left.xid !== right.xid) return left.xid < right.xid ? -1 : 1;
  if (left.seq !== right.seq) return left.seq < right.seq ? -1 : 1;
  return 0;
}

export function syncChangeCursorBefore(position: SyncChangePosition): string {
  return formatSyncChangeCursor({
    xid: position.xid,
    seq: position.seq > 0n ? position.seq - 1n : 0n,
  });
}

export const SYNC_RESYNC_REQUIRED_CODE = "SYNC_RESYNC_REQUIRED";

const syncResyncReasonSchema = z.enum([
  "no_cursor",
  "cursor_format",
  "cursor_purged",
  "scope_changed",
]);

export const syncResyncRequiredResponseSchema = z.object({
  code: z.literal(SYNC_RESYNC_REQUIRED_CODE),
  reason: syncResyncReasonSchema,
  message: z.string(),
});

export type SyncResyncRequiredResponse = z.infer<
  typeof syncResyncRequiredResponseSchema
>;

export function buildSyncResyncRequiredResponse(
  reason: SyncResyncRequiredResponse["reason"],
): SyncResyncRequiredResponse {
  return {
    code: SYNC_RESYNC_REQUIRED_CODE,
    reason,
    message:
      reason === "cursor_purged"
        ? "The desktop has been offline longer than the change log is kept: bootstrap again."
        : reason === "scope_changed"
          ? "The units this user may sync changed since the last pull: bootstrap again."
          : "The desktop has no usable change cursor: bootstrap again.",
  };
}

export const SYNC_BOOTSTRAP_DEFAULT_PAGE_SIZE = 500;
const SYNC_BOOTSTRAP_MAX_PAGE_SIZE = 1000;

export const syncBootstrapPageRequestSchema = z.object({
  protocolVersion: z.number().int().positive().optional(),
  pageToken: z.string().min(1).nullable().optional(),
  limit: z
    .number()
    .int()
    .positive()
    .max(SYNC_BOOTSTRAP_MAX_PAGE_SIZE)
    .optional(),
});

export type SyncBootstrapPageRequest = z.infer<
  typeof syncBootstrapPageRequestSchema
>;

export const syncBootstrapPageResponseSchema =
  syncBootstrapResponseSchema.extend({
    syncCursor: z.string(),
    page: z.object({
      nextToken: z.string().nullable(),
      rowCount: z.number().int().nonnegative(),
    }),
  });

export type SyncBootstrapPageResponse = z.infer<
  typeof syncBootstrapPageResponseSchema
>;
