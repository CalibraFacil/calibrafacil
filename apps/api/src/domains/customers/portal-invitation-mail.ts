import {
  createPortalAuth,
  findPortalBaseUrlsForLabs,
} from "@calibra-facil/auth";

async function portalInvitationUrl(
  labOrganizationId: string,
  invitationId: string,
): Promise<string> {
  const [baseUrl] = await findPortalBaseUrlsForLabs([labOrganizationId]);
  const url = new URL("/accept-invite", baseUrl);
  url.searchParams.set("token", invitationId);
  return url.toString();
}

export async function sendPortalInvitation(params: {
  labOrganizationId: string;
  invitationId: string;
  email: string;
}) {
  const invitationUrl = await portalInvitationUrl(
    params.labOrganizationId,
    params.invitationId,
  );
  const portalOrigin = new URL(invitationUrl).origin;
  await createPortalAuth().api.signInMagicLink({
    body: {
      email: params.email,
      callbackURL: invitationUrl,
      newUserCallbackURL: invitationUrl,
      errorCallbackURL: `${portalOrigin}/sign-in?error=magic-link`,
    },
    headers: new Headers({ origin: portalOrigin }),
  });
}
