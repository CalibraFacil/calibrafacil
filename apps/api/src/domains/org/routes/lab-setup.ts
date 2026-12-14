import { errorMessage } from "@calibra-facil/shared/telemetry";
import { createRouter } from "../../../server/router";
import { labSetupEndpoints } from "@calibra-facil/contracts";
import { createLabAuth } from "@calibra-facil/auth";
import {
  buildLabClaimUrl,
  normalizeLabAccessEmail,
  validateLabAccountSetupToken,
} from "@calibra-facil/auth/lab-access";
import { labAccountSetupToken, organization } from "@calibra-facil/db/schema";
import { and, eq, gt, isNull } from "drizzle-orm";
import {
  DomainError,
  forbidden,
  unauthenticated,
} from "../../../lib/domain-errors";
import { recordPlatformEvent } from "../identity";
import { orgDb } from "../../../lib/org-db";
import { mount } from "../../../lib/endpoint-mount";
import { resolveTrustedAppUrl } from "../trusted-app-url";

const CLAIM_FALLBACK_METHODS = ["magic_link", "email_otp"] as const;

function tokenStatusHttpCode(status: string) {
  if (
    status === "expired" ||
    status === "consumed" ||
    status === "superseded"
  ) {
    return 410;
  }

  if (status === "invalid") {
    return 404;
  }

  return 400;
}

function setupDeliveryFailed(message: string) {
  return new DomainError({
    code: "lab_setup_delivery_failed",
    status: 500,
    message,
  });
}

async function logClaimEvent(input: {
  action: string;
  targetUserId?: string | null;
  tokenId?: string | null;
  details?: Record<string, unknown> | null;
}) {
  await recordPlatformEvent({
    actorUserId: null,
    targetUserId: input.targetUserId ?? null,
    action: input.action,
    entityType: "lab_account_setup_token",
    entityId: input.tokenId ?? null,
    details: input.details ?? null,
  });
}

async function consumeSetupToken(tokenId: string, organizationId: string) {
  const consumed = await orgDb(organizationId).transaction((tx) =>
    tx
      .update(labAccountSetupToken)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(labAccountSetupToken.id, tokenId),
          isNull(labAccountSetupToken.consumedAt),
          gt(labAccountSetupToken.expiresAt, new Date()),
        ),
      )
      .returning({ id: labAccountSetupToken.id }),
  );
  return consumed.length > 0;
}

async function releaseSetupToken(tokenId: string, organizationId: string) {
  await orgDb(organizationId).transaction((tx) =>
    tx
      .update(labAccountSetupToken)
      .set({ consumedAt: null })
      .where(eq(labAccountSetupToken.id, tokenId)),
  );
}

const PREFIX = "/api/lab-setup";

export const labSetupRouter = createRouter();

mount(
  labSetupRouter,
  PREFIX,
  labSetupEndpoints.get,
  [],
  async (c, { params }) => {
    const rawToken = params.token;
    const validation = await validateLabAccountSetupToken(rawToken);

    if (!validation.ok) {
      return c.json(
        {
          status: validation.status,
          passkeyPreferred: true,
          fallbackMethods: ["magic_link", "email_otp"],
        },
        tokenStatusHttpCode(validation.status),
      );
    }

    return {
      status: "ready" as const,
      email: validation.token.email,
      organizationName: validation.token.organizationName,
      organizationSlug: validation.token.organizationSlug,
      expiresAt: validation.token.expiresAt,
      passkeyPreferred: true as const,
      passkeyEnrollmentOpen: validation.token.passkeyEnrollmentOpen,
      fallbackMethods: [...CLAIM_FALLBACK_METHODS],
    };
  },
);

mount(
  labSetupRouter,
  PREFIX,
  labSetupEndpoints.requestMagicLink,
  [],
  async (c, { params }) => {
    const rawToken = params.token;
    const validation = await validateLabAccountSetupToken(rawToken);

    if (!validation.ok) {
      await logClaimEvent({
        action: "lab_account.magic_link_request_failed",
        details: { reason: validation.status },
      });
      return c.json(
        { magicLinkRequested: true },
        tokenStatusHttpCode(validation.status),
      );
    }

    const appUrl = resolveTrustedAppUrl();
    const claimUrl = buildLabClaimUrl(appUrl, rawToken);
    const auth = createLabAuth();
    const response = await auth.api.signInMagicLink({
      body: {
        email: validation.token.email,
        callbackURL: claimUrl,
        errorCallbackURL: claimUrl,
        metadata: {
          setupToken: rawToken,
        },
      },
      headers: c.req.raw.headers,
      asResponse: true,
    });

    if (!response.ok) {
      throw setupDeliveryFailed("Falha ao enviar link mágico");
    }

    await logClaimEvent({
      action: "lab_account.magic_link_requested",
      targetUserId: validation.token.userId,
      tokenId: validation.token.id,
      details: {
        organizationId: validation.token.organizationId,
        invitationId: validation.token.invitationId,
      },
    });

    return { magicLinkRequested: true as const };
  },
);

