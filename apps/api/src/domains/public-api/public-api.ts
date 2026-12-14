import { orgDb } from "../../lib/org-db";
import type { ApiErrorCode } from "@calibra-facil/contracts";
import { createHash, randomBytes } from "node:crypto";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  organizationUnit,
  publicApiIdempotencyKey,
  publicApiResourceRef,
} from "@calibra-facil/db/schema";
import { and, eq, inArray, lt } from "drizzle-orm";
import { type PublicApiResourceType } from "@calibra-facil/shared";
import { encryptPassword } from "@calibra-facil/signing";
import { clientIp, type ClientIpContext } from "../../lib/client-ip";
import { toRecord } from "@calibra-facil/shared/record";

const DEFAULT_IDEMPOTENCY_TTL_DAYS = 7;

export interface PublicApiEnv {
  PUBLIC_API_MASTER_KEY?: string;
  INTEGRATIONS_MASTER_KEY?: string;
}

export function getPublicApiRequestIp(c: ClientIpContext) {
  return clientIp(c);
}

export function buildPublicApiError(params: {
  code: ApiErrorCode;
  message: string;
  details?: Record<string, unknown> | null;
}) {
  return {
    error: {
      code: params.code,
      message: params.message,
      details: params.details ?? null,
    },
  };
}

export function buildListMeta(params: {
  page: number;
  limit: number;
  total: number;
  filters?: Record<string, unknown>;
}) {
  return {
    page: params.page,
    limit: params.limit,
    total: params.total,
    hasNextPage: params.page * params.limit < params.total,
    filters: params.filters ?? {},
  };
}

export function getIdempotencyKey(headers: Headers) {
  return headers.get("idempotency-key")?.trim() ?? null;
}

export function hashIdempotencyPayload(input: unknown) {
  return createHash("sha256")
    .update(JSON.stringify(input ?? null))
    .digest("hex");
}

function getWebhookMasterKey(env: PublicApiEnv) {
  const key = env.PUBLIC_API_MASTER_KEY ?? env.INTEGRATIONS_MASTER_KEY;
  if (!key) {
    throw new Error("PUBLIC_API_MASTER_KEY não configurada");
  }

  return key;
}

export function createWebhookSecret(env: PublicApiEnv) {
  const raw = `whsec_${randomBytes(24).toString("base64url")}`;
  const encrypted = encryptPassword(raw, getWebhookMasterKey(env));

  return {
    raw,
    prefix: raw.slice(0, 12),
    encryptedSecret: encrypted.encryptedPassword,
    secretIv: encrypted.iv,
  };
}

export async function getResourceExternalId(
  params: {
    organizationId: string;
    resourceType: PublicApiResourceType;
    resourceId: string | number;
  },
  executor: OrgDb,
) {
  const [ref] = await executor
    .select()
    .from(publicApiResourceRef)
    .where(
      and(
        eq(publicApiResourceRef.organizationId, params.organizationId),
        eq(publicApiResourceRef.resourceType, params.resourceType),
        eq(publicApiResourceRef.resourceId, String(params.resourceId)),
      ),
    )
    .limit(1);

  return ref?.externalId ?? null;
}

export async function getResourceExternalIdMap(
  params: {
    organizationId: string;
    resourceType: PublicApiResourceType;
    resourceIds: Array<string | number>;
  },
  executor: OrgDb,
) {
  const ids = Array.from(
    new Set(
      params.resourceIds
        .map((value) => String(value))
        .filter((value) => value.length > 0),
    ),
  );

  if (ids.length === 0) {
    return new Map<string, string>();
  }

  const refs = await executor
    .select({
      resourceId: publicApiResourceRef.resourceId,
      externalId: publicApiResourceRef.externalId,
    })
    .from(publicApiResourceRef)
    .where(
      and(
        eq(publicApiResourceRef.organizationId, params.organizationId),
        eq(publicApiResourceRef.resourceType, params.resourceType),
        inArray(publicApiResourceRef.resourceId, ids),
      ),
    );

  return new Map(refs.map((ref) => [ref.resourceId, ref.externalId]));
}

export async function upsertResourceExternalId(
  params: {
    organizationId: string;
    apiKeyId?: string | null;
    resourceType: PublicApiResourceType;
    resourceId: string | number;
    externalId: string;
  },
  executor: OrgDb,
) {
  await executor
    .insert(publicApiResourceRef)
    .values({
      id: crypto.randomUUID(),
      organizationId: params.organizationId,
      resourceType: params.resourceType,
      resourceId: String(params.resourceId),
      externalId: params.externalId,
      createdByApiKeyId: params.apiKeyId ?? null,
    })
    .onConflictDoUpdate({
      target: [
        publicApiResourceRef.organizationId,
        publicApiResourceRef.resourceType,
        publicApiResourceRef.resourceId,
      ],
      set: {
        externalId: params.externalId,
        updatedAt: new Date(),
      },
    });
}

const IDEMPOTENCY_IN_PROGRESS_STATUS = 0;
const IDEMPOTENCY_RESERVATION_TTL_MS = 5 * 60 * 1000;

export type IdempotencyKeyScope = {
  organizationId: string;
  apiKeyId: string;
  requestMethod: string;
  requestPath: string;
  idempotencyKey: string;
};

export type IdempotencyReservation =
  | { kind: "reserved"; token: string }
  | {
      kind: "replay";
      responseStatus: number;
      responseBody: Record<string, unknown>;
    }
  | { kind: "conflict" }
  | { kind: "in_progress" };

