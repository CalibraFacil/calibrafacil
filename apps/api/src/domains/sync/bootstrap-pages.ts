import { eq, sql } from "drizzle-orm";
import { organization } from "@calibra-facil/db/schema";
import {
  SYNC_BOOTSTRAP_DEFAULT_PAGE_SIZE,
  SYNC_MIN_PROTOCOL_VERSION,
  type SyncBootstrapPageRequest,
  type SyncBootstrapPageResponse,
  formatSyncChangeCursor,
  syncBootstrapPageResponseSchema,
} from "@calibra-facil/contracts";
import {
  SYNC_ENTITIES,
  SYNC_ENTITY_ORDER,
  type SyncBootstrapKey,
} from "@calibra-facil/contracts/sync-entities";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { orgDb } from "../../lib/org-db";
import { memberTimeZone, type MemberData } from "../../middleware/permission";
import {
  SYNC_ENTITY_SOURCES,
  type SyncEntityRow,
  type SyncScope,
  syncScopeFingerprint,
} from "./entity-sources";

const MAX_SERIAL_ID = 2_147_483_647;
const TOKEN_PATTERN = /^b3\|(\d{1,20})\|(\d{1,3})\|(\d{1,10})$/;

type Walk = { xmin: bigint; rank: number; afterId: number };

export function parseBootstrapPageToken(token: string): Walk | null {
  const match = TOKEN_PATTERN.exec(token);
  if (!match) return null;
  const [, rawXmin, rawRank, rawId] = match;
  if (rawXmin === undefined || rawRank === undefined || rawId === undefined) {
    return null;
  }
  const rank = Number(rawRank);
  const afterId = Number(rawId);
  if (
    rank >= SYNC_ENTITY_SOURCES.length ||
    !Number.isSafeInteger(afterId) ||
    afterId > MAX_SERIAL_ID
  ) {
    return null;
  }
  return { xmin: BigInt(rawXmin), rank, afterId };
}

function formatToken(walk: Walk): string {
  return `b3|${walk.xmin}|${walk.rank}|${walk.afterId}`;
}

type EntityArrays = Map<SyncBootstrapKey, unknown[]>;

function emptyArrays(): EntityArrays {
  return new Map(
    SYNC_ENTITY_ORDER.map((entityType) => [
      SYNC_ENTITIES[entityType].bootstrapKey,
      [],
    ]),
  );
}

type BootstrapPage =
  | { kind: "invalid_token" }
  | {
      kind: "page";
      syncCursor: string;
      nextToken: string | null;
      rowCount: number;
      arrays: EntityArrays;
    };

async function loadBootstrapPage(input: {
  scope: SyncScope;
  pageToken: string | null | undefined;
  limit: number;
}): Promise<BootstrapPage> {
  return orgDb(input.scope.organizationId).transaction((o) =>
    loadBootstrapPageIn(o, input),
  );
}

async function loadBootstrapPageIn(
  o: OrgDb,
  input: {
    scope: SyncScope;
    pageToken: string | null | undefined;
    limit: number;
  },
): Promise<BootstrapPage> {
  let walk: Walk;
  if (input.pageToken === null || input.pageToken === undefined) {
    const [snapshot] = await o
      .select({
        xmin: sql<string>`pg_snapshot_xmin(pg_current_snapshot())::text`,
      })
      .from(organization)
      .where(eq(organization.id, input.scope.organizationId));
    if (!snapshot) return { kind: "invalid_token" };
    walk = { xmin: BigInt(snapshot.xmin), rank: 0, afterId: 0 };
  } else {
    const parsed = parseBootstrapPageToken(input.pageToken);
    if (!parsed) return { kind: "invalid_token" };
    walk = parsed;
  }

  const arrays = emptyArrays();
  let remaining = input.limit;
  let rowCount = 0;
  let { rank, afterId } = walk;
  while (rank < SYNC_ENTITY_SOURCES.length && remaining > 0) {
    const source = SYNC_ENTITY_SOURCES[rank];
    if (!source) break;
    const rows: SyncEntityRow[] = await source.page(
      o,
      input.scope,
      afterId,
      remaining,
    );
    arrays
      .get(SYNC_ENTITIES[source.entityType].bootstrapKey)
      ?.push(...rows.map((row) => row.payload));
    rowCount += rows.length;
    const last = rows.at(-1);
    if (rows.length < remaining || last === undefined) {
      remaining -= rows.length;
      rank += 1;
      afterId = 0;
    } else {
      afterId = last.id;
      remaining = 0;
    }
  }

  const nextToken =
    rank < SYNC_ENTITY_SOURCES.length
      ? formatToken({ xmin: walk.xmin, rank, afterId })
      : null;
  return {
    kind: "page",
    syncCursor: formatSyncChangeCursor(
      { xid: walk.xmin, seq: 0n },
      syncScopeFingerprint(input.scope),
    ),
    nextToken,
    rowCount,
    arrays,
  };
}

export function wantsBootstrapPages(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const protocolVersion: unknown = Object.fromEntries(
    Object.entries(body),
  ).protocolVersion;
  return (
    typeof protocolVersion === "number" &&
    protocolVersion >= SYNC_MIN_PROTOCOL_VERSION
  );
}

export async function buildBootstrapPageResponse(input: {
  user: { id: string; name?: string | null; email?: string | null };
  member: MemberData;
  request: SyncBootstrapPageRequest;
}): Promise<SyncBootstrapPageResponse | null> {
  const { user, member } = input;
  const page = await loadBootstrapPage({
    scope: member,
    pageToken: input.request.pageToken,
    limit: input.request.limit ?? SYNC_BOOTSTRAP_DEFAULT_PAGE_SIZE,
  });
  if (page.kind === "invalid_token") return null;

  return syncBootstrapPageResponseSchema.parse({
    serverTime: new Date().toISOString(),
    user: {
      id: user.id,
      name: user.name ?? null,
      email: user.email ?? null,
    },
    organization: {
      id: member.organizationId,
      type: member.organizationType,
      timeZone: memberTimeZone(member),
    },
    activeUnits: member.accessibleUnits.map((unit) => ({
      id: unit.id,
      name: unit.name,
      role: unit.role ?? null,
    })),
    permissions: {
      role: member.role,
      unitRole: member.unitRole,
      activeUnitId: member.activeUnitId,
      accessibleUnitIds: member.accessibleUnitIds,
      canAccessAllUnits: member.canAccessAllUnits,
    },
    featureFlags: {
      offlineApprovals: false,
      offlineCertificatePublication: false,
    },
    syncCursor: page.syncCursor,
    ...Object.fromEntries(page.arrays),
    page: { nextToken: page.nextToken, rowCount: page.rowCount },
  });
}
