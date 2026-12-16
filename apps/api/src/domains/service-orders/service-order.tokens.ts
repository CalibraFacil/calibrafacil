import { systemDb } from "@calibra-facil/db";
import {
  serviceOrder,
  serviceOrderPublicAccessToken,
  serviceOrderQuote,
} from "@calibra-facil/db/schema";
import {
  SERVICE_ORDER_MACHINE,
  canApproveServiceOrderQuote,
} from "@calibra-facil/schemas/machines";
import { and, eq } from "drizzle-orm";
import {
  conflict,
  gone,
  notFound,
  tooManyRequests,
} from "../../lib/domain-errors";
import { orgDb } from "../../lib/org-db";
import { SYSTEM_ACTOR, withOrg, type OrgActor } from "../../lib/org-context";
import {
  APPROVAL_CODE_ALPHABET,
  APPROVAL_CODE_LENGTH,
  createPublicServiceOrderAccessToken,
  hashServiceOrderApprovalCode,
  hashServiceOrderToken,
  normalizeApprovalCode,
  recordServiceOrderEvent,
  resolveApprovalCodePepper,
  revokeActiveTokensForQuote,
} from "./service-order-workflow";
import {
  CODE_REDEEM_MAX_FAILURES,
  currentRedeemWindowStart,
  getFailedRedeemAttempts,
  hashThrottleIp,
  recordFailedRedeemAttempt,
} from "./public-code-throttle";
import {
  serviceOrderNotFound,
  serviceOrderQuoteNotFound,
} from "./service-order-errors";
import { getQuoteForAction } from "./service-order.queries";
import {
  getServiceOrderDetail,
  toClientVisibleServiceOrderDetail,
} from "./service-order.read-model";
import { portalBaseUrl } from "@calibra-facil/shared/public-urls";
import { resolveQuoteApproval } from "./service-order.quote-optionals";

type RequestMetadata = {
  ipAddress?: string | null;
  userAgent?: string | null;
};

function publicLinkInvalid() {
  return notFound("public_link_invalid", "Link invalido ou expirado");
}

type PublicAccessRow = typeof serviceOrderPublicAccessToken.$inferSelect;

type PublicAccessLookup =
  | { kind: "active"; access: PublicAccessRow }
  | { kind: "decided" }
  | { kind: "not_found" };

async function findPublicAccessGrant(
  by: "tokenHash" | "codeHash",
  hash: string,
) {
  const column =
    by === "tokenHash"
      ? serviceOrderPublicAccessToken.tokenHash
      : serviceOrderPublicAccessToken.codeHash;
  const [grant] = await systemDb
    .select()
    .from(serviceOrderPublicAccessToken)
    .where(eq(column, hash))
    .limit(1);
  return grant ?? null;
}

async function getPublicServiceOrderAccessByToken(
  token: string,
): Promise<PublicAccessLookup> {
  const tokenHash = await hashServiceOrderToken(token);
  const access = await findPublicAccessGrant("tokenHash", tokenHash);

  if (!access) return { kind: "not_found" };
  if (access.revokedAt) {
    return access.revokedReason === "decided"
      ? { kind: "decided" }
      : { kind: "not_found" };
  }
  if (access.expiresAt && access.expiresAt < new Date()) {
    return { kind: "not_found" };
  }
  return { kind: "active", access };
}