export class IdempotencyReservationLostError extends Error {
  constructor() {
    super("The idempotency reservation is no longer held by this request");
    this.name = "IdempotencyReservationLostError";
  }
}

export async function reserveIdempotencyKey(
  params: IdempotencyKeyScope & { requestHash: string },
): Promise<IdempotencyReservation> {
  return orgDb(params.organizationId).transaction(
    async (o): Promise<IdempotencyReservation> => {
      const now = new Date();
      const reservationExpiresAt = new Date(
        now.getTime() + IDEMPOTENCY_RESERVATION_TTL_MS,
      );
      const [inserted] = await o
        .insert(publicApiIdempotencyKey)
        .values({
          id: crypto.randomUUID(),
          organizationId: params.organizationId,
          apiKeyId: params.apiKeyId,
          requestMethod: params.requestMethod,
          requestPath: params.requestPath,
          idempotencyKey: params.idempotencyKey,
          requestHash: params.requestHash,
          responseStatus: IDEMPOTENCY_IN_PROGRESS_STATUS,
          responseBody: {},
          expiresAt: reservationExpiresAt,
        })
        .onConflictDoNothing()
        .returning({ id: publicApiIdempotencyKey.id });
      if (inserted) return { kind: "reserved", token: inserted.id };

      const [existing] = await o
        .select()
        .from(publicApiIdempotencyKey)
        .where(
          and(
            eq(publicApiIdempotencyKey.organizationId, params.organizationId),
            eq(publicApiIdempotencyKey.apiKeyId, params.apiKeyId),
            eq(publicApiIdempotencyKey.requestMethod, params.requestMethod),
            eq(publicApiIdempotencyKey.requestPath, params.requestPath),
            eq(publicApiIdempotencyKey.idempotencyKey, params.idempotencyKey),
          ),
        )
        .limit(1);
      if (!existing) return { kind: "in_progress" };

      if (existing.requestHash !== params.requestHash) {
        return { kind: "conflict" };
      }
      if (existing.responseStatus !== IDEMPOTENCY_IN_PROGRESS_STATUS) {
        return {
          kind: "replay",
          responseStatus: existing.responseStatus,
          responseBody: toStoredBody(existing.responseBody),
        };
      }

      const token = crypto.randomUUID();
      const [takenOver] = await o
        .update(publicApiIdempotencyKey)
        .set({ id: token, expiresAt: reservationExpiresAt })
        .where(
          and(
            eq(publicApiIdempotencyKey.id, existing.id),
            eq(
              publicApiIdempotencyKey.responseStatus,
              IDEMPOTENCY_IN_PROGRESS_STATUS,
            ),
            lt(publicApiIdempotencyKey.expiresAt, now),
          ),
        )
        .returning({ id: publicApiIdempotencyKey.id });
      return takenOver ? { kind: "reserved", token } : { kind: "in_progress" };
    },
  );
}

function toStoredBody(value: unknown): Record<string, unknown> {
  return toRecord(value);
}

export async function finalizeIdempotencyRecord(
  params: {
    organizationId: string;
    token: string;
    responseStatus: number;
    responseBody: Record<string, unknown>;
    resourceType?: PublicApiResourceType;
    resourceId?: string | number | null;
  },
  executor: OrgDb,
) {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + DEFAULT_IDEMPOTENCY_TTL_DAYS);

  const finalized = await executor
    .update(publicApiIdempotencyKey)
    .set({
      responseStatus: params.responseStatus,
      responseBody: params.responseBody,
      resourceType: params.resourceType ?? null,
      resourceId: params.resourceId ? String(params.resourceId) : null,
      expiresAt,
    })
    .where(
      and(
        eq(publicApiIdempotencyKey.id, params.token),
        eq(
          publicApiIdempotencyKey.responseStatus,
          IDEMPOTENCY_IN_PROGRESS_STATUS,
        ),
      ),
    )
    .returning({ id: publicApiIdempotencyKey.id });
  if (finalized.length === 0) throw new IdempotencyReservationLostError();
}

export async function releaseIdempotencyReservation(params: {
  organizationId: string;
  token: string;
}) {
  await orgDb(params.organizationId).transaction((o) =>
    o
      .delete(publicApiIdempotencyKey)
      .where(
        and(
          eq(publicApiIdempotencyKey.id, params.token),
          eq(
            publicApiIdempotencyKey.responseStatus,
            IDEMPOTENCY_IN_PROGRESS_STATUS,
          ),
        ),
      ),
  );
}

async function listAccessibleUnits(organizationId: string, executor: OrgDb) {
  return executor
    .select({
      id: organizationUnit.id,
      name: organizationUnit.name,
      slug: organizationUnit.slug,
      isDefault: organizationUnit.isDefault,
    })
    .from(organizationUnit)
    .where(
      and(
        eq(organizationUnit.organizationId, organizationId),
        eq(organizationUnit.status, "ACTIVE"),
      ),
    )
    .orderBy(organizationUnit.name);
}

export async function resolvePublicApiUnitScope(
  params: {
    organizationId: string;
    requestedUnitId?: number | null;
  },
  executor: OrgDb,
) {
  const units = await listAccessibleUnits(params.organizationId, executor);

  if (params.requestedUnitId == null) {
    return {
      availableUnits: units,
      selectedUnitId: null,
      selectedUnits: units,
    };
  }

  const selectedUnit = units.find((unit) => unit.id === params.requestedUnitId);
  if (!selectedUnit) {
    throw new Error("Unidade fora do escopo permitido");
  }

  return {
    availableUnits: units,
    selectedUnitId: selectedUnit.id,
    selectedUnits: [selectedUnit],
  };
}
