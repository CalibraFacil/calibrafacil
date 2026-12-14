import type { OutboxRejectionCode } from "@calibra-facil/contracts/outbox-rejections";
import { db, runInTransactionScope } from "@calibra-facil/db";
import {
  setTransactionOrganization,
  type OrgDb,
} from "@calibra-facil/db/for-org";
import { orgDb } from "../../lib/org-db";
import {
  lockSyncAggregate,
  readSyncAggregateVersion,
} from "./aggregate-version";
import {
  claimDesktopSyncEvent,
  completeDesktopSyncClaim,
  type LegacyAppliedEvent,
} from "./applied-events";
import { reportServerError } from "../../lib/observability";

export type AppliedEventResult = {
  ok: true;
  remoteEntityId?: number | string;
  remoteEntity?: unknown;
};

export type RefusedEventResult = {
  ok: false;
  code: OutboxRejectionCode;
  reason: string;
  conflict?: {
    conflictType: string;
    remotePayload?: unknown;
  };
};

export type DesktopEventOutcome =
  | {
      state: "already_applied";
      remoteEntityId?: number | string;
      remoteEntity?: unknown;
      aggregateVersion?: number;
    }
  | { state: "in_progress" }
  | { state: "applied"; result: AppliedEventResult; aggregateVersion: number }
  | { state: "refused"; result: RefusedEventResult }
  | { state: "failed" };

function staleExpectedVersionRefusal(input: {
  entityType: string;
  entityId: string;
  expectedVersion: number;
  currentVersion: number;
}): RefusedEventResult {
  return {
    ok: false,
    code: "STALE_EXPECTED_VERSION",
    reason: `The ${input.entityType} is at version ${input.currentVersion} in the cloud; this change expected version ${input.expectedVersion}.`,
    conflict: {
      conflictType: "stale_version",
      remotePayload: {
        entity: input.entityType,
        id: input.entityId,
        aggregateVersion: input.currentVersion,
        expectedVersion: input.expectedVersion,
      },
    },
  };
}

class EventRefusedError extends Error {
  constructor() {
    super("The desktop sync event was refused; rolling its transaction back.");
    this.name = "EventRefusedError";
  }
}

export async function applyDesktopEventAtomically(params: {
  organizationId: string;
  event: { eventId: string; entityType: string; entityId: string };
  findLegacyApplied: (o: OrgDb) => Promise<LegacyAppliedEvent | null>;
  expectedVersion?: number | null;
  apply: (o: OrgDb) => Promise<AppliedEventResult | RefusedEventResult>;
}): Promise<DesktopEventOutcome> {
  const captured: {
    refusal: RefusedEventResult | null;
    currentVersion: number | null;
  } = { refusal: null, currentVersion: null };

  try {
    return await runInTransactionScope(
      async (): Promise<DesktopEventOutcome> => {
        await setTransactionOrganization(db, params.organizationId);
        const o = orgDb(params.organizationId);
        const claim = await claimDesktopSyncEvent(
          o,
          params.organizationId,
          params.event,
          () => params.findLegacyApplied(o),
        );
        if (claim.state === "applied") {
          return {
            state: "already_applied",
            remoteEntityId: claim.remoteEntityId,
            remoteEntity: claim.remoteEntity,
            aggregateVersion: claim.aggregateVersion,
          };
        }
        if (claim.state === "in_progress") return { state: "in_progress" };

        await lockSyncAggregate(o, params.organizationId, params.event);
        const currentVersion = await readSyncAggregateVersion(
          o,
          params.organizationId,
          params.event,
        );
        captured.currentVersion = currentVersion;
        if (
          typeof params.expectedVersion === "number" &&
          params.expectedVersion !== currentVersion
        ) {
          captured.refusal = staleExpectedVersionRefusal({
            entityType: params.event.entityType,
            entityId: params.event.entityId,
            expectedVersion: params.expectedVersion,
            currentVersion,
          });
          throw new EventRefusedError();
        }

        const result = await params.apply(o);
        if (!result.ok) {
          captured.refusal = result;
          throw new EventRefusedError();
        }
        const aggregateVersion = currentVersion + 1;
        await completeDesktopSyncClaim(
          o,
          params.organizationId,
          claim.claimId,
          result,
          aggregateVersion,
        );
        return { state: "applied", result, aggregateVersion };
      },
    );
  } catch (error) {
    if (error instanceof EventRefusedError && captured.refusal) {
      return {
        state: "refused",
        result: withAggregateVersion(captured.refusal, captured.currentVersion),
      };
    }
    reportServerError(error, {
      surface: "sync",
      tags: {
        step: "apply-event-transaction",
        organizationId: params.organizationId,
        eventId: params.event.eventId,
      },
    });
    return { state: "failed" };
  }
}

function withAggregateVersion(
  refusal: RefusedEventResult,
  currentVersion: number | null,
): RefusedEventResult {
  if (!refusal.conflict || currentVersion === null) return refusal;
  const remote = refusal.conflict.remotePayload;
  if (remote !== null && typeof remote === "object" && !Array.isArray(remote)) {
    return {
      ...refusal,
      conflict: {
        ...refusal.conflict,
        remotePayload: { aggregateVersion: currentVersion, ...remote },
      },
    };
  }
  if (remote === undefined) {
    return {
      ...refusal,
      conflict: {
        ...refusal.conflict,
        remotePayload: { aggregateVersion: currentVersion },
      },
    };
  }
  return refusal;
}