export async function redeemServiceOrderAccessCode(
  rawCode: string,
  metadata: RequestMetadata,
): Promise<{ token: string; accessUrl: string }> {
  const ipHash = await hashThrottleIp(metadata.ipAddress ?? null);
  const windowStartsAt = currentRedeemWindowStart(Date.now());
  const failures = await getFailedRedeemAttempts(ipHash, windowStartsAt);
  if (failures >= CODE_REDEEM_MAX_FAILURES) {
    throw tooManyRequests("public_code_throttled", "muitas_tentativas");
  }

  async function miss(): Promise<never> {
    await recordFailedRedeemAttempt(ipHash, windowStartsAt);
    throw notFound("public_code_invalid", "codigo_invalido");
  }

  const normalized = normalizeApprovalCode(rawCode);
  const wellFormed =
    normalized.length === APPROVAL_CODE_LENGTH &&
    [...normalized].every((char) => APPROVAL_CODE_ALPHABET.includes(char));
  if (!wellFormed) return miss();

  const codeHash = await hashServiceOrderApprovalCode(
    normalized,
    resolveApprovalCodePepper(),
  );
  const grant = await findPublicAccessGrant("codeHash", codeHash);

  if (
    !grant ||
    grant.revokedAt ||
    (grant.expiresAt && grant.expiresAt < new Date())
  ) {
    return miss();
  }

  const sibling = await orgDb(grant.organizationId).transaction(async (o) => {
    const minted = await createPublicServiceOrderAccessToken({
      organizationId: grant.organizationId,
      serviceOrderId: grant.serviceOrderId,
      quoteId: grant.quoteId,
      expiresAt: grant.expiresAt,
      executor: o,
    });

    const [order] = await o
      .select({
        organizationId: serviceOrder.organizationId,
        unitId: serviceOrder.unitId,
      })
      .from(serviceOrder)
      .where(eq(serviceOrder.id, grant.serviceOrderId))
      .limit(1);
    if (order) {
      await recordServiceOrderEvent(
        {
          organizationId: order.organizationId,
          unitId: order.unitId,
          serviceOrderId: grant.serviceOrderId,
          actorType: "public_token",
          actorId: String(grant.id),
          eventType: "service_order.public_code_redeemed",
          metadata: { quoteId: grant.quoteId },
          ipAddress: metadata.ipAddress ?? null,
          userAgent: metadata.userAgent ?? null,
        },
        o,
      );
    }
    return minted;
  });

  const portalAppUrl = portalBaseUrl();
  return {
    token: sibling.token,
    accessUrl: `${portalAppUrl}/service-order-access/${sibling.token}`,
  };
}

export async function viewPublicServiceOrderAccess(
  token: string,
  metadata: RequestMetadata,
) {
  const lookup = await getPublicServiceOrderAccessByToken(token);
  if (lookup.kind === "decided") {
    throw gone("public_link_answered", "orcamento_respondido");
  }
  if (lookup.kind === "not_found") throw publicLinkInvalid();
  const access = lookup.access;

  return orgDb(access.organizationId).transaction(async (o) => {
    await o
      .update(serviceOrderPublicAccessToken)
      .set({ lastViewedAt: new Date() })
      .where(eq(serviceOrderPublicAccessToken.id, access.id));

    const detail = await getServiceOrderDetail(
      o,
      access.serviceOrderId,
      access.organizationId,
    );
    if (!detail) throw serviceOrderNotFound();

    await recordServiceOrderEvent(
      {
        organizationId: detail.organizationId,
        unitId: detail.unitId,
        serviceOrderId: detail.id,
        actorType: "public_token",
        actorId: String(access.id),
        eventType: "service_order.public_link_viewed",
        ipAddress: metadata.ipAddress ?? null,
        userAgent: metadata.userAgent ?? null,
      },
      o,
    );

    const clientVisible = toClientVisibleServiceOrderDetail(detail);

    return access.quoteId
      ? {
          ...clientVisible,
          quotes: clientVisible.quotes.filter(
            (quote) => quote.id === access.quoteId,
          ),
        }
      : clientVisible;
  });
}

export async function approveQuoteWithPublicServiceOrderAccess(
  token: string,
  input: { optionalItemIds?: readonly number[] },
  metadata: RequestMetadata,
) {
  const lookup = await getPublicServiceOrderAccessByToken(token);
  if (lookup.kind !== "active") throw publicLinkInvalid();
  const access = lookup.access;
  const quoteId = access.quoteId;
  if (!quoteId) throw publicLinkInvalid();

  await withOrg(
    access.organizationId,
    publicLinkActor(metadata),
    async ({ o, emit, notify }) => {
      const quote = await getQuoteForAction(
        access.serviceOrderId,
        quoteId,
        access.organizationId,
        o,
        { lock: true },
      );
      const [order] = await o
        .select()
        .from(serviceOrder)
        .where(eq(serviceOrder.id, access.serviceOrderId))
        .limit(1)
        .for("update");

      if (!quote || !order || !canApproveServiceOrderQuote(quote.status)) {
        throw conflict(
          "service_order_quote_not_decidable",
          "Orcamento nao pode ser aprovado",
        );
      }

      const terms = await resolveQuoteApproval(o, quote, input.optionalItemIds);

      await o
        .update(serviceOrderQuote)
        .set({
          status: "approved",
          approvedAt: new Date(),
          approvedOptionalItemIds: terms.approvedOptionalItemIds,
        })
        .where(
          and(
            eq(serviceOrderQuote.id, quote.id),
            eq(serviceOrderQuote.organizationId, quote.organizationId),
          ),
        );
      await revokeActiveTokensForQuote(o, {
        organizationId: order.organizationId,
        quoteId: quote.id,
        reason: "decided",
      });
      await o
        .update(serviceOrder)
        .set({
          ...(SERVICE_ORDER_MACHINE.canTransition(order.status, "approve_quote")
            ? {
                status: SERVICE_ORDER_MACHINE.requireTargetOf(
                  order.status,
                  "approve_quote",
                ),
              }
            : {}),
          approvedAt: new Date(),
          totalApprovedCents: terms.totalApprovedCents,
        })
        .where(eq(serviceOrder.id, order.id));
      await recordServiceOrderEvent(
        {
          organizationId: order.organizationId,
          unitId: order.unitId,
          serviceOrderId: order.id,
          actorType: "public_token",
          actorId: String(access.id),
          eventType: "service_order.quote_approved_by_client",
          metadata: {
            quoteId: quote.id,
            optionalItemIds: terms.approvedOptionalItemIds,
          },
          ipAddress: metadata.ipAddress ?? null,
          userAgent: metadata.userAgent ?? null,
        },
        o,
      );

      await emit({
        type: "SERVICE_ORDER_QUOTE",
        variant: "approved",
        serviceOrderId: order.id,
        quoteId: quote.id,
        userId: quote.sentByUserId ?? quote.createdByUserId,
      });
      await notify("SERVICE_ORDER_QUOTE_APPROVED", {
        serviceOrderId: order.id,
        quoteId: quote.id,
        organizationId: order.organizationId,
      });
    },
  );
  return { ok: true as const };
}

