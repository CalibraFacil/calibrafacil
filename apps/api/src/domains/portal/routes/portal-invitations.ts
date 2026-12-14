import { createRouter } from "../../../server/router";
import { portalInvitationEndpoints } from "@calibra-facil/contracts/portal-client";
import { mount } from "../../../lib/endpoint-mount";
import { forbidden, notFound } from "../../../lib/domain-errors";
import {
  requirePortalAuth,
  type AuthVariables,
} from "../../../middleware/permission";
import { setPortalSessionAccess } from "../../../lib/portal-access";
import {
  acceptPortalInvitation,
  findPortalInvitation,
} from "../portal-invitations";
import { refreshPortalSessionCookie } from "../portal-session-cookie";

const PREFIX = "/api/portal/invitations";

export const portalInvitationsRouter = createRouter<{
  Variables: AuthVariables;
}>();

function unavailable() {
  return notFound(
    "portal_invitation_unavailable",
    "Este convite não está mais disponível. Peça um novo convite ao laboratório.",
  );
}

mount(
  portalInvitationsRouter,
  PREFIX,
  portalInvitationEndpoints.get,
  [],
  async (_c, { params }) => {
    const invitation = await findPortalInvitation(params.id);
    if (!invitation) throw unavailable();
    return {
      id: invitation.id,
      status: invitation.status,
      targetName: invitation.targetName,
      labName: invitation.labName,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  },
);

mount(
  portalInvitationsRouter,
  PREFIX,
  portalInvitationEndpoints.accept,
  [requirePortalAuth],
  async (c, { params }) => {
    const session = c.get("session");
    const invitation = await findPortalInvitation(params.id);
    if (!invitation || invitation.status !== "pending") throw unavailable();
    if (invitation.email.toLowerCase() !== session.user.email.toLowerCase()) {
      throw forbidden(
        "forbidden",
        "Este convite foi enviado para outro e-mail.",
      );
    }

    const accessId = await acceptPortalInvitation({
      invitation,
      portalUserId: session.user.id,
    });
    if (accessId === null) throw unavailable();

    await setPortalSessionAccess(session.session.id, accessId);
    await refreshPortalSessionCookie(c);
    return { accessId };
  },
);