mount(
  labSetupRouter,
  PREFIX,
  labSetupEndpoints.requestOtp,
  [],
  async (c, { params }) => {
    const rawToken = params.token;
    const validation = await validateLabAccountSetupToken(rawToken);

    if (!validation.ok) {
      await logClaimEvent({
        action: "lab_account.otp_request_failed",
        details: { reason: validation.status },
      });
      return c.json(
        { otpRequested: true },
        tokenStatusHttpCode(validation.status),
      );
    }

    const auth = createLabAuth();
    const response = await auth.api.sendVerificationOTP({
      body: {
        email: validation.token.email,
        type: "sign-in",
      },
      asResponse: true,
    });

    if (!response.ok) {
      throw setupDeliveryFailed("Falha ao enviar código");
    }

    await logClaimEvent({
      action: "lab_account.otp_requested",
      targetUserId: validation.token.userId,
      tokenId: validation.token.id,
      details: {
        organizationId: validation.token.organizationId,
        invitationId: validation.token.invitationId,
      },
    });

    return { otpRequested: true as const };
  },
);

mount(
  labSetupRouter,
  PREFIX,
  labSetupEndpoints.complete,
  [],
  async (c, { params }) => {
    const rawToken = params.token;
    const validation = await validateLabAccountSetupToken(rawToken);

    if (!validation.ok) {
      await logClaimEvent({
        action: "lab_account.claim_failed",
        details: { reason: validation.status },
      });
      throw new DomainError({
        code: "lab_setup_token_invalid",
        status: tokenStatusHttpCode(validation.status),
        message: "Link de configuração inválido ou expirado",
      });
    }

    const auth = createLabAuth();
    const session = await auth.api.getSession({
      headers: c.req.raw.headers,
    });

    if (!session?.user?.id) {
      throw unauthenticated("unauthenticated", "Sessão obrigatória");
    }

    if (
      session.user.id !== validation.token.userId ||
      normalizeLabAccessEmail(session.user.email) !== validation.token.email
    ) {
      await logClaimEvent({
        action: "lab_account.claim_failed",
        targetUserId: validation.token.userId,
        tokenId: validation.token.id,
        details: {
          reason: "session_user_mismatch",
          sessionUserId: session.user.id,
          organizationId: validation.token.organizationId,
        },
      });
      throw forbidden("forbidden", "Sessão não corresponde ao convite");
    }

    const token = validation.token;
    const laboratory = orgDb(token.organizationId);
    if (!(await consumeSetupToken(token.id, token.organizationId))) {
      await logClaimEvent({
        action: "lab_account.claim_failed",
        targetUserId: token.userId,
        tokenId: token.id,
        details: {
          reason: "TOKEN_CONSUMED",
          organizationId: token.organizationId,
        },
      });
      throw new DomainError({
        code: "conflict",
        status: 409,
        message: "Não foi possível concluir o acesso",
      });
    }

    try {
      const headers = c.req.raw.headers;
      const joined = token.hasMembership
        ? await auth.api.setActiveOrganization({
            headers,
            body: { organizationId: token.organizationId },
            returnHeaders: true,
          })
        : token.purpose === "member_invite_claim" && token.invitationId
          ? await auth.api.acceptInvitation({
              headers,
              body: { invitationId: token.invitationId },
              returnHeaders: true,
            })
          : null;
      if (!joined) {
        throw new Error("MEMBERSHIP_MISSING");
      }
      for (const cookie of joined.headers.getSetCookie()) {
        c.header("set-cookie", cookie, { append: true });
      }
    } catch (error) {
      await releaseSetupToken(token.id, token.organizationId);
      await logClaimEvent({
        action: "lab_account.claim_failed",
        targetUserId: token.userId,
        tokenId: token.id,
        details: {
          reason: errorMessage(error),
          organizationId: token.organizationId,
          invitationId: token.invitationId,
        },
      });
      throw new DomainError({
        code: "invalid_request",
        status: 400,
        message: "Não foi possível concluir o acesso",
      });
    }

    await logClaimEvent({
      action: "lab_account.claim_completed",
      targetUserId: token.userId,
      tokenId: token.id,
      details: {
        organizationId: token.organizationId,
        invitationId: token.invitationId,
        purpose: token.purpose,
      },
    });

    const [org] = await laboratory
      .select({
        cnpj: organization.cnpj,
        country: organization.country,
        email: organization.email,
        phone: organization.phone,
      })
      .from(organization)
      .where(eq(organization.id, token.organizationId))
      .limit(1);

    return {
      claimed: true as const,
      organizationId: token.organizationId,
      needsOnboarding:
        !org?.country ||
        (org.country === "BR" && !org.cnpj) ||
        !org.email ||
        !org.phone,
    };
  },
);