export async function rejectQuoteWithPublicServiceOrderAccess(
  token: string,
  input: { rejectionReason?: string | null },
  metadata: RequestMetadata,
) {
  const lookup = await getPublicServiceOrderAccessByToken(token);
  if (lookup.kind !== "active") throw publicLinkInvalid();
  const access = lookup.access;
  const quoteId = access.quoteId;
  if (!quoteId) throw publicLinkInvalid();

  return withOrg(
    access.organizationId,
    publicLinkActor(metadata),
    async ({ o, notify }) => {
      const quote = await getQuoteForAction(
        access.serviceOrderId,
        quoteId,
        access.organizationId,
        o,
        { lock: true },
      );
      const [order] = await o
        .select()
        .from(serviceOrder)
        .where(eq(serviceOrder.id, access.serviceOrderId))
        .limit(1)
        .for("update");

      if (!quote || !order) throw serviceOrderQuoteNotFound();

      if (!canApproveServiceOrderQuote(quote.status)) {
        throw conflict(
          "service_order_quote_not_decidable",
          "Orcamento nao pode ser recusado",
        );
      }

      await o
        .update(serviceOrderQuote)
        .set({
          status: "rejected",
          rejectedAt: new Date(),
          rejectionReason: input.rejectionReason ?? null,
        })
        .where(
          and(
            eq(serviceOrderQuote.id, quote.id),
            eq(serviceOrderQuote.organizationId, quote.organizationId),
          ),
        );
      await revokeActiveTokensForQuote(o, {
        organizationId: order.organizationId,
        quoteId: quote.id,
        reason: "decided",
      });
      await o
        .update(serviceOrder)
        .set({
          ...(SERVICE_ORDER_MACHINE.canTransition(order.status, "reject_quote")
            ? {
                status: SERVICE_ORDER_MACHINE.requireTargetOf(
                  order.status,
                  "reject_quote",
                ),
              }
            : {}),
          rejectedAt: new Date(),
        })
        .where(eq(serviceOrder.id, order.id));
      await recordServiceOrderEvent(
        {
          organizationId: order.organizationId,
          unitId: order.unitId,
          serviceOrderId: order.id,
          actorType: "public_token",
          actorId: String(access.id),
          eventType: "service_order.quote_rejected_by_client",
          metadata: { quoteId: quote.id, reason: input.rejectionReason },
          ipAddress: metadata.ipAddress ?? null,
          userAgent: metadata.userAgent ?? null,
        },
        o,
      );
      await notify("SERVICE_ORDER_QUOTE_REJECTED", {
        serviceOrderId: order.id,
        quoteId: quote.id,
        organizationId: order.organizationId,
      });

      return { ok: true as const };
    },
  );
}

function publicLinkActor(metadata: RequestMetadata): OrgActor {
  return {
    userId: SYSTEM_ACTOR.userId,
    ipAddress: metadata.ipAddress ?? null,
    userAgent: metadata.userAgent ?? null,
  };
}
